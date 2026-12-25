"""Build or extend a local eFHUB name index from offline exports."""
import argparse
import csv
import json
import re
import sqlite3
from html.parser import HTMLParser
from pathlib import Path

DEFAULT_DB = Path(__file__).resolve().parents[1] / "data" / "card-names.sqlite"


class Listing(HTMLParser):
    """Read card links on saved New Players or pack pages."""
    def __init__(self):
        super().__init__()
        self.card_id = None
        self.rows = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'a':
            link = re.fullmatch(r'/players/([0-9]+)', attrs.get('href') or '')
            self.card_id = link[1] if link else None
        if tag == 'img' and self.card_id:
            self.rows.append((self.card_id, attrs.get('alt')))
            self.card_id = None

    def handle_endtag(self, tag):
        if tag == 'a' and self.card_id:
            raise ValueError(f"Missing name on card {self.card_id}")


def rows(path):
    with path.open(encoding='utf-8-sig', newline='') as source:
        if path.suffix == '.html':
            listing = Listing()
            listing.feed(source.read())
            listing.close()
            yield from listing.rows
        elif path.suffix == '.jsonl':
            for line in source:
                record = json.loads(line)
                player = record['player']
                if record['source_url'] != f"https://efhub.com/players/{player['id']}":
                    raise ValueError("Mismatched profile ID")
                yield player['id'], player['name']
        elif path.suffix == '.csv':
            for row in csv.DictReader(source):
                card_id = row['id'].removeprefix('efhub-')
                if 'sourceUrl' in row and row['sourceUrl'] != f'https://efhub.com/players/{card_id}':
                    raise ValueError("Mismatched source ID")
                yield card_id, row['name']
        else:
            raise ValueError("Expected .csv, .jsonl or .html")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('files', nargs='+', type=Path, help='oldest to newest')
    parser.add_argument('--database', type=Path, default=DEFAULT_DB)
    args = parser.parse_args()
    args.database.parent.mkdir(exist_ok=True, parents=True)
    db = sqlite3.connect(args.database)
    with db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("""CREATE TABLE IF NOT EXISTS cards (
            id TEXT PRIMARY KEY NOT NULL,
            name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 120)
        ) WITHOUT ROWID""")
        db.execute("CREATE INDEX IF NOT EXISTS cards_name ON cards(name)")
        for path in args.files:
            batch = {}
            for card_id, name in rows(path):
                if not isinstance(card_id, str) or not re.fullmatch(r'[1-9][0-9]{0,19}', card_id):
                    raise ValueError(f"Invalid ID in {path}")
                if not isinstance(name, str) or not name.strip() or not name.isprintable():
                    raise ValueError(f"Invalid name for {card_id}")
                name = ' '.join(name.split())
                if batch.setdefault(card_id, name) != name:
                    raise ValueError(f"Conflicting names for {card_id} in {path}")
            if not batch:
                raise ValueError(f"No player records in {path}")
            db.executemany("""INSERT INTO cards(id, name) VALUES (?, ?)
                ON CONFLICT(id) DO UPDATE SET name=excluded.name
                WHERE cards.name <> excluded.name""", batch.items())
            print(f"{path.name} — {len(batch):,} card IDs")
        count, names = db.execute("SELECT count(*), count(DISTINCT name) FROM cards").fetchone()
    db.close()
    print(f"{count:,} cards · {names:,} distinct names")


if __name__ == '__main__':
    main()
