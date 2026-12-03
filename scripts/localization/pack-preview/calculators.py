"""Bind text-only calculator fields; array anchors preserve their original positions."""
import json
import re


def fields(group, prefix):
    return {key[len(prefix):]: text for key, text in group.items() if key.startswith(prefix)}


def array(group, prefix, size):
    keys = {f'{prefix}[{i}]' for i in range(size)}
    actual = {key for key in group if key.startswith(prefix + '[')}
    if actual != keys:
        raise ValueError(f'Unexpected positions in {prefix}')
    return [group[f'{prefix}[{i}]'] for i in range(size)]


def construction(pack):
    group = pack['index.html']
    labels = fields(group, 'script3::tx.')
    labels['resources'] = [labels.pop(f'resources[{i}]') for i in range(5)]
    result = {'tx': labels, 'names': fields(group, 'script3::db.names.'),
              'plan': fields(group, 'script3::plannerText.'), 'duration': fields(group, 'script3::durationCopy.')}
    for key,size in [('words',20),('extraWords',6),('bcEffectCopy',7),('bcUnitCopy',3),('bcEffectLabels',27)]:
        result[key] = array(group,'script3::'+key,size)
    # Legacy building reports interpolate translated labels into HTML text nodes.
    if any('<' in v or '>' in v for k,v in group.items() if k.startswith(tuple('script3::'+s for s in ('tx.','db.names.','plannerText.','durationCopy.')))):
        raise ValueError('Markup in building label')
    return result


def technology(pack):
    group=pack['data/technology-locales.js']
    result={'words':fields(group,'techWords.')}
    for table in ['techNames','techEffectTranslations','techSkillDescriptions']:
        values={}
        for anchor,text in group.items():
            if anchor.startswith(table+'[') and anchor.endswith(']'):
                key=json.loads(anchor[len(table)+1:-1])
                values[str(key)]=text
        result[table]=values
    return result


def install(source, one):
    for old,new in [
        ('s=()=>tx[lang()]','s=()=>previewCopy?{...tx[lang()],...previewCopy.build.tx}:tx[lang()]'),
        ('name=k=>db.names[k][lang()]','name=k=>previewCopy?.build.names[k]||db.names[k][lang()]'),
        ('pt=()=>plannerText[lang()]','pt=()=>previewCopy?.build.plan||plannerText[lang()]'),
        ("const w=()=>words[lang()]||words.en, root=$('hubBuild')","const w=()=>previewCopy?.build.words||words[lang()]||words.en, root=$('hubBuild')"),
        ('ew=()=>extraWords[lang()]','ew=()=>previewCopy?.build.extraWords||extraWords[lang()]'),
        ('bcEffectText=()=>bcEffectCopy[lang()]','bcEffectText=()=>previewCopy?.build.bcEffectCopy||bcEffectCopy[lang()]'),
        ('bcUnitText=()=>bcUnitCopy[lang()]','bcUnitText=()=>previewCopy?.build.bcUnitCopy||bcUnitCopy[lang()]'),
        ('const names=bcEffectLabels[lang()]','const names=previewCopy?.build.bcEffectLabels||bcEffectLabels[lang()]')]:
        source=one(source,old,new)
    if source.count('const l=durationCopy[lang()]')!=2:
        raise ValueError('Duration renderer changed')
    source=source.replace('const l=durationCopy[lang()]','const l=previewCopy?.build.duration||durationCopy[lang()]')
    return one(source,'api=TechnologyUI.install(root,lang,',TECH_INSTALL+'api=TechnologyUI.install(root,()=>previewLang||lang(),')


TECH_INSTALL="""if(previewCopy){
      const text=previewCopy.technology;
      techWords[previewLang]=text.words;
      for(const [table,values] of [[techNames,text.techNames],[techEffectTranslations,text.techEffectTranslations],[techSkillDescriptions,text.techSkillDescriptions]]){
        for(const [key,value] of Object.entries(values)){
          if(!Object.hasOwn(table,key))throw Error('Technology source key changed');
          table[key][previewLang]=value;
        }
      }
      techLanguages.push(previewLang);
    }"""


