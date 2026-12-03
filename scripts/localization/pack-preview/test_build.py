import copy
import re
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import build

class BuildTest(unittest.TestCase):
    def test_duplicates_drift_markup(self):
        with self.assertRaises(ValueError):
            build.read_json('{"a":1,"a":2}')
        pack = build.load_pack('de')
        extra = copy.deepcopy(pack)
        extra['privacy.html']['unknown'] = 'Text'
        with self.assertRaisesRegex(ValueError, 'anchor'):
            build.validate_pack(extra)
        changed = copy.deepcopy(pack)
        changed['data/board09-locales.js']['messages.rulesVersion'] = 'Version {date}'
        with self.assertRaisesRegex(ValueError, 'placeholder'):
            build.validate_pack(changed)
        source = (build.ROOT/'biolab-preview.html').read_text()
        pack['biolab-preview.html']['D.ui.title'] = '<b>Text</b>'
        with self.assertRaisesRegex(ValueError, 'markup'):
            build.bio_page(source,pack,'de')

    def test_built_game_data(self):
        def embedded(text):
            return build.read_json(re.search(r'<script id="data" type="application/json">(.*?)</script>',text,re.S)[1])
        with tempfile.TemporaryDirectory() as tmp:
            site=Path(tmp)/'site'
            build.build(site)
            original=embedded((build.ROOT/'biolab-preview.html').read_text())
            for lang in build.LANGUAGES:
                actual=embedded((site/f'biolab-preview.{lang}.html').read_text())
                del actual['ui'][lang]
                for row in actual['quiz']:
                    del row['loc'][lang]
                self.assertEqual(actual,original)
            for folder in ['collections','decorations','data']:
                for source in (build.ROOT/folder).rglob('*'):
                    if source.is_file() and source.suffix in {'.json','.js','.mjs'}:
                        relative=source.relative_to(build.ROOT)
                        if str(relative) in {*build.calculators.MODULES,'data/language-picker.js','data/message-editor.js','data/message-editor-tools.js','data/board09-locales.js','data/island-ui.js','data/city-profile-ui.js','data/city-import-ui.js'}:
                            continue
                        self.assertEqual((site/relative).read_bytes(),source.read_bytes(),str(relative))

    def test_drift_leaves_no_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/'source'
            root.mkdir()
            (root/'index.html').write_text('different')
            output=Path(tmp)/'out'
            with patch.object(build,'ROOT',root):
                with self.assertRaisesRegex(ValueError,'Source drift'):
                    build.build(output)
            self.assertFalse(output.exists())
            output.mkdir()
            with self.assertRaisesRegex(ValueError,'new directory'):
                build.build(output)

if __name__=='__main__':
    unittest.main()
