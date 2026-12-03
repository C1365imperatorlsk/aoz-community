"""Write four compatible input packs to a new directory for the pinned preview build."""
import argparse
import json
import re
from pathlib import Path

from western_adapter import HERE, ROOT, project

languages = ('tr', 'pl', 'ms', 'id')


def prepare(lang):
    projected = project(lang)
    pack = projected['overlay']
    tech = pack['data/technology-locales.js']
    for line in (HERE / 'preview_extra.tsv').read_text().splitlines():
        name, *values = line.split('\t')
        assert len(values) == len(languages)
        key = name if name.startswith('techWords.') else 'techNames[' + json.dumps(name) + ']'
        assert key in projected['missing']['data/technology-locales.js']
        tech[key] = values[languages.index(lang)]
    # The pinned generator requires these 133 unused source slots for schema parity.
    island = 'data/island-source.js'
    names = json.JSONDecoder().raw_decode((ROOT/island).read_text().split('const islandSource = ')[1])[0]['names']
    for key in projected['missing'][island]:
        pack[island][key] = names[key.removeprefix('islandSource.names.')]
    flag = re.search(r"\['"+lang+r"','[^']+','[^']+','([^']+)',false\]", (ROOT/'data/hub-locales.js').read_text())[1]
    pack['data/language-picker.js']['HubLanguagePicker.flags'] = flag
    pack['index.html']['script3::iosGuide.path'] = 'en-us'
    file = 'collections/artifact-progression.json'
    pack[file]['effects[50397512][0]'] = json.loads((ROOT/file).read_text())['effects']['50397512'][0]
    assert all(set(keys) <= pack[file].keys() for file, keys in projected['missing'].items())
    return pack


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    args.output.mkdir()
    for lang in languages:
        folder = args.output / lang
        folder.mkdir()
        (folder/'messages.json').write_text(json.dumps(prepare(lang), ensure_ascii=False))
