"""Offline adapters for the editor, legal documents, board and search catalog."""
import re


def rows(group, stem, count):
    return [group[f'{stem}[{i}]'] for i in range(count)]


def bundle(pack):
    index = pack['index.html']
    editor = {k.removeprefix('AOZEditorExtrasWords.'): v for k, v in pack['data/message-editor-locales.js'].items()}
    extras = {k:v for k,v in editor.items() if '[' not in k}
    extras['templates'] = [[editor[f'templates[{i}][0]'], editor.get(f'templates[{i}][1]')] for i in range(8)]
    for key, size in [('destinations',10),('symbolCategories',7)]:
        extras[key] = rows(editor,key,size)
    search = pack['data/tactical-search-index.js']
    return dict(bdWords=rows(index,'script3::bdWords',44),marketCopy=rows(index,'script3::marketCopy',3),
                analyticsPrivacyWords=rows(index,'script3::analyticsPrivacyWords',3),legal=rows(index,'script3::legal',13), contact=rows(index,'script3::contactCopy',4),
                editor=rows(pack['data/message-editor.js'],'installMessageEditor.locale',67), extras=extras,
                board={k.removeprefix('messages.'):v for k,v in pack['data/board09-locales.js'].items()},
                tech={m[1]:v for k,v in search.items() if (m:=re.fullmatch(r'aozSearchCatalog\.tech\[id=(\d+)\]',k))},
                bio=[search[f'aozSearchCatalog.bio[{i}][3]'] for i in range(21)])


def hub(code, one):
    marker='const previewPage='
    code=one(code,marker,'globalThis.aozSurfacePreview=previewCopy?.surfaces;\n'+marker)
    for field,base in [('legal','legal'),('contact','contactCopy'),('bdWords','bdWords'),
                       ('marketCopy','marketCopy'),('analyticsPrivacyWords','analyticsPrivacyWords')]:
        old=f'{base}[lang()]||{base}.en'
        code=one(code,old,'globalThis.aozSurfacePreview?.'+field+'||'+old)
    code=one(code,'a.title.localeCompare(b.title,lang())','a.title.localeCompare(b.title,globalThis.aozSurfacePreview?new URL(location.href).searchParams.get("packPreview"):lang())')
    code=one(code,'for(const [pet,tab,branchId,names] of aozSearchCatalog.bio)',
             'for(const [row,[pet,tab,branchId,names]] of aozSearchCatalog.bio.entries())')
    for kind,index in [('tech','id'),('biolab','row')]:
        prefix="{k:'"+kind+"',title:"
        field='tech' if kind=='tech' else 'bio'
        code=one(code,prefix+"names[i]",prefix+f'globalThis.aozSurfacePreview?.{field}[{index}]||names[i]')
    code=one(code,'const localized=planeNames[lang()]','const localized=globalThis.aozPreviewTables?.planeNames||planeNames[lang()]')
    return one(code,'install({root,config,language:lang,telegram:ntTg',
               'install({root,config,language:()=>globalThis.aozSurfacePreview?new URL(location.href).searchParams.get("packPreview"):lang(),telegram:ntTg')


def modules(stage,sources,one):
    for file,needle,expression,count in [
        ('data/message-editor.js','locale[lang()]||locale.en','globalThis.aozSurfacePreview?.editor',1),
        ('data/message-editor.js','AOZEditorExtrasWords[lang()]||AOZEditorExtrasWords.en','globalThis.aozSurfacePreview?.extras',2),
        ('data/message-editor-tools.js','AOZEditorExtrasWords[language()]||AOZEditorExtrasWords.en','globalThis.aozSurfacePreview?.extras',1)
    ]:
        target=stage/file
        code=target.read_text()
        if code.count(needle)!=count:
            raise ValueError('Editor hook drift in '+file)
        target.write_text(code.replace(needle,expression+'||'+needle))
    file='data/board09-locales.js'
    code=one(sources[file],'const id = registry ? registry.normalize(tag)',
             'if (globalThis.aozSurfacePreview && tag === new URL(location.href).searchParams.get("packPreview")) return tag;\n    const id = registry ? registry.normalize(tag)')
    code=code.replace('messages[language(lang)]','(messages[language(lang)] || globalThis.aozSurfacePreview.board)')
    code=one(code,'if (registry) return registry.languageTag(id);','if (!messages[id]) return id;\n    if (registry) return registry.languageTag(id);')
    (stage/file).write_text(code)


def privacy(code,packs,one,serialize):
    data={}
    for lang,pack in packs.items():
        group=pack['privacy.html']
        data[lang]=dict(copy=rows(group,'script1::data',13),city=group['script1::cityPrivacy'],label=group['#language@aria-label'])
    payload=serialize(data).replace('<',r'\u003c')
    code=one(code,'</head>','<script type="application/json" id="previewPrivacy">'+payload+'</script></head>')
    marker='const rawLang='
    code=one(code,marker,"""const draft=new URL(location.href).searchParams.get('packPreview');
const previews=JSON.parse(document.getElementById('previewPrivacy').textContent);
const active=['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&Object.hasOwn(previews,draft);
if(active)for(const [id,row] of Object.entries(previews)){data[id]=row.copy;cityPrivacy[id]=row.city;sel.add(new Option(HubLocales.all.find(x=>x.id===id).label,id))}
"""+marker)
    code=one(code,"sel.value=data[requested]?requested:'en'","sel.value=active?draft:data[requested]?requested:'en'")
    code=one(code,"k==='zh-hans'?'应用语言':'Language'","active&&previews[k]?previews[k].label:k==='zh-hans'?'应用语言':'Language'")
    return one(code,'HubLocales.languageTag(k);','(active&&previews[k]?k:HubLocales.languageTag(k));')
