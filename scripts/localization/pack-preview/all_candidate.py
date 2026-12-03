"""Build the pinned twenty-language loopback candidate without altering release flags."""
import argparse
import hashlib
import json
import re
from pathlib import Path
import tempfile
import build

LEGACY=('ru','en','es','vi','ar','zh','hr','it','pt')
DRAFTS=('de','nl','fr','ja','ko','th','tr','pl','ms','id')


def search_titles(code,site):
    # Use the same ID, base and suffix as techName() on the detail screen.
    raw=(site/'data/technology-data.js').read_text().split('const technologyData = ',1)[1]
    items={str(row['id']):row for row in json.JSONDecoder().raw_decode(raw)[0]}
    match=re.search(r'(<script type="application/json" id="localPreviewCopy">)(.*?)(</script>)',code,re.S)
    bundles=build.read_json(match[2])
    for bundle in bundles.values():
        tables=bundle['surfaces']
        aliases={}
        for item_id,index_title in tables['tech'].items():
            row=items[item_id]
            display=bundle['technology']['techNames'].get(row['base'],row['base'])+row['suffix']
            if index_title!=display:
                aliases[item_id]=index_title
                tables['tech'][item_id]=display
        tables['techAliases']=aliases
    code=code[:match.start(2)]+build.serialize(bundles).replace('<',r'\u003c')+code[match.end(2):]
    marker="tech[id]||names[i],extra:names.join(' ')"
    return build.one(code,marker,"tech[id]||names[i],extra:[...names,globalThis.aozSurfacePreview?.techAliases[id]||''].join(' ')")


def candidate(output, local_release=False):
    output=output.resolve()
    if output.exists() or output.is_relative_to(build.ROOT):
        raise ValueError('Choose a new directory outside the checkout')
    pins=build.read_json((build.ROOT/'localization/preview-inputs/pins.json').read_text())
    if set(pins)!=set(DRAFTS):
        raise ValueError('Candidate language set changed')
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        workspace=Path(tmp)
        validation={}
        for lang in DRAFTS:
            raw=(build.ROOT/pins[lang]['file']).read_bytes()
            if hashlib.sha256(raw).hexdigest()!=pins[lang]['sha256']:
                raise ValueError('Pack drift: '+lang)
            if lang in ('tr','pl','ms','id'):
                side=(build.ROOT/pins[lang]['file']).with_name('mobile-validation.json').read_bytes()
                if hashlib.sha256(side).hexdigest()!=pins[lang]['validationSha256']:
                    raise ValueError('Validation source drift: '+lang)
                fields=build.lookup(build.read_json(side),'index.html',['#fbForm #fbDescription@validity.valueMissing'])
                validation[lang]=fields['#fbForm #fbDescription@validity.valueMissing']
            target=workspace/'packs'/lang
            target.mkdir(parents=True)
            (target/'messages.json').write_bytes(raw)
        build.LANGUAGES=DRAFTS
        build.PACK_ROOT=workspace/'packs'
        site=workspace/'site'
        build.build(site)
        registry=(site/'data/hub-locales.js').read_text()
        registry=build.one(registry,'const available =',"""const candidateId=['localhost','127.0.0.1','[::1]'].includes(location.hostname)?new URL(location.href).searchParams.get('packPreview'):null;
  const available =""")
        registry=build.one(registry,'all.filter(x => x.released)',"all.filter(x => x.released || (candidateId==='zh-hans' && x.id===candidateId))")
        registry=build.one(registry,'const preferred = normalize(manual);','if(candidateId && active.has(candidateId))return candidateId;\n    const preferred = normalize(manual);')
        (site/'data/local-candidate-registry.js').write_text(registry)
        f=site/'index.html'
        code=build.one(f.read_text(),'src="data/hub-locales.js?v=2"','src="data/local-candidate-registry.js"')
        for key,file in [('artifacts','artifacts'),('decorations','city-decorations')]:
            title=build.read_json((site/f'localization/drafts/zh-Hans/{file}.json').read_text())['ui']['title']
            marker='for(const [l,t] of Object.entries(names))hubCopy[l].'+key+'=t;'
            code=build.one(code,marker,"if(HubLocales.normalize('zh-hans')==='zh-hans')names['zh-hans']="+build.serialize(title).replace('<',r'\u003c')+';'+marker)
        code=search_titles(code,site)
        ids=json.dumps([*LEGACY,'zh-hans',*DRAFTS])
        code=build.one(code,"if(previewCopy){\n      const select=",f"if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&{ids}.includes(previewCandidate)){{\n      const select=")
        code=build.one(code,'select.value=previewLang;','select.value=previewCandidate;')
        code=build.one(code,"previewCopy.languageLabel);","previewCopy?.languageLabel||'Language');")
        code=build.one(code,'for(const id of '+build.serialize(DRAFTS)+'){const entry=', 'for(const id of '+ids+'){const entry=')
        code=build.one(code,'globalThis.aozPreviewChoices[id];','entry.flag;')
        code=build.one(code,"document.documentElement.lang=lang()==='zh'?'zh-Hant':lang()==='zh-hans'?'zh-Hans':lang();","document.documentElement.lang=previewLang||(lang()==='zh'?'zh-Hant':lang()==='zh-hans'?'zh-Hans':lang());")
        messages=build.serialize(validation).replace('<',r'\u003c')
        hook="""<script type="application/json" id="previewFeedbackMessages">MESSAGES</script><script>
(() => {
  if(!globalThis.aozEarlyCopy)return;
  const id=new URL(location.href).searchParams.get('packPreview');
  const messages=JSON.parse(document.getElementById('previewFeedbackMessages').textContent);
  if(!Object.hasOwn(messages,id))return;
  const field=document.querySelector('#fbForm #fbDescription');
  field.addEventListener('invalid',()=>field.setCustomValidity(field.validity.valueMissing?messages[id]:''));
  field.addEventListener('input',()=>field.setCustomValidity(''));
})();
</script>"""
        if local_release:
            from release_fixture import install
            code=install(site,code,DRAFTS)
            hook=hook.replace("new URL(location.href).searchParams.get('packPreview')","document.documentElement.lang")
        f.write_text(build.one(code,'</body>',hook.replace('MESSAGES',messages)+'</body>'))
        site.rename(output)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument("--local-release",action="store_true")
    args=parser.parse_args()
    candidate(args.output,args.local_release)
