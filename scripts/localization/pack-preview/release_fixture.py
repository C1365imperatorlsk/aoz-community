"""Generate a separate loopback-only release rehearsal, including the nested registry."""
from build import one, serialize


def install(site,code,drafts):
    registry=site/'data/hub-locales.js'
    source=registry.read_text()
    marker="].map(([id,tag,label,flag,released,direction='ltr']) => Object.freeze({id,tag,label,flag,released,direction})));"
    replacement=marker.replace('flag,released,direction}',"flag,released:released||['localhost','127.0.0.1','[::1]'].includes(location.hostname),direction}")
    registry.write_text(one(source,marker,replacement))
    code=one(code,'src="data/local-candidate-registry.js"','src="data/hub-locales.js?v=2"')
    # Read the application's own persisted language before any dictionary renders.
    read="HubLocales.pick(localStorage.getItem('aozHubManualLang'),localStorage.getItem('aozHubLang'),null,navigator.languages)"
    query="new URL(location.href).searchParams.get('packPreview')"
    code=code.replace('const id='+query+';', 'const id='+read+';')
    code=one(code,'const previewCandidate='+query+';', 'const previewCandidate='+read+';')
    start=code.index("if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&[")
    end=code.index("globalThis.aozPanelPreview=",start)
    # Keep all module initialization following the draft selector.
    close=code.index("document.querySelector('header').append(select);",start)
    stop=code.index('}',close)+1
    assert stop<=end
    code=code[:start]+code[stop:]
    code=one(code,"const lang=()=> $('lang').value","const lang=()=>"+serialize(drafts)+".includes($('lang').value)?'en':$('lang').value")
    code=one(code,"localStorage.setItem('aozHubManualLang',lang());localStorage.setItem('aozHubLang',lang())","localStorage.setItem('aozHubManualLang',$('lang').value);localStorage.setItem('aozHubLang',$('lang').value)")
    code=one(code,'}catch(e){}hubOldLang();hubLabels()','}catch(e){}location.reload()')
    code=code.replace('new URL(location.href).searchParams.get("packPreview")','previewLang')
    board=site/'data/board09-locales.js'
    board.write_text(one(board.read_text(),'tag === new URL(location.href).searchParams.get("packPreview")','tag === document.documentElement.lang'))
    return code
