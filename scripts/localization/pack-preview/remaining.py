"""Bind reviewed feedback, operational panels and installer text."""
import re

PANELS = {'asWords':69,'ntWords':44,'acWords':34,'fbCopy':31,'afWords':31,
          'auWords':27,'ntWelcomeWords':7,'loadingCopy':4,'androidGuide':14}


def bundle(pack):
    index=pack['index.html']
    result={name:[index[f'script3::{name}[{i}]'] for i in range(size)] for name,size in PANELS.items()}
    result['numberLocale']=index['script3::numberLocales']
    result['englishName']=index['script3::asRender.langNames']
    result['splash']=index['script1::words']
    result['atmosphere']=[index[f'script2::words[{i}]'] for i in range(3)]
    result['nav']=index['nav.hubnav@aria-label']
    result['backCopy']=index['script3::backCopy']
    for name,key in [('techMessages','messages'),('planeMessages','renderSafe.messages')]:
        result[name]=[index[f'script3::{key}[{i}]'] for i in range(2)]
    ios={}
    for key,value in index.items():
        if key.startswith('script3::iosGuide.') and not key.endswith('.path'):
            field=key.split('.',1)[1]
            if '[' in field:
                name,ix=re.fullmatch(r'(\w+)\[(\d+)\]',field).groups()
                ios.setdefault(name,[None]*4)[int(ix)]=value
            else:
                ios[field]=value
    result['iosGuide']=ios
    if any('<' in text or '>' in text for k,text in index.items() if k.startswith(tuple('script3::'+key for key in [*PANELS,'iosGuide']))):
        raise ValueError('Unexpected markup in panel translation')
    return result


def install(code,one):
    code=one(code,"const l=hubCopy[code]||hubCopy.en;return 'https://t.me/share/url", "const l=globalThis.aozEarlyCopy?.labels||hubCopy[code]||hubCopy.en;return 'https://t.me/share/url")
    code=one(code,"const previewPage=","if(previewCopy)document.querySelector('nav.hubnav').setAttribute('aria-label',previewCopy.panels.nav);\nconst previewPage=")
    code=one(code,'const locale=numberLocales[lang()]','const locale=globalThis.aozEarlyCopy?.panels.numberLocale||numberLocales[lang()]')
    code=one(code,"title(17);rows(metricRows('lang_',langNames)","if(globalThis.aozPanelPreview)langNames.en=globalThis.aozPanelPreview.englishName;title(17);rows(metricRows('lang_',langNames)")
    for marker,key in [("Object.entries(names))hubCopy[k].biolab=v;","biolab"),("Object.entries(names))hubCopy[l].artifacts=t;","artifacts"),("Object.entries(names))hubCopy[l].decorations=t;","decorations")]:
        code=one(code,marker,marker+"if(globalThis.aozEarlyCopy)names[lang()]=globalThis.aozEarlyCopy.frames."+key+";")
    for name in [*PANELS,'backCopy']:
        if name=='androidGuide':
            continue
        old=f'{name}[lang()]||{name}.en'
        prefix='globalThis.aozPanelPreview?.'+name
        code=one(code,old,prefix+'||'+old)
    # The legacy application appends late strings after dictionary declaration.
    # Preserve the resulting table length and the approved feedback consent suffix.
    marker='const previewPage='
    init="""globalThis.aozPanelPreview=previewCopy?.panels;
const previewPage="""
    code=one(code,marker,init)
    code=one(code,'globalThis.aozPanelPreview?.fbCopy||fbCopy[lang()]||fbCopy.en',
             '(globalThis.aozPanelPreview?feedbackPreview():fbCopy[lang()]||fbCopy.en)')
    marker="const f=key=>$('fb'+key)"
    code=one(code,marker,"""function feedbackPreview(){const p=globalThis.aozPanelPreview,a=[...fbCopy.en];Object.assign(a,p.fbCopy);a[14]+=' '+p.afWords[19];a[26]=p.afWords[20];a[fbCopy.en.length-1]=p.afWords[21];return a}
"""+marker)
    for old,new in [('w=messages[lang()]||messages.en','w=globalThis.aozPanelPreview?.planeMessages||messages[lang()]||messages.en'),
                    ('const words=()=>messages[lang()]||messages.en','const words=()=>globalThis.aozPanelPreview?.techMessages||messages[lang()]||messages.en'),
                    ('l=androidGuide[code]','l=globalThis.aozPanelPreview?.androidGuide||androidGuide[code]')]:
        code=one(code,old,new)
    marker='function iosRender()'
    code=one(code,marker,'function previewIos(code){return globalThis.aozPanelPreview?{...iosGuide[code],...globalThis.aozPanelPreview.iosGuide}:iosGuide[code]}\n'+marker)
    before,after=code.split(marker)
    return before+marker+after.replace('iosGuide[code]','previewIos(code)')
