"""Audit distinct pack anchors that reach files in the static preview build."""
import itertools
import re
import string
import tempfile
from pathlib import Path
from unittest.mock import patch

import build


def measure():
    pack=build.load_pack('de')
    letters=itertools.product(string.ascii_lowercase,repeat=3)
    anchors={}
    marked={}
    for file,group in pack.items():
        marked[file]={}
        for key,value in group.items():
            tag='AOZMARK'+''.join(next(letters))
            anchors[tag]=(file,key)
            marked[file][key]=value+tag
    with tempfile.TemporaryDirectory() as folder:
        site=Path(folder)/'site'
        with patch.object(build,'load_pack',return_value=marked):
            build.build(site)
        found=set()
        for path in site.rglob('*'):
            if path.suffix in {'.js','.mjs','.html','.json'}:
                found.update(re.findall(r'AOZMARK[a-z]{3}',path.read_text()))
    return {file:[key for tag,(source,key) in anchors.items() if source==file and tag in found] for file in pack}


if __name__=='__main__':
    import json
    print(json.dumps(measure(),ensure_ascii=False,indent=2))
