"""Build the pinned twenty-language loopback candidate without altering release flags."""
import argparse
import hashlib
import json
from pathlib import Path
import tempfile
import build

LEGACY=('ru','en','es','vi','ar','zh','hr','it','pt')
DRAFTS=('de','nl','fr','ja','ko','th','tr','pl','ms','id')


def candidate(output):
    output=output.resolve()
    if output.exists() or output.is_relative_to(build.ROOT):
        raise ValueError('Choose a new directory outside the checkout')
    pins=build.read_json((build.ROOT/'localization/preview-inputs/pins.json').read_text())
    if set(pins)!=set(DRAFTS):
        raise ValueError('Candidate language set changed')
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        workspace=Path(tmp)
        for lang in DRAFTS:
            raw=(build.ROOT/pins[lang]['file']).read_bytes()
            if hashlib.sha256(raw).hexdigest()!=pins[lang]['sha256']:
                raise ValueError('Pack drift: '+lang)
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
        ids=json.dumps([*LEGACY,'zh-hans',*DRAFTS])
        code=build.one(code,"if(previewCopy){\n      const select=",f"if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&{ids}.includes(previewCandidate)){{\n      const select=")
        code=build.one(code,'select.value=previewLang;','select.value=previewCandidate;')
        code=build.one(code,"previewCopy.languageLabel);","previewCopy?.languageLabel||'Language');")
        code=build.one(code,'for(const id of '+build.serialize(DRAFTS)+'){const entry=', 'for(const id of '+ids+'){const entry=')
        code=build.one(code,'globalThis.aozPreviewChoices[id];','entry.flag;')
        code=build.one(code,"document.documentElement.lang=lang()==='zh'?'zh-Hant':lang()==='zh-hans'?'zh-Hans':lang();","document.documentElement.lang=previewLang||(lang()==='zh'?'zh-Hant':lang()==='zh-hans'?'zh-Hans':lang());")
        f.write_text(code)
        site.rename(output)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    candidate(parser.parse_args().output)
