"""Convert the three East Asian packs using the integration generator's own schema."""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
LOCALES = ('ja','ko','th')
GENERATOR = '43bd0d59e44e3cfa9713e6d54e700aa7648d3ea1'

def read(path):
    return json.loads(path.read_text())

def adapt(root, lang, unused=None):
    pack = read(HERE.parent/lang/'messages.json')
    if unused is not None:
        class Tracked(dict):
            def __getitem__(self, key):
                value = super().__getitem__(key)
                self.remaining.discard(key)
                return value
        for file, entries in pack.items():
            tracked = Tracked(entries)
            tracked.remaining = set(entries)
            unused[file] = tracked.remaining
            pack[file] = tracked
    shape = read(root/'localization/packs/de/messages.json')
    html = (root/'index.html').read_text()
    tech = (root/'data/technology-locales.js').read_text()
    city = (root/'data/city-profile-locales.js').read_text()
    art = read(root/'collections/artifacts.json')
    decor = read(root/'decorations/decorations.json')
    search = json.JSONDecoder().raw_decode((root/'data/tactical-search-index.js').read_text().split('aozSearchCatalog=')[1].strip())[0]
    materials = {}
    for i,item in enumerate(decor['items']):
        for j,level in enumerate(item['levels']):
            for k,m in enumerate(level['materials']):
                v=pack['decorations/decorations.json'][f'items.{i}.levels.{j}.materials.{k}.name']
                assert materials.setdefault(m['name'],v)==v
    tech_keys=re.search(r"const techKeys='([^']+)'",tech)[1].split()
    extra_keys=json.loads(re.search(r'Object.fromEntries\((\["allianceAcademy"[^\n]+?\])\.map',tech)[1])
    effect_ids=json.loads(re.search(r'const bcEffectIds=(\[[^\]]+\])',html)[1])
    extras = read(HERE.parent/lang/'strict-extra.json') if (HERE.parent/lang/'strict-extra.json').exists() else {}
    def convert(f,key):
        if key in extras.get(f,{}):return extras[f][key]
        k=key.split('::')[-1]
        k=re.sub(r'\[(\d+)\]',r'.\1',k)
        k=re.sub(r'\[("(?:[^"\\]|\\.)*")\]',lambda m:'.'+json.loads(m[1]),k)
        k=k.replace('@aria-label','[aria-label]')
        for prefix in ('IslandUI.','HubLanguagePicker.','installMessageEditor.','renderPlaneDevelopment.'):
            k=k.removeprefix(prefix)
        if f.endswith('city-profile-locales.js') and ('.rows.' in k or '.locales.' in k):
            group,_,i=k.split('.')
            keys=re.search(r"const keys = '([^']+)'",city.split('const '+group+' =')[1])[1].split()
            k=group+'.'+keys[int(i)]
        if f.endswith('technology-locales.js') and k.startswith(('techUiRows.','techAdditionalWords.')):
            group,i=k.split('.');k='techWords.'+(tech_keys if group=='techUiRows' else extra_keys)[int(i)]
        if key=='(inline)' and f.endswith('empress-planner.js'):
            k=max((x for x in pack[f] if x.startswith('edWords.')),key=lambda x:int(x.split('.')[1]))
        if f=='index.html':
            if key.startswith('script1::'):k='#aozSplashStatus.words'
            elif key.startswith('script2::'):k='#aozWinterToggle.'+k
            elif k.startswith('words.'):k='#hubBuild.'+k
            for old,new in [('words#2.','#hubPlane.words.'),('words#3.','#tactical.words.'),('messages.','#hubTech.messages.'),('renderSafe.messages.','#hubPlane.renderSafe.messages.')]:
                if k.startswith(old):k=new+k[len(old):]
            alt={'names':'#hubBiolab.names','names#2':'#hub-artifacts.names','names#3':'#hub-decorations.names','(inline)#8':'hubCopy.editorNavOverlay','hubCopy.editorNav':'hubCopy.editorNavOverlay','hubCopy.editor':'locale.0','hubCopy.installHelp':'iosGuide.button','hubCopy.installBack':'iosGuide.back','hubCopy.biolab':'#hubBiolab.names','hubCopy.artifacts':'#hub-artifacts.names','hubCopy.decorations':'#hub-decorations.names','hubCopy.analyticsDesc':'hubCopy.analyticsOverlay.0','hubCopy.analyticsLabel':'hubCopy.analyticsOverlay.1'}
            if key=='nav.hubnav@aria-label':return pack[f]['nav[aria-label]']
            if k=='hubCopy.island':return extras['data/island-source.js']['islandSource.names.decorate_island']
            if k=='numberLocales':return lang
            if k=='iosGuide.path':return 'en-us'  # Existing verified source route; no regional URL inferred.
            if k=='hubCopy.editor':return pack['data/message-editor.js']['locale.0']
            k=alt.get(k,k)
            if k.startswith('(inline)'):
                g,tail=k.split('.',1)
                prefix={'(inline)':'hubCopy.overlay.allVersions','(inline)#2':'hubCopy.overlay.quickWarning','(inline)#3':'hubCopy.overlay.v1Choose','(inline)#4':'hubCopy.overlay.apkBackupTitle','(inline)#5':'hubCopy.overlay.shareApp','(inline)#6':'titanCopy','(inline)#7':'hubCopy.analyticsOverlay'}[g];k=prefix+'.'+tail
            if k.startswith('hubCopy.') and (k not in pack[f] or k=='hubCopy.downloadWarning'):
                options=[a for a in pack[f] if a.startswith('hubCopy.overlay.') and a.split('.')[-1]==k.split('.')[-1]]
                if options:k=options[-1]
        if f=='collections/artifacts.json' or f=='decorations/decorations.json':
            m=re.match(r'(\w+)\[id=(\d+)\]\.(.+)',k)
            if m:
                rows=(art if f.startswith('collections') else decor)[m[1]]
                k=f'{m[1]}.{next(i for i,r in enumerate(rows) if r["id"]==int(m[2]))}.{m[3]}'
            elif '[*]' in k:return materials[json.loads(k.split('[name=')[1].split('].name')[0])]
        if f.endswith('tactical-search-index.js') and '[id=' in k:
            id=int(k.split('[id=')[1][:-1]);i=next(i for i,r in enumerate(search['tech']) if r[0]==id);k=f'aozSearchCatalog.tech.{i}.1'
        if f=='data/building-reference.js':return pack['index.html']['bcEffectLabels.'+str(effect_ids.index(k.split('.')[-1]))]
        if f=='data/island-source.js' and k.startswith('islandSource.names.n'):
            return pack['data/island-locales.js']['islandExtraNames.'+k.split('.n')[-1]]
        if f.endswith('language-picker.js') and k=='flags':return {'ja':'🇯🇵','ko':'🇰🇷','th':'🇹🇭'}[lang]
        return pack[f]['notes' if k=='compareEffect.notes' else k]
    out={};missing=[]
    for f,keys in shape.items():
        out[f]={}
        for key in keys:
            try:out[f][key]=convert(f,key)
            except (KeyError,StopIteration):missing.append([f,key])
    return out,missing

if __name__=='__main__':
    cli=argparse.ArgumentParser();cli.add_argument('integration',type=Path);cli.add_argument('destination',type=Path)
    args=cli.parse_args();root=args.integration.resolve()
    if subprocess.check_output(['git','-C',str(root),'rev-parse','HEAD'],text=True).strip()!=GENERATOR:raise SystemExit('Unsupported integration revision')
    sys.path.insert(0,str(root/'scripts/localization/pack-preview'))
    import build
    result={}
    unused={}
    for lang in LOCALES:
        data,missing=adapt(root,lang,unused if lang=='ja' else None)
        if missing:raise SystemExit(json.dumps(missing,ensure_ascii=False,indent=2))
        build.validate_pack(data);result[lang]=data
    args.destination.mkdir(parents=True,exist_ok=False)
    (args.destination/'unused-anchors.json').write_text(json.dumps({f:sorted(s) for f,s in unused.items() if s},ensure_ascii=False,indent=2)+'\n')
    for lang,data in result.items():
        folder=args.destination/lang;folder.mkdir();(folder/'messages.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
