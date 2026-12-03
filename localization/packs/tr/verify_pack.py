"""Compare a locale pack to the read-only dictionaries in this checkout."""

import json
from pathlib import Path
import re
import subprocess

from source_tables import extra

MACHINE_SOURCES = {
    "backend/aoz-board-translator/providers.ts",
    "data/city-import-details.js",
}
PROTECTED = re.compile(
    r"\$\d+|\d+|\{[^{}]+\}|%(?:\d+\$)?[sdif](?![a-z])|%|\+|@[\w]+|"
    r"https?://\S+|</?[a-zA-Z][^>]*>|\||\n|[⚠✅❌⌛🧪🎁🔔]"
)
BRANDS = (
    "AOZ Community Hub",
    "Age of Origins",
    "Telegram",
    "GitHub",
    "Supabase",
    "PostHog",
    "PNG",
    "JPG",
    "WebP",
    "MiB",
    "Google Drive",
    "UTF-16",
)


def source_tables(root):
    def run_node(script):
        return json.loads(
            subprocess.check_output(["node", str(script)], cwd=root, text=True)
        )

    inventory = run_node(root / "scripts/localization/inventory.cjs")
    tables = {}
    for row in inventory["rows"]:
        source = row["values"].get("en", "")
        if row["file"] in MACHINE_SOURCES or not re.search("[A-Za-z]", source):
            continue
        anchor = row["id"].split("::", 1)[1]
        tables.setdefault(row["file"], {})[anchor] = source

    for file, dictionary in extra(root).items():
        tables.setdefault(file, {}).update(dictionary)

    bilingual = run_node(Path(__file__).with_name("bilingual.cjs"))
    for file, dictionary in bilingual.items():
        if file not in MACHINE_SOURCES:
            for anchor, source in dictionary.items():
                if "::hubCopy." not in anchor:
                    tables.setdefault(file, {})[anchor] = source

    for dictionary in tables.values():
        for anchor, source in list(dictionary.items()):
            if (
                "不翻译" in source
                or anchor.endswith("::iosGuide.path")
                or source in {"🇷🇺", "🇺🇸", "en"}
                or "🇺🇸" in source
                or ("https://" in source and " " not in source)
            ):
                del dictionary[anchor]

    declaration = (
        (root / "index.html").read_text(encoding="utf-8").split("const hubCopy={", 1)[1]
    )
    english = re.search(r"^en:\{(.+)\}$", declaration, re.MULTILINE)[1]
    for key, source in re.findall(r"(\w+):'([^']*)'", english):
        tables["index.html"]["hubCopy." + key] = source
    return {file: words for file, words in tables.items() if words}


def unique_object(items):
    result = {}
    for key, value in items:
        if key in result:
            raise ValueError(f"Duplicate JSON key {key!r}")
        result[key] = value
    return result


def verify(pack):
    tables = source_tables(pack.parents[2])
    messages = json.loads(
        (pack / "messages.json").read_text(encoding="utf-8"),
        object_pairs_hook=unique_object,
    )
    assert messages.keys() == tables.keys(), messages.keys() ^ tables.keys()
    for file, sources in tables.items():
        words = messages[file]
        assert words.keys() == sources.keys(), (file, words.keys() ^ sources.keys())
        for anchor, source in sources.items():
            translation = words[anchor]
            assert isinstance(translation, str) and translation.strip(), (file, anchor)
            assert not re.search(r"[<>\x00-\x08\x0b\x0c\x0e-\x1f]", translation), (file, anchor)
            assert sorted(PROTECTED.findall(source)) == sorted(
                PROTECTED.findall(translation)
            ), (file, anchor)
            for brand in BRANDS:
                if brand in source:
                    assert brand.casefold() in translation.casefold(), (
                        file,
                        anchor,
                        brand,
                    )
    assert messages["index.html"]["script3::numberLocales"] == pack.name
    print(
        pack.name, sum(len(words) for words in messages.values()), "anchors validated"
    )
