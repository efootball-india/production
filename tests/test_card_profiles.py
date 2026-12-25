import runpy
import unittest
from pathlib import Path

module = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'scripts' / 'import-card-profiles.py'))


class CardProfileTest(unittest.TestCase):
    def test_imports_the_same_26_stats_for_base_and_build(self):
        row = {}
        for index, key in enumerate(module['STATS']):
            field = module['CSV_KEYS'].get(key, key)
            row[field] = str(50 + index)
            row['max_' + field] = str(60 + index)
        base = module['read_stats'](row)
        trained = module['read_stats'](row, 'max_')
        self.assertEqual(len(base), 26)
        self.assertEqual(base['ballWinning'], int(row['tackling']))
        self.assertEqual(base['gkClearing'], int(row['gkParrying']))
        self.assertEqual(base['setPieceTaking'], int(row['placeKicking']))
        self.assertTrue(all(trained[k] == v + 10 for k, v in base.items()))

    def test_rejects_wrong_card_or_incomplete_payload(self):
        card = dict(id='7654', position='SS', overallRating=91,
                    stats={key: 71 for key in module['STATS']})
        validate = module['validate']
        url = 'https://efhub.com/players/7654'
        validate(card, url)
        with self.assertRaises(ValueError):
            validate(card, url + '9')
        card['stats']['heading'] = None
        with self.assertRaises(ValueError):
            validate(card, url)


if __name__ == '__main__':
    unittest.main()
