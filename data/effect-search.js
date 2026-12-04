/* Semantic entry points for substantiated in-game effects; existing search remains intact. */
const AOZEffectSearch=(()=>{
 const localized={"ru":["Энергетический щит · титанам и самолётам на 10 с в начале боя","Внешний вид не подтверждён"],"en":["Energy Shield · titans and warplanes for 10 s at battle start","Appearance not verified"],"es":["Escudo de energía · titanes y aviones durante 10 s al iniciar la batalla","Aspecto no confirmado"],"vi":["Khiên năng lượng · Titan và máy bay trong 10 giây đầu trận","Chưa xác nhận hình dáng"],"ar":["درع الطاقة · للعمالقة والطائرات الحربية لمدة 10 ثوانٍ عند بداية المعركة","المظهر غير مؤكد"],"zh":["能量護盾 · 戰鬥開始時為泰坦與戰機提供 10 秒護盾","外觀尚未確認"],"zh-hans":["能量护盾 · 战斗开始时为泰坦与战机提供 10 秒护盾","外观尚未确认"],"hr":["Energetski štit · titani i ratni avioni 10 s na početku bitke","Izgled nije potvrđen"],"it":["Scudo energetico · titani e aerei per 10 s all’inizio dello scontro","Aspetto non confermato"],"pt":["Escudo de energia · titãs e aviões por 10 s no início da batalha","Aparência não confirmada"],"de":["Energieschild · für Titanen und Kampfflugzeuge, 10 s ab Kampfbeginn","Aussehen nicht bestätigt"],"nl":["Energieschild · titanen en gevechtsvliegtuigen, 10 s bij de start","Uiterlijk niet bevestigd"],"fr":["Bouclier d’énergie · titans et avions pendant 10 s au début du combat","Aspect non confirmé"],"ja":["エネルギーシールド · 戦闘開始時にタイタンと戦闘機を10秒間保護","外見は未確認"],"ko":["에너지 보호막 · 전투 시작 시 타이탄과 전투기를 10초간 보호","외형 미확인"],"th":["โล่พลังงาน · ป้องกันไททันและเครื่องบินรบ 10 วินาทีเมื่อเริ่มต่อสู้","ยังไม่ยืนยันรูปลักษณ์"],"tr":["Enerji kalkanı · savaş başında titanları ve uçakları 10 sn korur","Görünüm doğrulanmadı"],"pl":["Tarcza energetyczna · chroni tytany i samoloty przez 10 s na początku bitwy","Wygląd niepotwierdzony"],"ms":["Perisai tenaga · melindungi Titan dan pesawat selama 10 saat pada awal pertempuran","Rupa belum disahkan"],"id":["Perisai energi · melindungi titan dan pesawat selama 10 detik saat pertempuran dimulai","Tampilan belum dikonfirmasi"]};
 const secondary={"ru":["Защитное силовое поле","Оборонительный вал","Щит для отрядов","Снаряжение: уровень","Навык прорыва","Таланты Императрицы","Ракеты в бою"],"en":["Protection Force Field","Defensive Rampart","Shield for troops","Equipment level","Breakthrough skill","Empress talents","Missiles in battle"],"es":["Campo de fuerza protector","Baluarte defensivo","Escudo para tropas","Nivel de equipo","Habilidad de avance","Talentos de la Emperatriz","Misiles en combate"],"vi":["Trường lực bảo vệ","Thành lũy phòng thủ","Khiên cho binh lính","Cấp trang bị","Kỹ năng đột phá","Tài năng Nữ hoàng","Tên lửa trong trận"],"ar":["حقل قوة واقٍ","متراس دفاعي","درع للقوات","مستوى المعدات","مهارة الاختراق","مواهب الإمبراطورة","صواريخ في المعركة"],"zh":["防護力場","防禦壁壘","部隊護盾","裝備等級","突破技能","女皇天賦","戰鬥飛彈"],"zh-hans":["防护力场","防御壁垒","部队护盾","装备等级","突破技能","女皇天赋","战斗导弹"],"hr":["Zaštitno polje","Obrambeni bedem","Štit za postrojbe","Razina opreme","Vještina proboja","Talenti Carice","Rakete u bitci"],"it":["Campo di forza protettivo","Bastione difensivo","Scudo per le truppe","Livello equipaggiamento","Abilità di svolta","Talenti dell’Imperatrice","Missili in battaglia"],"pt":["Campo de força protetor","Baluarte defensivo","Escudo para tropas","Nível do equipamento","Habilidade de avanço","Talentos da Imperatriz","Mísseis em batalha"],"de":["Schützendes Kraftfeld","Verteidigungswall","Schild für Truppen","Ausrüstungsstufe","Durchbruchsfähigkeit","Talente der Kaiserin","Raketen im Kampf"],"nl":["Beschermend krachtveld","Verdedigingswal","Schild voor troepen","Uitrustingsniveau","Doorbraakvaardigheid","Talenten van de Keizerin","Raketten in de strijd"],"fr":["Champ de force protecteur","Rempart défensif","Bouclier pour les troupes","Niveau d’équipement","Compétence de percée","Talents de l’Impératrice","Missiles en combat"],"ja":["防護フィールド","防御の砦","部隊用シールド","装備レベル","突破スキル","女帝の才能","戦闘中のミサイル"],"ko":["보호 역장","방어 보루","부대용 보호막","장비 레벨","돌파 스킬","여제의 특성","전투 미사일"],"th":["สนามพลังป้องกัน","ป้อมป้องกัน","โล่สำหรับกองทัพ","ระดับอุปกรณ์","ทักษะทะลวง","พรสวรรค์จักรพรรดินี","ขีปนาวุธในการต่อสู้"],"tr":["Koruyucu kuvvet alanı","Savunma siperi","Birlik kalkanı","Ekipman seviyesi","Atılım yeteneği","İmparatoriçe yetenekleri","Savaş füzeleri"],"pl":["Ochronne pole siłowe","Wał obronny","Tarcza dla oddziałów","Poziom wyposażenia","Umiejętność przełomu","Talenty Cesarzowej","Pociski w walce"],"ms":["Medan daya pelindung","Benteng pertahanan","Perisai untuk tentera","Tahap peralatan","Kemahiran terobosan","Bakat Maharani","Peluru berpandu dalam pertempuran"],"id":["Medan gaya pelindung","Benteng pertahanan","Perisai untuk pasukan","Level perlengkapan","Keahlian terobosan","Bakat Maharani","Rudal dalam pertempuran"]};
 const records=new Map([
  ['island:402653235','energy-shield'],['biolab:201326792,skill,','psionic'],
  ['plane:101449731','plane-missile'],['plane:101646341','plane-bomb']
 ]);
 const gear=[
  [68681730,101515273],[68681741,101515273],[68681747,101515273],[68681775,101515273],
  [68681742,101515275],[68681751,101515275],[68681777,101515275]
 ];
 const officers=[[218103837,100859981,'magnetic'],[218103852,100860013,'emily'],[218103853,100860014,'officer-missile']];
 function additional(lang, titles={}){
  const w=secondary[lang]||secondary.en;
  const a=gear.map(([id,skill])=>({k:'officer',effectId:skill===101515273?'force-field':'rampart',title:titles.equipment?.(skill)||w[skill===101515273?0:1],extra:'',option:{adapter:true,id:[id,skill],mode:8}}));
  for(const [id,skill,effectId] of officers){
   const title=titles.officer?.(id,skill);
   if(title)a.push({k:'officer',effectId,title,extra:'',option:{adapter:true,id:[id,skill],mode:3}});
  }
  for(const [i,effectId] of [[6,'bloodfeast'],[8,'blood-activation']]){
   const title=titles.titan?.(i);
   if(title)a.push({k:'titan',effectId,title,extra:'',option:{titanTalent:[1,i]}});
  }
  return a;
 }
 const shield=/щит|купол|shield|escudo|bouclier|schild|scudo|stit\b|khien|perisai|kalkan|tarcza|درع|حاجز|護盾|护盾|シールド|保護膜|보호막|방어막|โล่/u;
 const scoped=/energy|energi|energ|энерг|титан|titan|tytan|самолет|авиа|avion|plane|aircraft|flugzeug|戰機|战机|泰坦|巨人|королев|императриц|queen|empress|emperatriz|остров|island|островн|bar|mini|самол|عـ?مل|طائر/u;
 const visual=/фиолетов|сот[а-я]*|ячейк|purple|violet|hexagon|honeycomb|morado|agujeros|violet|lila|سداسي|بنفسجي|六角|紫色/u;
 const other=/щит\s+города|щит\s+альянса|от разведки|peace shield|city shield|alliance shield|psionic|псионич|кровавое пиршество|bloodfeast/u;
 const canon=value=>String(value??'').toLowerCase().normalize('NFKD').replace(/ё/g,'е').replace(/\p{M}/gu,'').normalize('NFC');
 const idFor=entry=>entry?.effectId||records.get(entry?.k+':'+entry?.option?.id);
 const missile=/ракет|missil|raket|misil|rudal|导弹|飛彈|ミサイル|미사일|صاروخ|صواريخ/u;
 const bomb=/бомб|bomb|bomba|爆弾|炸弹|炸彈|폭탄|قنبلة|قنابل/u;
 const techContext=/титан|titan|tytan|самолет|авиа|avion|plane|aircraft|flugzeug|戰機|战机|泰坦|королев|императриц|queen|empress|emperatriz|остров|island/u;
 const force=/силов[а-я]* поле|force field|campo de fuerza|campo de forca|kraftfeld|champ de force|защитное поле/u;
 const rampart=/бастион|вал оборон|оборонительн[а-я]* вал|rampart|bastion|baluarte|rempart/u;
 const psionic=/псионич|псион|psionic|сая|saya|биолаб|biolab/u;
 const blood=/кровав[а-я]* пир|bloodfeast|festin de sangre/u;
 const bloodActivation=/активаци[а-я]* кровн|blood activation/u;
 const officerQuery=/офицер|officer|oficial|ufficial|offizier/u;
 function score(query,entry){
  const id=idFor(entry);if(!id)return 0;
  const q=canon(query);
  if(id==='plane-missile')return missile.test(q)?(officerQuery.test(q)?0:techContext.test(q)?118:100):0;
  if(id==='plane-bomb')return bomb.test(q)&&techContext.test(q)?110:0;
  if(id==='officer-missile')return missile.test(q)?(officerQuery.test(q)||/кэй|kay|мираж|tracking|самонавод/.test(q)?118:80):0;
  if(id==='bloodfeast')return blood.test(q)?120:0;
  if(id==='blood-activation')return bloodActivation.test(q)?120:0;
  if(id==='psionic'&&psionic.test(q)&&shield.test(q))return 121;
  if(id==='force-field'&&force.test(q))return 122;
  if(id==='rampart'&&rampart.test(q))return 121;
  if(!shield.test(q)||other.test(q))return 0;
  if(id==='energy-shield')return scoped.test(q)||visual.test(q)?115:75;
  if(id==='force-field')return visual.test(q)||techContext.test(q)?112:officerQuery.test(q)?110:69;
  if(techContext.test(q)||visual.test(q))return 0;
  if(id==='magnetic'&&/магнит|magnet|эон|aeon/.test(q))return 120;
  if(id==='emily'&&/эмили|emily/.test(q))return 120;
  return officerQuery.test(q)&&id!=='psionic'?89:60;
 }
 function describe(entry,lang,query){
  if(!score(query,entry))return '';
  const id=idFor(entry), words=localized[lang]||localized.en,w=secondary[lang]||secondary.en,q=canon(query);
  const warning=visual.test(q)?' · '+words[1]:'';
  if(id==='energy-shield')return words[0]+warning;
  if(id==='force-field')return words[0].split(' · ').at(-1)+' · '+w[3]+' 15'+warning;
  if(id==='rampart')return w[2]+' · '+w[3]+' 15';
  if(id==='psionic')return w[2];
  if(id==='bloodfeast'||id==='blood-activation')return w[5]+' · '+w[2];
  if(id.includes('missile')||id==='plane-bomb')return w[6];
  return w[4]+' · '+w[2];
 }
 return Object.freeze({score,describe,additional});
})();
if(typeof module!=='undefined')module.exports=AOZEffectSearch;