MODULES = {
    'data/plane-ui.js': 'planeWords planeNames planeHelp planeNavigationCopy planeEffectSpecificLabels planeActiveDescriptions planeActiveLabels planeAttributes',
    'data/officer-planner.js': 'officerActiveMechanics officerAuditData.words officerEquipmentNames officerEquipmentSkillNames officerEquipmentWords officerExtraWords officerHubWords officerLearnableData.words officerLocalizedNames officerMechanicWords officerPowerSkillWords officerPowerWords officerRules1724 officerRulesExtra officerVerifiedWords officerWords',
    'data/officer-learnable.js': 'officerAuditData.words officerFortifyWords officerRulesExtra officerVerifiedWords officerWords',
    'data/officer-equipment-ui.js': 'officerEquipmentNames officerEquipmentSkillNames officerEquipmentWords officerFortifyWords officerMechanicWords',
    'data/titan-talents/empress-planner.js': 'edAwakeDesc edWords epBattleText epDescriptions epExtra epWords etCopy etNames msEffectText msNames msSkinText msWords teCopy teCrownCopy teGateCopy teLegCopy teTailCopy teWeaponCopy titanAuditCopy titanEffectAuditText ttCopy ttVerifiedCopy',
}


def slots(group, name):
    entries = {}
    for k,v in group.items():
        if k == name:
            return v
        if k.startswith(name+'['):
            tail=k[len(name):]
            if not re.fullmatch(r'(?:\[\d+\])+',tail):
                raise ValueError('Unsupported calculator anchor '+k)
            entries[tuple(map(int,re.findall(r'\d+',tail)))]=v
    if not entries:
        raise ValueError('Missing calculator dictionary '+name)
    def nest(data):
        if () in data:
            if len(data)!=1:
                raise ValueError('Conflicting table depth '+name)
            return data[()]
        return [nest({k[1:]:v for k,v in data.items() if k[0]==i})
                if any(k[0]==i for k in data) else '' for i in range(max(k[0] for k in data)+1)]
    return nest(entries)


def other_tables(pack):
    tables={}
    for file in MODULES:
        if any('<' in text or '>' in text for text in pack[file].values()):
            raise ValueError('Markup in calculator dictionary '+file)
    tables['planeCompareNote']=pack['data/plane-ui.js']['renderPlaneDevelopment.compareEffect.notes']
    for file,names in MODULES.items():
        group=pack[file]
        for name in names.split():
            if name not in tables and any(k==name or k.startswith(name+'[') for k in group):
                tables[name]=slots(group,name)
    group=pack['data/officer-learnable.js']
    for name in ['officerLearnableData.labels','officerLearnableData.words']:
        tables[name]=slots(group,name)
    for name in ['officerActiveMechanics','officerMechanicWords']:
        tables[name]=slots(group,name)
    talents=pack['data/titan-talents/empress-planner.js']
    tables['edWords'].append(talents['(inline)'])
    tables['etNames'].extend(slots(talents,'epRedNames'))
    tables['epDescriptions'].extend(slots(talents,'epMoreDescriptions'))
    tables['epWords'][10]=tables['epExtra'][9]
    tables['epWords'][21]=tables['edWords'][46]
    group=pack['index.html']
    for name in ['tvWords','tvEvoCopy','tArtworkCopy']:
        tables[name]=slots(group,'script3::'+name)
    tables['warplaneBase']=slots(group,'script3::words#2')
    t={}
    for name in ['titanCopy','empressCopy']:
        for key,v in fields(group,'script3::'+name+'.').items():
            if '[' not in key:
                t[key]=v
            else:
                field=key.split('[')[0]
                t[field]=slots(group,'script3::'+name+'.'+field)
    if any('<' in v or '>' in v for k,v in group.items() if k.startswith(('script3::titanCopy.','script3::empressCopy.'))):
        raise ValueError('Markup in titan report')
    t.update(fields(group,'script3::(inline)#6.'))
    tables['titanCopy']=t
    iw=fields(pack['data/island-ui.js'],'IslandUI.words.')
    port=slots(pack['data/island-locales.js'],'islandPortPlanWords')
    iw.update(zip(['portPlan','portPlanTip','electroChance','electroDamage','needLevel','electroDesc'],port,strict=True))
    catalog=slots(pack['data/island-ui.js'],'IslandUI.catalogWords')
    iw.update(zip(['search','sort','sortDefault','sortName','sortPower','sortLuxury','sortRarity','results'],catalog,strict=True))
    iw['fragmentArt']=pack['data/island-ui.js']['IslandUI.fragmentArtWords']
    tables['islandWords']=iw
    tables['islandNames']={k:v for k,v in fields(pack['data/island-source.js'],'islandSource.names.').items() if re.fullmatch(r'n[0-9]+',k)}
    return tables


