"""Create an offline, reproducible all-20 static staging ZIP outside the checkout."""
import argparse
import hashlib
from pathlib import Path
import tempfile
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from all_candidate import candidate
from build import ROOT, one

LOOP="['localhost','127.0.0.1','[::1]'].includes(location.hostname)"
POLICY=("default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: blob:; connect-src 'self'; frame-src 'self'; worker-src 'none'; "
        "object-src 'none'; base-uri 'none'; form-action 'none'")
READ="HubLocales.pick(localStorage.getItem('aozHubManualLang'),localStorage.getItem('aozHubLang'),null,navigator.languages)"
PREFERENCE="(()=>{try{return "+READ+"}catch{return HubLocales.pick(null,null,null,navigator.languages)}})()"


def create(archive):
    archive=archive.resolve()
    if archive.exists() or archive.is_relative_to(ROOT):
        raise ValueError('Choose a new ZIP outside the repository')
    with tempfile.TemporaryDirectory(dir=archive.parent) as tmp:
        temp=Path(tmp)
        site=temp/'site'
        candidate(site,local_release=True)
        (site/'data/local-candidate-registry.js').unlink()
        reg=site/'data/hub-locales.js'
        reg.write_text(one(reg.read_text(),'released:released||'+LOOP,'released:true'))
        home=site/'index.html'
        code=home.read_text()
        code=one(code,'if(id&&'+LOOP+')','if(id)')
        code=one(code,'const previewLang='+LOOP+'&&','const previewLang=')
        code=code.replace(READ,PREFERENCE)
        code=one(code,'<script src="https://telegram.org/js/telegram-web-app.js?65"></script>','')
        for anchor in ["const p={language:lang()}", "description:desc,language:lang()", "action:'access',lang:lang()"]:
            code=one(code,anchor,anchor.replace('lang()', "document.getElementById('lang').value"))
        home.write_text(code)
        privacy=site/'privacy.html'
        code=one(privacy.read_text(),"new URL(location.href).searchParams.get('packPreview')","new URL(location.href).searchParams.get('lang')||"+PREFERENCE)
        code=one(code,'const active='+LOOP+'&&Object.hasOwn(previews,draft);','const active=true;')
        code=one(code,"sel.value=active?draft:data[requested]?requested:'en'","sel.value=Object.hasOwn(data,draft)?draft:data[requested]?requested:'en'")
        privacy.write_text(code)
        for name in ('island','technology'):
            f=site/(name+'-preview.html')
            code=one(f.read_text(),'<head>','<head><script src="data/hub-locales.js"></script>')
            code=one(code,"new URL(location.href).searchParams.get('packPreview')","new URL(location.href).searchParams.get('lang')||"+PREFERENCE)
            code=one(code,'const enabled='+LOOP+'&&Object.hasOwn(packs,initial);','const enabled=true;')
            code=one(code,'language.value=initial;',"""if(!Array.from(language.options).some(o=>o.value==='zh-hans'))language.add(new Option('简体中文','zh-hans'));
      language.value=HubLocales.normalize(initial)||'en';""")
            f.write_text(code)
        for page in site.rglob('*.html'):
            code=page.read_text()
            marker='<html lang="ru">' if page.name=='download-logo.html' else '<head>'
            code=one(code,marker,marker+'<meta http-equiv="Content-Security-Policy" content="'+POLICY+'">')
            page.write_text(code)
        (site/'LICENSE').write_bytes((ROOT/'LICENSE').read_bytes())
        result=temp/'staging.zip'
        with ZipFile(result,'x') as z:
            for f in sorted(site.rglob('*')):
                if f.is_file():
                    item=ZipInfo(f.relative_to(site).as_posix(),(1980,1,1,0,0,0))
                    item.create_system=3
                    item.external_attr=0o100644<<16
                    z.writestr(item,f.read_bytes(),compress_type=ZIP_DEFLATED,compresslevel=9)
        archive.hardlink_to(result)
        print(hashlib.sha256(archive.read_bytes()).hexdigest(),archive)


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--all20',required=True,action='store_true')
    cli.add_argument('zip',type=Path)
    create(cli.parse_args().zip)
