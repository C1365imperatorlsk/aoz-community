import json
import re


def extra(root):
    output = {}

    def read(path):
        return (root / path).read_text(encoding="utf8")

    def put(path, key, value):
        output.setdefault(path, {})[key] = value

    board = "data/board09-locales.js"
    body = read(board).split("    en: Object.freeze({", 1)[1].split("\n    })", 1)[0]
    for key, val in re.findall(r'^      (\w+): ("(?:[^"\\]|\\.)*")', body, re.M):
        put(board, "messages." + key, json.loads(val))
    backend = "backend/aoz-board-telegram/messages.mjs"
    for name, js in re.findall(
        r"^const (messages|moderationReasons|pendingMessages) = (.+);$",
        read(backend),
        re.M,
    ):
        en = json.loads(js)["en"]
        for k, v in (en.items() if isinstance(en, dict) else enumerate(en)):
            put(backend, name + ("." + k if isinstance(k, str) else f"[{k}]"), v)
    sync = "data/city-profile-sync-locales.js"
    for key, val in re.findall(r"^    (\w+): '([^|]+\|[^|]+)\|", read(sync), re.M):
        put(sync, "citySyncWords." + key, val.split("|")[1])
    for path, var in [
        ("collections/artifacts-locales.mjs", "words"),
        ("decorations/locales.mjs", "labels"),
    ]:
        keys = re.search(r"const keys='([^']+)'", read(path))[1].split()
        vals = re.search(r"^en:'(.+)',$", read(path), re.M)[1].split("|")
        for k, v in zip(keys, vals, strict=True):
            put(path, var + "." + k, v)
    path = "collections/artifact-progression.json"
    for k, v in json.loads(read(path))["effects"].items():
        put(path, "effects[" + k + "][0]", v[0])
    path = "decorations/ui.mjs"
    for k, v in json.loads(
        re.search(r"^const effectEn=(\{[^\n]+\});", read(path), re.M)[1]
    ).items():
        put(path, "effectEn[" + json.dumps(k, ensure_ascii=False) + "]", v)
    path = "data/technology-locales.js"
    for var in ["techNameRows", "techEffectRows"]:
        for row in re.search("const " + var + "=`([^`]+)`", read(path))[1].splitlines():
            k = row.split("|")[0]
            put(path, var + "[" + json.dumps(k, ensure_ascii=False) + "]", k)
    path = "biolab-preview.html"
    d = json.loads(
        re.search(r'<script[^>]+id="data"[^>]*>([^<]+)</script>', read(path))[1]
    )
    for k, v in d["ui"]["en"].items():
        put(path, "D.ui." + k, v)
    for i, q in enumerate(d["quiz"]):
        for j, v in enumerate(q["loc"]["en"]):
            put(path, f"D.quiz[{i}].loc[{j}]", v)
    for k, v in d["names"].items():
        put(path, "D.names[" + k + "]", v)
    path = "data/tactical-search-index.js"
    d = json.JSONDecoder().raw_decode(read(path).split("const aozSearchCatalog=")[1])[0]
    for group in ["tech", "bio"]:
        for i, row in enumerate(d[group]):
            put(
                path,
                f"aozSearchCatalog.{group}[{i}][{len(row)-1}]",
                row[-1][d["langs"].index("en")],
            )
    for path, groups in [
        ("collections/artifacts.json", ["artifacts", "sets"]),
        ("decorations/decorations.json", ["items", "sets"]),
    ]:
        d = json.loads(read(path))
        for group in groups:
            for obj in d[group]:
                field = "en" if group == "items" else "name"
                if obj.get(field):
                    put(path, f"{group}[id={obj['id']}].{field}", obj[field])

    def js_data(path, name):
        start = re.search(r"const " + name + r"\s*=\s*", read(path)).end()
        return json.JSONDecoder().raw_decode(read(path)[start:])[0]

    for path, name in [
        ("data/building-reference.js", "buildingEffectNames"),
        ("data/technology-data.js", "technologyEffectNames"),
    ]:
        for id, text in js_data(path, name).items():
            put(path, f"{name}[{id}]", text)
    path = "data/officer-equipment.js"
    for group, items in js_data(path, "officerEquipmentData").items():
        for item in items:
            put(
                path,
                f"officerEquipmentData.{group}[id={item['id']}].name",
                item["name"],
            )
    path = "data/island-source.js"
    for key, text in js_data(path, "islandSource")["names"].items():
        if re.fullmatch(r"n\d+", key):
            put(path, "islandSource.names." + key, text)
    path = "decorations/decorations.json"
    for row in json.loads(read(path))["sets"]:
        put(path, f"sets[id={row['id']}].bonus.name", row["bonus"]["name"])
    path = "decorations/decorations.json"
    items = json.loads(read(path))["items"]
    item_names = {item.get("name"): item.get("en") for item in items}
    materials = {
        mat["name"]
        for item in items
        for level in item.get("levels", [])
        for mat in level.get("materials", [])
    }
    components = {
        "Детали «рок-звезда»": "Rock Star",
        "Детали «Владыка катастроф»": "Disaster Emperor",
        "Детали «королева холода»": "Winter Queen",
    }
    for label in sorted(materials):
        if label in components:
            text = "Parts: " + components[label]
        else:
            match = re.fullmatch(r"(Фрагменты|Предмет): «(.+)»", label)
            if not match or not item_names.get(match[2]):
                continue
            text = (
                "Fragments: " if match[1] == "Фрагменты" else "Item: "
            ) + item_names[match[2]]
        put(
            path,
            "items[*].levels[*].materials[name="
            + json.dumps(label, ensure_ascii=False)
            + "].name",
            text,
        )
    from html.parser import HTMLParser

    class Attributes(HTMLParser):
        def handle_starttag(self, tag, attrs):
            attrs = dict(attrs)
            if "aria-label" not in attrs:
                return
            selector = (
                ("#" + attrs["id"]) if attrs.get("id") else (tag + "." + attrs["class"])
            )
            put(path, selector + "@aria-label", attrs["aria-label"])

    for path in [
        "index.html",
        "privacy.html",
        "technology-preview.html",
        "island-preview.html",
        "biolab-preview.html",
        "decorations/index.html",
    ]:
        html = read(path)
        Attributes().feed(html)
        if path != "index.html":
            put(
                path, "head > title@text", re.search(r"<title>([^<]+)</title>", html)[1]
            )
    path = "index.html"
    html = read(path)
    for element_id in (
        "aozSplashStatus",
        "sub",
        "aozWinterToggle",
        "heading",
        "buildingLabel",
        "fromLabel",
        "toLabel",
        "calc",
        "foot",
    ):
        match = re.search(
            r'<[a-z0-9]+[^>]*\bid="' + element_id + r'"[^>]*>([^<]+)</', html
        )
        if match:
            put(path, "#" + element_id + "@text", match[1])
    for element, index in (("strong", "0"), ("small", "1")):
        match = re.search(r"<" + element + ' data-fb="' + index + '">([^<]+)</', html)
        put(path, '#fbOpen [data-fb="' + index + '"]@text', match[1])
    for key, text in re.findall(r"tx\.en\.(\w+)='([^']*)'", html):
        put(path, "tx." + key, text)
    return output
