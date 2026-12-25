"""Enrich the local name catalogue from matching saved eFHUB profiles and builds."""
import argparse
import csv
import json
import sqlite3
from pathlib import Path

DEFAULT_DB = Path(__file__).resolve().parents[1] / 'data' / 'card-names.sqlite'
STATS = """offensiveAwareness ballControl dribbling tightPossession lowPass loftedPass
finishing heading setPieceTaking curl speed acceleration kickingPower jump physicalContact
balance stamina defensiveAwareness ballWinning defensiveEngagement aggression gkAwareness
gkCatching gkClearing gkReflexes gkReach""".split()
CSV_KEYS = {'ballWinning': 'tackling', 'setPieceTaking': 'placeKicking', 'gkClearing': 'gkParrying'}
TYPES = {'featured': 2, 'trending': 3, 'legend': 4, 'epic': 5, 'highlight': 6, 'bigtime': 7, 'showtime': 8}


def read_stats(row, prefix=''):
    return {field: int(row[prefix + CSV_KEYS.get(field, field)]) for field in STATS}


def csv_profile(row):
    model = {}
    for field, value in row.items():
        if field.startswith(('model_', 'phys_')):
            key = field.split('_', 1)[1]
            key = {'chest': 'chestMeasurement', 'legLengthBasedHeight': 'dribbleHeight'}.get(key, key)
            model[key] = float(value)
    return dict(id=row['id'].removeprefix('efhub-'), name=row['name'],
                playerType=TYPES[row['cardType']], overallRating=int(row['overall']),
                position=row['position'], preferredFoot=row['foot'], age=int(row['age']),
                height=int(row['height'].removesuffix('cm')), weight=int(row['weight'].removesuffix('kg')),
                playingStyle=row['playingStyle'], playingStyleDefensive=row['defensivePlayingStyle'],
                skills=row['skills'].split('|') if row['skills'] else [],
                comSkills=row['comSkills'].split('|') if row['comSkills'] else [],
                stats=read_stats(row), playerModel=model,
                **{key: row[key] for key in ['weakFootUsage', 'weakFootAccuracy', 'form', 'injuryResistance', 'condition']})


def validate(card, url):
    if not card['id'].isdigit() or url != 'https://efhub.com/players/' + card['id']:
        raise ValueError('Profile ID does not match its source')
    if not (card['position'] and 1 <= card['overallRating'] <= 150 and
            all(isinstance(card['stats'][stat], int) and 0 <= card['stats'][stat] <= 150 for stat in STATS)):
        raise ValueError('Invalid card stats for ' + card['id'])


def prepare(db):
    db.execute('PRAGMA foreign_keys=ON')
    db.execute('BEGIN IMMEDIATE')
    db.execute('''CREATE TABLE IF NOT EXISTS profile_cache (
        id TEXT PRIMARY KEY REFERENCES cards(id), captured TEXT NOT NULL, payload TEXT NOT NULL)''')
    db.execute('''CREATE TABLE IF NOT EXISTS builds (
        id TEXT PRIMARY KEY REFERENCES cards(id), payload TEXT NOT NULL)''')
    db.execute('CREATE TABLE IF NOT EXISTS reference (key TEXT PRIMARY KEY, value TEXT NOT NULL)')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('profiles', type=Path)
    parser.add_argument('builds', type=Path)
    parser.add_argument('references', type=Path)
    parser.add_argument('--database', type=Path, default=DEFAULT_DB)
    args = parser.parse_args()
    db = sqlite3.connect(args.database, timeout=30)
    refs = json.loads(args.references.read_text())
    with db:
        prepare(db)
        db.executemany('INSERT OR REPLACE INTO reference VALUES (?,?)',
                       [('country.' + str(x['id']), x['name']) for x in refs['countries']])
        labels = set()
        with args.profiles.open() as profiles:
            for line in profiles:
                record = json.loads(line)
                card = record['player']
                validate(card, record['source_url'])
                labels.update(card['skills'] + card['comSkills'])
                card.pop('imageUrl', None)
                db.execute('''INSERT INTO profile_cache VALUES (?,?,?) ON CONFLICT(id)
                    DO UPDATE SET captured=excluded.captured,payload=excluded.payload
                    WHERE profile_cache.captured <= excluded.captured''',
                           (card['id'], record['fetched_at'][:10], json.dumps(card)))
        db.executemany('INSERT OR REPLACE INTO reference VALUES (?,?)',
                       [(key, refs['labels'][key]) for key in labels if key in refs['labels']])
        with args.builds.open(encoding='utf-8-sig', newline='') as source:
            for row in csv.DictReader(source):
                player = csv_profile(row)
                validate(player, row['sourceUrl'])
                key = player['id']
                # The JSON archive includes team, nation and positions absent in the CSV.
                db.execute('INSERT OR IGNORE INTO profile_cache VALUES (?,?,?)',
                           (key, row['retrievedAt'], json.dumps(player)))
                build = dict(captured=row['retrievedAt'], overall=int(row['maxOverall']),
                             stats=read_stats(row, 'max_'), boosters=row['boosters'],
                             points=int(row['progressionPoints']),
                             allocation={k[9:]: int(v) for k, v in row.items() if k.startswith('maxBuild_')})
                db.execute('INSERT OR REPLACE INTO builds VALUES (?,?)', (key, json.dumps(build)))
    print(db.execute('SELECT count(*) FROM profile_cache').fetchone()[0], 'profiles')
    db.close()


if __name__ == '__main__':
    main()