def render_module(file, source):
    names={name:name for name in MODULES[file].split()}
    if file=='data/plane-ui.js':
        names['notes']='planeCompareNote'
    if 'officer' in file:
        names.update({'A.labels':'officerLearnableData.labels','A.words':'officerLearnableData.words'})
    for name,key in names.items():
        # Only named runtime language lookups. Declarations, literals and numbers stay intact.
        regex=r'(?<![\w.])'+re.escape(name)+r'\[(?:lang\(\)|locale|L)\]'
        source=re.sub(regex,lambda m:"(globalThis.aozPreviewTables?.["+json.dumps(key)+"]??"+m[0]+")",source)
    return source


def other_root(source, one):
    source=one(source,'const previewPage=', 'globalThis.aozPreviewTables=previewCopy?.tables;\nif(previewCopy){for(const [key,index] of Object.entries(edStatKeys))previewCopy.tables.etCopy[epKeys[key]]=previewCopy.tables.edWords[index]}\nconst previewPage=')
    for name in ['tvWords','tvEvoCopy','tArtworkCopy']:
        source=one(source,name+'[lang()]||'+name+'.en','previewCopy?.tables.'+name+'||'+name+'[lang()]||'+name+'.en')
    source=one(source,'const tText=()=>titanCopy[lang()]','const tText=()=>previewCopy?{...titanCopy[lang()],...previewCopy.tables.titanCopy}:titanCopy[lang()]')
    source=one(source,'const l=()=>words[lang()]||words.en,save=', 'const l=()=>previewCopy?.tables.warplaneBase||words[lang()]||words.en,save=')
    source=one(source,"node('h2','',hubCopy[lang()].plane)","node('h2','',previewCopy?.labels.plane||hubCopy[lang()].plane)")
    return source


def standalone(file,source,packs,one):
    tech=file=='technology-preview.html'
    button='language' if tech else 'locale'
    payload={}
    for lang,pack in packs.items():
        text=technology(pack) if tech else other_tables(pack)
        payload[lang]={
            'copy':text if tech else {k:text[k] for k in ('islandNames','islandWords')},
            'label':pack[file]['#'+button+'@aria-label']
        }
    serialized=json.dumps(payload,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
    source=one(source,'</head>','<script type="application/json" id="previewData">'+serialized+'</script></head>')
    start="const language=document.getElementById('"+button+"');"
    script="""
    const initial=new URL(location.href).searchParams.get('packPreview');
    const packs=JSON.parse(document.getElementById('previewData').textContent);
    const enabled=['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&Object.hasOwn(packs,initial);
    if(enabled){
      for(const [id,entry] of Object.entries(packs)){
        language.add(new Option(new Intl.DisplayNames([id],{type:'language'}).of(id),id));
        REGISTER
      }
      language.value=initial;
      document.documentElement.lang=initial;
    }
    const updatePreview=()=>{
      const entry=enabled?packs[language.value]:null;
      language.setAttribute('aria-label',entry?.label||'Language');
      INSTALL
    };
    updatePreview();
    """
    register="const previewLang=id,previewCopy={technology:entry.copy};"+TECH_INSTALL if tech else ''
    install='' if tech else 'globalThis.aozPreviewTables=entry?.copy;'
    source=one(source,start,start+script.replace('REGISTER',register).replace('INSTALL',install))
    return one(source,'language.onchange=()=>{','language.onchange=()=>{updatePreview();')
