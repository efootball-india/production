from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / 'scripts' / 'import-card-names.py'


class ImportTest(unittest.TestCase):
    def test_upsert_and_rollback(self):
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            db = folder / 'test.sqlite'
            command = [sys.executable, str(SCRIPT), '--database', str(db)]
            archive = folder / 'cards.csv'
            listing = folder / 'cards.html'
            archive.write_text('id,name\nefhub-9123456789012345,Alec\n2,Alex\n3,Jan\n')
            listing.write_text('<a href="/players/9123456789012345"><img alt="Alex"></a>')
            for _ in range(2):
                subprocess.run([*command, archive, listing], check=True, capture_output=True)
            with sqlite3.connect(db) as conn:
                def entries():
                    return dict(conn.execute('SELECT id, name FROM cards'))
                self.assertEqual(entries(), {'9123456789012345': 'Alex', '2': 'Alex', '3': 'Jan'})
                archive.write_text('id,name\n4,New Player\n')
                for invalid in ['<p>No data</p>', '<a href="/players/4"><img></a>']:
                    listing.write_text(invalid)
                    result = subprocess.run([*command, archive, listing], capture_output=True)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertNotIn('4', entries())
            conn.close()


if __name__ == '__main__':
    unittest.main()
