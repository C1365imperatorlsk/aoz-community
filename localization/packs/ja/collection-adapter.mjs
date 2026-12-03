// Build the same named tables consumed by the collection views, without modifying source data.
export function collectionTables(pack,artifacts,progress,decorations){
 const group=(path,prefix)=>Object.fromEntries(Object.entries(pack[path]).filter(([key])=>key.startsWith(prefix+'.')).map(([key,v])=>[key.slice(prefix.length+1),v]));
 const get=(path,key)=>{
  const text=pack[path]?.[key];
  if(typeof text!=='string'||!text.trim())throw Error('Missing '+path+' '+key);
  return text;
 };
 const items='collections/artifacts.json',decor='decorations/decorations.json';
 const byId=(rows,path,key)=>Object.fromEntries(rows.map((row,i)=>[row.id,get(path,key(i))]));
 const artifact={
  ui:group('collections/artifacts-locales.mjs','words'),
  artifactNames:byId(artifacts.artifacts,items,i=>'artifacts.'+i+'.name'),
  setNames:byId(artifacts.sets,items,i=>'sets.'+i+'.name'),
  effectNames:Object.fromEntries(Object.keys(progress.effects).map(id=>[id,get('collections/artifact-progression.json','effects.'+id+'.0')]))
 };
 const decoration={
  ui:group('decorations/locales.mjs','labels'),
  itemNames:byId(decorations.items,decor,i=>'items.'+i+'.en'),
  setNames:byId(decorations.sets,decor,i=>'sets.'+i+'.name'),
  setBonuses:byId(decorations.sets,decor,i=>'sets.'+i+'.bonus.name'),
  materialNames:{},effectNames:group('decorations/ui.mjs','effectEn')
 };
 function assign(table,key,value){
  if(Object.hasOwn(table,key)&&table[key]!==value)throw Error('Inconsistent label for '+key);
  table[key]=value;
 }
 for(const [i,set] of decorations.sets.entries())for(const [j,item] of set.items.entries())assign(decoration.itemNames,item.id,get(decor,'sets.'+i+'.items.'+j+'.en'));
 for(const [i,item] of decorations.items.entries())for(const [j,level] of (item.levels??[]).entries()){
  for(const [k,m] of level.materials.entries())assign(decoration.materialNames,m.name,get(decor,'items.'+i+'.levels.'+j+'.materials.'+k+'.name'));
  for(const e of [...level.effects,...level.unlocked])if(!Object.hasOwn(decoration.effectNames,e.name))throw Error('Missing effect '+e.name);
 }
 return {artifact,decoration};
}
