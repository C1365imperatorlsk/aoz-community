"""Build a new local-only Hub tree with opt-in previews of three embedded pages."""
import argparse
import calculators
import surfaces
import remaining
import hashlib
import html
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
LANGUAGES = ('de', 'nl', 'fr')
PACK_ROOT = ROOT/'localization/packs'
PREVIEW_IDS = (*LANGUAGES,'ja','ko','th','tr','pl','ms','id')
SHAPE = 'b41ab4044f7e7f3b1efd80bfff9bf9c00a55f66256160d342a0a877d76009d61'


def read_json(text):
    def unique(pairs):
        result = {}
        for key, value in pairs:
            if key in result or key in ('__proto__', 'constructor', 'prototype'):
                raise ValueError(f'Duplicate or reserved key: {key}')
            result[key] = value
        return result
    return json.loads(text, object_pairs_hook=unique)


def serialize(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'))


def one(text, old, new):
    if text.count(old) != 1:
        raise ValueError(f'Expected one integration point: {old[:80]}')
    return text.replace(old, new)


def lookup(pack, file, expected):
    group = pack[file]
    if group.keys() != set(expected):
        raise ValueError(f'Unknown or missing anchors in {file}')
    return group


def load_pack(lang):
    pack = read_json((PACK_ROOT / lang / 'messages.json').read_text())
    validate_pack(pack)
    number_locale=pack['index.html']['script3::numberLocales']
    if not re.fullmatch(re.escape(lang)+r'(?:-[A-Za-z]{2,4})?',number_locale):
        raise ValueError('Unexpected number locale for '+lang)
    return pack


def validate_pack(pack):
    shape = {f: sorted(keys) for f, keys in sorted(pack.items())}
    if hashlib.sha256(serialize(shape).encode()).hexdigest() != SHAPE:
        raise ValueError('Unknown or missing path/anchor in pack')
    for fields in pack.values():
        for text in fields.values():
            if not isinstance(text, str) or not text.strip():
                raise ValueError('Invalid translation value')
    token = re.compile(r'\{\{?\w+\}\}?|\d+|%(?:\d+\$)?[sdif](?![a-z])|\\n|\[[a-f0-9]{6}\]|\[-\]|@\w+|https?://[^\s)]+|%', re.ASCII)
    signatures = []
    for file in sorted(pack):
        for anchor, value in sorted(pack[file].items()):
            found = sorted(token.findall(value))
            if found:
                signatures.append([file, anchor, found])
    if hashlib.sha256(serialize(signatures).encode()).hexdigest() != '6e7f8017c3fb17d89eeac3abf66942f026d9cbec6f0690811170be605f3ef97f':
        raise ValueError('Numeric data, placeholder or protected token drift')


def bio_page(source, pack, lang):
    found = re.search(r'(<script id="data" type="application/json">)(.*?)(</script>)', source, re.S)
    data = read_json(found[2])
    baseline = {'D.ui.' + k: v for k, v in data['ui']['en'].items()}
    for i, row in enumerate(data['quiz']):
        for j, text in enumerate(row['loc']['en']):
            baseline[f'D.quiz[{i}].loc[{j}]'] = text
    fields = lookup(pack, 'biolab-preview.html', [*baseline, '#lang@aria-label'])
    for k, text in baseline.items():
        # A few legacy renderers interpolate text as HTML. Reject markup entirely.
        if re.search(r'[<>\x00-\x08\x0b\x0c\x0e-\x1f]', fields[k]):
            raise ValueError('Unsupported markup in ' + k)
        token = r'\{\w+\}|\d+|%(?:\d+\$)?[sdif]'
        if sorted(re.findall(token, text)) != sorted(re.findall(token, fields[k])):
            raise ValueError('Numbers or placeholders changed in ' + k)
    data['ui'][lang] = {k: fields['D.ui.' + k] for k in data['ui']['en']}
    for i, row in enumerate(data['quiz']):
        row['loc'][lang] = [fields[f'D.quiz[{i}].loc[{j}]'] for j in range(len(row['loc']['en']))]
    source = source[:found.start(2)] + serialize(data).replace('<', r'\u003c') + source[found.end(2):]
    source = one(source, '<select id="lang" aria-label="Language">', '<select id="lang" aria-label="' +
                 html.escape(fields['#lang@aria-label'], quote=True) + '"><option value="' + lang + '">' + lang.upper() + '</option>')
    return source


def ui_fields(pack, sources, file, prefix):
    keys = re.search(r"const keys='([^']+)'\.split", sources[file])[1].split()
    fields = lookup(pack, file, [prefix + '.' + key for key in keys])
    return {k: fields[prefix + '.' + k] for k in keys}


def catalog_data(pack, sources):
    file = 'collections/artifacts.json'
    items = read_json(sources[file])
    groups = {k: {str(row['id']): f"{k}[id={row['id']}].name" for row in items[k]} for k in ('artifacts', 'sets')}
    fields = lookup(pack, file, [anchor for g in groups.values() for anchor in g.values()])
    file = 'collections/artifact-progression.json'
    effects = read_json(sources[file])['effects']
    translated = lookup(pack, file, [f'effects[{i}][0]' for i in effects])
    art = {'ui': ui_fields(pack,sources,'collections/artifacts-locales.mjs','words'),
           'effectNames': {i: translated[f'effects[{i}][0]'] for i in effects}}
    for group, key in [('artifacts','artifactNames'), ('sets','setNames')]:
        art[key] = {i: fields[anchor] for i,anchor in groups[group].items()}

    file = 'decorations/decorations.json'
    decor = read_json(sources[file])
    tables = {}
    for group, prop, target in [('items','en','itemNames'),('sets','name','setNames'),('sets','bonus.name','setBonuses')]:
        tables[target] = {str(r['id']): f"{group}[id={r['id']}].{prop}" for r in decor[group]}
    levels = [level for item in decor['items'] for level in item.get('levels', [])]
    materials = {m['name'] for level in levels for m in level['materials']}
    tables['materialNames'] = {m: 'items[*].levels[*].materials[name='+serialize(m)+'].name' for m in sorted(materials)}
    fields = lookup(pack,file,[a for table in tables.values() for a in table.values()])
    decoration = {k: {i: fields[a] for i,a in table.items()} for k,table in tables.items()}
    effects = {e['name'] for level in levels for e in level['effects'] + level['unlocked']}
    fields = lookup(pack,'decorations/ui.mjs',['effectEn.'+e for e in effects])
    decoration['effectNames'] = {e: fields['effectEn.'+e] for e in sorted(effects)}
    decoration['ui'] = ui_fields(pack,sources,'decorations/locales.mjs','labels')
    return art, decoration


def build_locale(dest, sources, lang):
    pack = load_pack(lang)
    (dest/f'biolab-preview.{lang}.html').write_text(bio_page(sources['biolab-preview.html'],pack,lang))
    art, decor = catalog_data(pack,sources)
    for folder, filename, script, payload in [('collections','artifacts','artifacts',art), ('decorations','index','ui',decor)]:
        target = dest/folder
        (target/f'pack.{lang}.json').write_text(serialize(payload))
        page = one(sources[f'{folder}/{filename}.html'], f'src="{script}.mjs?', f'src="{script}.{lang}.mjs?')
        code = sources[f'{folder}/{script}.mjs']
        load = f"const preview=await fetch('./pack.{lang}.json').then(r=>{{if(!r.ok)throw Error('preview pack');return r.json()}});\n"
        if folder == 'collections':
            start=code.index('const requestedLang=')
            end=code.index('const tabNames=',start)
            code=code[:start]+load+f"const zhHans=null, lang='{lang}', t=preview.ui, nf=new Intl.NumberFormat(lang,{{maximumFractionDigits:1}});\n"+code[code.index('document.documentElement.lang=',start):end]+code[end:]
            code=code.replace('zhHans?.','preview.')
        else:
            start=code.index('const queryLang=')
            end=code.index('document.documentElement.lang=',start)
            code=code[:start]+load+f"const lang='{lang}',localeTag=lang,localized=preview,T=preview.ui;\n"+code[end:]
            code=one(code,'localized?fmt(level)+label:label', 'label')
            field=lookup(pack,'decorations/index.html',['#tabs@aria-label'])
            page=one(page,'aria-label="Разделы"', 'aria-label="'+html.escape(field['#tabs@aria-label'],quote=True)+'"')
        (target/f'{filename}.{lang}.html').write_text(page)
        (target/f'{script}.{lang}.mjs').write_text(code)


def hub(source, sources):
    bundles={}
    for lang in LANGUAGES:
        full=load_pack(lang)
        pack=full['index.html']
        labels={k.removeprefix('hubCopy.'):v for k,v in pack.items() if k.startswith('hubCopy.')}
        words=[pack[f'script3::words#3[{i}]'] for i in range(26)]
        words.extend(pack[f'script3::additionalWords[{i}]'] for i in range(9))
        city_file='data/city-profile-locales.js'
        city=full[city_file]
        profile={k.removeprefix('cityProfileWords.'):v for k,v in city.items() if k.startswith('cityProfileWords.')}
        key_rows=re.findall(r"const keys = '([^']+)'\.split",sources[city_file])
        if len(key_rows)!=2:
            raise ValueError('City import key drift')
        screenshot,video=({key:city[f'{prefix}[{i}]'] for i,key in enumerate(keys.split())}
                          for prefix,keys in zip(('cityImportWords.locales','cityVideoWords.rows'),key_rows))
        if len(profile)+len(screenshot)+len(video)!=len(city):
            raise ValueError('Unbound city-profile fields')
        sync={k.removeprefix('citySyncWords.'):v for k,v in full['data/city-profile-sync-locales.js'].items()}
        bundles[lang]={'labels':labels,'words':words,'city':profile,'screenshots':screenshot,'video':video,'sync':sync,
                       'languageLabel':full['data/language-picker.js']['HubLanguagePicker.words.change'],
                       'frames':{key:pack['script3::'+name] for key,name in [('biolab','names'),('artifacts','names#2'),('decorations','names#3')]},
                       'picker':{key:full['data/language-picker.js']['HubLanguagePicker.words.'+key] for key in ['change','title','close']},
                       'flag':full['data/language-picker.js']['HubLanguagePicker.flags'],'panels':remaining.bundle(full),'surfaces':surfaces.bundle(full),'tables':calculators.other_tables(full),'build':calculators.construction(full),'technology':calculators.technology(full)}
    payload=serialize(bundles).replace('<',r'\u003c')
    source=one(source,'</head>','<script type="application/json" id="localPreviewCopy">'+payload+'</script></head>')
    early="const id=new URL(location.href).searchParams.get('packPreview');if(id&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)){const p=JSON.parse(document.getElementById('localPreviewCopy').textContent);if(Object.hasOwn(p,id)){globalThis.aozEarlyCopy=p[id];globalThis.aozPreviewChoices=Object.fromEntries(Object.entries(p).map(([key,v])=>[key,v.flag]));}}"
    source=one(source,'status.textContent=words[lang]||words.en;',early+'status.textContent=globalThis.aozEarlyCopy?.panels.splash||words[lang]||words.en;')
    source=one(source,'l=words[select?.value]','l=globalThis.aozEarlyCopy?.panels.atmosphere||words[select?.value]')
    guard="""const previewCandidate=new URL(location.href).searchParams.get('packPreview');
const previewLang=['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&['de','nl','fr'].includes(previewCandidate)?previewCandidate:'';
const previewCopy=previewLang?globalThis.aozEarlyCopy:null;
const previewPage=(stem)=>stem+(previewLang?'.'+previewLang:'')+'.html';
"""
    guard=guard.replace("['de','nl','fr']",serialize(LANGUAGES))
    source=one(source,'const lang=()=>',guard+'const lang=()=>')
    source=one(source,'const previewPage=',"""if(previewCopy){
      const select=document.createElement('select');
      select.id='localPackPreviewLanguage';
      select.setAttribute('aria-label',previewCopy.languageLabel);
      for(const id of ['de','nl','fr']){const entry=HubLocales.all.find(item=>item.id===id);const flag=globalThis.aozPreviewChoices[id];select.add(new Option(flag+' '+entry.label,id))}
      select.value=previewLang;
      select.onchange=()=>{const url=new URL(location.href);url.searchParams.set('packPreview',select.value);location.assign(url)};
      document.querySelector('header').append(select);
    }
    const previewPage=""")
    source=one(source,"for(const id of ['de','nl','fr'])",'for(const id of '+serialize(LANGUAGES)+')')
    source=remaining.install(source,one)
    source=surfaces.hub(source,one)
    source=calculators.other_root(calculators.install(source,one),one)
    source=one(source,'const w=()=>words[lang()]||words.en,L=i=>w()[i]', 'const w=()=>previewCopy?.words||words[lang()]||words.en,L=i=>w()[i]')
    source=one(source,'(hubCopy[lang()]?.[k]||hubCopy.en?.[k]||k)', '(previewCopy?.labels[k]||hubCopy[lang()]?.[k]||hubCopy.en?.[k]||k)')
    source=one(source,'function hubLabels(){const l=hubCopy[lang()]','function hubLabels(){const l=previewCopy?{...hubCopy[lang()],...previewCopy.labels}:hubCopy[lang()]')
    for stem in ('biolab-preview','collections/artifacts','decorations/index'):
        source=one(source,"frame.src='"+stem+".html?", "frame.src=previewPage('"+stem+"')+'?")
    source=one(source,"&embedded=1&lang='+encodeURIComponent(lang());","&embedded=1&lang='+encodeURIComponent(previewLang||lang());")
    marker='frame.contentWindow.setHubLanguage?.(lang())'
    if source.count(marker)!=2:
        raise ValueError('Biolab language forwarding changed')
    return source.replace(marker,'frame.contentWindow.setHubLanguage?.(previewLang||lang())')


def build(output):
    output=output.resolve()
    if output.exists() or output.is_relative_to(ROOT):
        raise ValueError('Choose a new directory outside the checkout')
    sources={}
    for file,digest in read_json((HERE/'source-lock.json').read_text()).items():
        raw=(ROOT/file).read_bytes()
        if hashlib.sha256(raw).hexdigest()!=digest:
            raise ValueError('Source drift in '+file)
        sources[file]=raw.decode()
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        stage=Path(tmp)/'site'
        files=subprocess.check_output(['git','ls-files','-z'],cwd=ROOT).decode().split('\0')
        for file in filter(None,files):
            p=Path(file)
            if not (p.parts[0] in ('assets','data','collections','decorations') or
                    (len(p.parts)==1 and (p.suffix=='.html' or file=='analytics-config.json')) or
                    file.startswith('localization/drafts/zh-Hans/') and p.suffix=='.json'):
                continue
            target=stage/p
            target.parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(ROOT/p,target)
        for lang in LANGUAGES:
            build_locale(stage,sources,lang)
        (stage/'index.html').write_text(hub(sources['index.html'],sources))
        file='data/city-profile-ui.js'
        code=one(sources[file],'() => cityProfileWords[lang()]','() => previewCopy?.city || cityProfileWords[lang()]')
        code=one(code,'? citySyncWords[lang()].localRecovered','? (previewCopy?.sync || citySyncWords[lang()]).localRecovered')
        code=one(code,'words = citySyncWords[lang()]','words = previewCopy?.sync || citySyncWords[lang()]')
        (stage/file).write_text(code)
        file='data/city-import-ui.js'
        code=one(sources[file],'const w = cityImportWords[lang]','const w = previewCopy?.screenshots || cityImportWords[lang]')
        code=one(code,'const vw = cityVideoWords[lang]','const vw = previewCopy?.video || cityVideoWords[lang]')
        (stage/file).write_text(code)
        for file in calculators.MODULES:
            (stage/file).write_text(calculators.render_module(file,sources[file]))
        file='data/island-ui.js'
        code=one(sources[file],'T=()=>words[L()]','T=()=>globalThis.aozPreviewTables?.islandWords||words[L()]')
        code=one(code,"name=id=>L()==='ru'?", "name=id=>globalThis.aozPreviewTables?.islandNames['n'+id]||(L()==='ru'?")
        code=one(code,'islandExtraNames[L()][id],setName', 'islandExtraNames[L()][id]),setName')
        (stage/file).write_text(code)
        packs={lang:load_pack(lang) for lang in LANGUAGES}
        for file in ['technology-preview.html','island-preview.html']:
            (stage/file).write_text(calculators.standalone(file,sources[file],packs,one))
        surfaces.modules(stage,sources,one)
        file='data/language-picker.js'
        (stage/file).write_text(one(sources[file],'() => words[state.value]','() => globalThis.aozEarlyCopy?.picker || words[state.value]'))
        (stage/'privacy.html').write_text(surfaces.privacy(sources['privacy.html'],packs,one,serialize))
        stage.rename(output)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument('--languages',nargs='+',choices=PREVIEW_IDS,default=LANGUAGES)
    parser.add_argument('--pack-root',type=Path,default=PACK_ROOT)
    args=parser.parse_args()
    LANGUAGES=tuple(args.languages)
    if len(set(LANGUAGES))!=len(LANGUAGES):
        parser.error('Duplicate locale')
    PACK_ROOT=args.pack_root.resolve()
    build(args.output)
