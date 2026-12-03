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
        ('s=()=>tx[lang()]','s=()=>previewCopy?.build.tx||tx[lang()]'),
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
    init="""if(previewCopy){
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
    return one(source,'api=TechnologyUI.install(root,lang,',init+'api=TechnologyUI.install(root,()=>previewLang||lang(),')
