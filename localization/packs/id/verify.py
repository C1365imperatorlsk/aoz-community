import json
import re
from pathlib import Path

pack = Path(__file__).resolve().parent
root = pack.parents[2]
messages = json.loads((pack / "messages.json").read_text(encoding="utf-8"))
source = (root / "index.html").read_text(encoding="utf-8").split("const hubCopy={", 1)[1]
english = re.search(r"^en:\{(.+)\}$", source, re.MULTILINE)[1]
expected = {"hubCopy." + k: v for k, v in re.findall(r"(\w+):'([^']*)'", english)}
def verify(expected, actual):
    assert actual.keys() == expected.keys(), actual.keys() ^ expected.keys()
    for key, original in expected.items():
        translated = actual[key]
        assert isinstance(translated, str) and translated.strip(), key
        tokens = r"\d+|\{[^{}]+\}|%[sd]"
        assert sorted(re.findall(tokens, translated)) == sorted(re.findall(tokens, original)), key
verify(expected, messages["index.html"])
print("OK", len(expected))
