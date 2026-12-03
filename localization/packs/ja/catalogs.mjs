import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(p,'utf8');
export const catalogFields={};
function add(path,group,value){
 const out=catalogFields[path]??={};
 function visit(k,v){
  if(typeof v==='string'){out[k]=v;return;}
  if(!v||typeof v!=='object')throw Error('Unexpected catalog value '+k);
  for(const [key,val] of Object.entries(v))visit(k+'.'+key,val);
 }
 visit(group,value);
}
function literal(s,name){
 const match=s.match(new RegExp('\\b'+name+'\\s*=\\s*(?:Object\\.freeze\\()?([\\[{])'));
 if(!match)throw Error('Missing '+name);
 const start=match.index+match[0].length-1;
 let depth=0,quote='';
 for(let i=start;i<s.length;i++){
  const c=s[i];
  if(quote){if(c==='\\')i++;else if(c===quote)quote='';continue;}
  if(c==='"'||c==="'"){quote=c;continue;}
  if(c==='{'||c==='[')depth++;
  if((c==='}'||c===']')&&!--depth)return vm.runInNewContext('('+s.slice(start,i+1)+')');
 }
 throw Error('Unclosed '+name);
}
const index='index.html', html=read(index);
const search=html.split('/* AOZ Tactical 2.0')[1];
add(index,'#tactical.words',literal(search,'words').en);
add(index,'additionalWords',literal(search,'additionalWords').en);
