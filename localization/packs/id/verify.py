from pathlib import Path
import json
import re
import subprocess
import sys

pack = Path(__file__).resolve().parent
root = pack.parents[2]
sys.dont_write_bytecode = True
sys.path.insert(0, str(pack.parent / "tr"))
from source_tables import extra

report = json.loads(
    subprocess.check_output(
        ["node", "scripts/localization/inventory.cjs"], cwd=root, text=True
    )
)
tables = extra(root)
bilingual = json.loads(
    subprocess.check_output(
        ["node", str(pack.parent / "tr" / "bilingual.cjs")], cwd=root, text=True
    )
)
for file, dictionary in bilingual.items():
    tables.setdefault(file, {}).update(dictionary)
for row in report["rows"]:
    if "en" in row["values"]:
        anchor = row["id"].split("::", 1)[1]
        tables.setdefault(row["file"], {})[anchor] = row["values"]["en"]
source = (root / "index.html").read_text().split("const hubCopy={", 1)[1]
shell = re.search(r"^en:\{(.+)\}$", source, re.MULTILINE)[1]
shell_keys = {"hubCopy." + k: v for k, v in re.findall(r"(\w+):'([^']*)'", shell)}
tables["index.html"].update(shell_keys)
messages = json.loads((pack / "messages.json").read_text())
assert {
    k for k in messages["index.html"] if k.startswith("hubCopy.")
} == shell_keys.keys()
tokens = r"\d+|\{[^{}]+\}|%(?:\d+\$)?[sdif](?![a-z])|@[\w]+|https?://\S+|</?[a-zA-Z][^>]*>|\||\n"
for file, dictionary in messages.items():
    assert (root / file).is_file()
    for anchor, localized in dictionary.items():
        source = tables[file][anchor]
        assert isinstance(localized, str) and localized.strip(), (file, anchor)
        assert sorted(re.findall(tokens, localized)) == sorted(
            re.findall(tokens, source)
        ), (file, anchor)
readme = (pack / "README.md").read_text()
for file, count in re.findall(r"\| `([^`]+)` \| (\d+) / \d+ \|", readme):
    expected = int(count) + (len(shell_keys) if file == "index.html" else 0)
    assert len(messages.get(file, {})) == expected, file
print(pack.name, sum(len(table) for table in messages.values()), "validated")
