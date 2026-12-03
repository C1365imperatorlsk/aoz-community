"""Emit a partial preview overlay and the exact missing anchors, without fallback."""
import argparse
import json
import re
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
WEST = "f7e642cadd2f4a0fca533d8020788733184863c0"


def project(lang):
    pack = json.loads((HERE.parent / lang / "messages.json").read_text())
    reference = json.loads(subprocess.check_output([
        "git", "-C", str(ROOT), "show", WEST + ":localization/packs/fr/messages.json"
    ]))
    result = {file: {} for file in reference}
    missing = {}
    tech = (ROOT / "data/technology-locales.js").read_text()
    tech_keys = re.search(r"const techKeys='([^']+)'", tech)[1].split()
    additional = json.loads(re.search(r'Object.fromEntries\((\["allianceAcademy".*?\])\.map', tech)[1])
    search = (ROOT / "data/tactical-search-index.js").read_text()
    catalog = json.loads(search.split("const aozSearchCatalog=", 1)[1].strip().removesuffix(";"))
    bindings = json.loads((HERE / "hub-bindings.json").read_text())
    for file, expected in reference.items():
        source = pack[file]
        mapped = dict(source)
        for key, value in source.items():
            alias = key.removeprefix("bilingual::")
            alias = re.sub(r"(AOZEditorExtrasWords|::empressCopy|::titanCopy|::iosGuide)([a-zA-Z]+\[)", r"\1.\2", alias)
            alias = re.sub(r'^effectEn\[(".*")\]$', lambda m: "effectEn." + json.loads(m[1]), alias)
            alias = re.sub(r"^buildingEffectNames\[(\d+)\]$", r"buildingEffectNames.\1", alias)
            if file == "data/technology-locales.js":
                alias = alias.replace("techEffectRows[", "techEffectTranslations[").replace("techNameRows[", "techNames[")
                for prefix, keys in [("techUiRows", tech_keys), ("techAdditionalWords", additional)]:
                    match = re.fullmatch(prefix + r"\[(\d+)\]", key)
                    if match:
                        alias = "techWords." + keys[int(match[1])]
            match = re.fullmatch(r"aozSearchCatalog.tech\[(\d+)\]\[1\]", key)
            if match:
                row = catalog["tech"][int(match[1])]
                alias = f"aozSearchCatalog.tech[id={row[0]}]"
            if alias in expected:
                if alias in mapped and mapped[alias] != value:
                    raise ValueError((file, key, alias))
                mapped[alias] = value
        if file == "data/officer-equipment-ui.js":
            # eqName and skName use these ID offsets in the application renderer.
            for key, value in pack["data/officer-equipment.js"].items():
                match = re.fullmatch(r"officerEquipmentData\.(eq|skills)\[id=(\d+)\]\.name", key)
                if match:
                    table, base = ("officerEquipmentNames", 68681730) if match[1] == "eq" else ("officerEquipmentSkillNames", 101515266)
                    mapped[f"{table}[{int(match[2]) - base}]"] = value
        if file == "index.html":
            for key, (origin, anchor) in bindings.items():
                mapped["hubCopy." + key] = pack[origin][anchor]
        result[file] = {key: mapped[key] for key in expected if key in mapped}
        if absent := sorted(expected.keys() - mapped.keys()):
            missing[file] = absent
    return {"overlay": result, "missing": missing}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("lang", choices=("tr", "pl", "ms", "id"))
    args = parser.parse_args()
    print(json.dumps(project(args.lang), ensure_ascii=False, indent=2))
