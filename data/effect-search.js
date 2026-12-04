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
 // Families describe what a skill does, not what an unverified animation looks like.
 const families={
  shield:/щит|купол|shield|escudo|bouclier|schild|scudo|khien|perisai|kalkan|tarcza|درع|護盾|护盾|シールド|보호막|โล่/u,
  missile:/ракет|missil|raket|misil|rudal|导弹|飛彈|ミサイル|미사일|صاروخ|صواريخ/u,
  bomb:/бомб|bomb|爆弾|炸弹|炸彈|폭탄|قنبلة|قنابل/u,
  control:/оглуш|контрол|помех|дезактив|глуш|эмп|\bemp\b|stun|jam(?:ming)?|misfire|aturd|interfer|etourdi|betaub|干扰|干擾|妨害|기절|تشويش/u,
  revive:/воскреш|возрож|реанимац|ожив|reviv|resurrect|ressuscit|wiederbeleb|复活|復活|復帰|부활|إحياء/u,
  heal:/лечен|исцелен|ранен|healing|recover hp|curacion|guerison|heilung|治疗|治療|回復|치유|علاج/u,
  burn:/горени|подж[её]г|сжиган|burn|ignition|quemad|brulure|燃烧|燃燒|燃焼|화상|احتراق/u,
  damage:/урон|damage|dano|danno|degats|schaden|伤害|傷害|ダメージ|피해|ضرر/u,
  dot:/периодическ.{0,12}урон|урон.{0,10}секунд|damage over time|periodic damage|持续伤害|持續傷害/u,
  buff:/бафф?\b|усилени|повышени|\bbuff\b|boost|fortifica|verstark|增益|강화|تعزيز/u,
  debuff:/дебафф?|ослаблени|снижение.{0,14}(враг|противник|атак)|debuff|weaken|affaibli|schwach|减益|減益|약화|إضعاف/u,
  defense:/защит|брон|снижение.{0,12}урон|defens|armou?r|damage reduction|protection|防御|防禦|방어|دفاع/u,
  antiShield:/разруш.{0,8}щит|проб.{0,8}щит|антищит|shield break|against shield|击破护盾|破盾/u,
  knockback:/отбрас|отталки|knock.?back|repele|击退|擊退|ノックバック|밀쳐|صد/u,
  laser:/лазер|луч|laser|\bray\b|激光|雷射|レーザー|레이저|ليزر/u,
  summon:/призыв|призыва|вызыва|клон|голем|summon|clone|golem|召唤|召喚|소환|استدعاء/u
 };
 const listQuery=/^(боевые эффекты|эффекты в бою|combat effects|battle effects|effets de combat|efectos de combate|efeitos de combate|effetti di combattimento|kampfeffekte|gevechtseffecten|efekty bojowe|efekti borbe|hieu ung chien [dđ]au|战斗效果|戰鬥效果|戦闘効果|전투 효과|اثار القتال|تاثيرات القتال|เอฟเฟกตการตอส|savas etkileri|kesan pertempuran|efek pertempuran)$/u;
 const canon=value=>String(value??'').toLowerCase().normalize('NFKD').replace(/ё/g,'е').replace(/\p{M}/gu,'').normalize('NFC');
 const keywords={
 ru:'боевые эффекты|щит|ракета|бомба|оглушение|воскрешение|лечение|горение|урон|периодический урон|усиление|ослабление|защита|разрушитель щитов|отбрасывание|лазер|призыв|золотая бомба',
 en:'combat effects|shield|missile|bomb|stun|revive|healing|burn|damage|damage over time|buff|debuff|defense|shield breaker|knockback|laser|summon|gold bomb',
 es:'efectos de combate|escudo|misil|bomba|aturdimiento|resurrección|curación|quemadura|daño|daño continuo|bonificación|debilitamiento|defensa|rompeescudos|retroceso|láser|invocación|bomba dorada',
 vi:'hiệu ứng chiến đấu|khiên|tên lửa|bom|choáng|hồi sinh|hồi máu|thiêu đốt|sát thương|sát thương theo thời gian|tăng cường|suy yếu|phòng thủ|phá khiên|đẩy lùi|tia laser|triệu hồi|bom vàng',
 ar:'تأثيرات القتال|درع|صاروخ|قنبلة|صعق|إحياء|علاج|احتراق|ضرر|ضرر مستمر|تعزيز|إضعاف|دفاع|كسر الدرع|دفع للخلف|ليزر|استدعاء|قنبلة ذهبية',
 zh:'戰鬥效果|護盾|飛彈|炸彈|暈眩|復活|治療|燃燒|傷害|持續傷害|增益|減益|防禦|破盾|擊退|雷射|召喚|金色炸彈',
 'zh-hans':'战斗效果|护盾|导弹|炸弹|眩晕|复活|治疗|燃烧|伤害|持续伤害|增益|减益|防御|破盾|击退|激光|召唤|金色炸弹',
 hr:'borbeni efekti|štit|raketa|bomba|omamljivanje|oživljavanje|liječenje|gorenje|šteta|periodična šteta|pojačanje|slabljenje|obrana|razbijanje štita|odgurivanje|laser|prizivanje|zlatna bomba',
 it:'effetti di combattimento|scudo|missile|bomba|stordimento|resurrezione|cura|bruciatura|danno|danno nel tempo|potenziamento|indebolimento|difesa|rompiscudo|respinta|laser|evocazione|bomba dorata',
 pt:'efeitos de combate|escudo|míssil|bomba|atordoamento|ressurreição|cura|queimadura|dano|dano contínuo|fortalecimento|enfraquecimento|defesa|quebra de escudo|repulsão|laser|invocação|bomba dourada',
 de:'Kampfeffekte|Schild|Rakete|Bombe|Betäubung|Wiederbelebung|Heilung|Verbrennung|Schaden|Schaden über Zeit|Verstärkung|Schwächung|Verteidigung|Schildbrecher|Rückstoß|Laser|Beschwörung|goldene Bombe',
 nl:'gevechtseffecten|schild|raket|bom|verdoving|wederopstanding|genezing|verbranding|schade|schade over tijd|versterking|verzwakking|verdediging|schildbreker|terugslag|laser|oproepen|gouden bom',
 fr:'effets de combat|bouclier|missile|bombe|étourdissement|résurrection|soin|brûlure|dégâts|dégâts sur la durée|amélioration|affaiblissement|défense|brise-bouclier|repoussement|laser|invocation|bombe dorée',
 ja:'戦闘効果|シールド|ミサイル|爆弾|スタン|復活|回復|燃焼|ダメージ|継続ダメージ|強化|弱体化|防御|シールド破壊|ノックバック|レーザー|召喚|金色の爆弾',
 ko:'전투 효과|보호막|미사일|폭탄|기절|부활|치유|화상|피해|지속 피해|강화|약화|방어|보호막 파괴|밀쳐내기|레이저|소환|황금 폭탄',
 th:'เอฟเฟกต์การต่อสู้|โล่|ขีปนาวุธ|ระเบิด|สตัน|คืนชีพ|รักษา|เผาไหม้|ความเสียหาย|ความเสียหายต่อเนื่อง|เสริมพลัง|ลดพลัง|ป้องกัน|ทำลายโล่|ผลักออก|เลเซอร์|อัญเชิญ|ระเบิดทอง',
 tr:'savaş etkileri|kalkan|füze|bomba|sersemletme|diriltme|iyileştirme|yanma|hasar|süreli hasar|güçlendirme|zayıflatma|savunma|kalkan kırıcı|geri itme|lazer|çağırma|altın bomba',
 pl:'efekty bojowe|tarcza|rakieta|bomba|ogłuszenie|wskrzeszenie|leczenie|podpalenie|obrażenia|obrażenia okresowe|wzmocnienie|osłabienie|obrona|przełamanie tarczy|odrzut|laser|przywołanie|złota bomba',
 ms:'kesan pertempuran|perisai|peluru berpandu|bom|pegun|hidup semula|penyembuhan|terbakar|kerosakan|kerosakan berterusan|penguatan|kelemahan|pertahanan|pemecah perisai|tolakan|laser|seruan|bom emas',
 id:'efek pertempuran|perisai|rudal|bom|pingsan|bangkit kembali|penyembuhan|terbakar|kerusakan|kerusakan berkelanjutan|penguatan|pelemahan|pertahanan|penghancur perisai|dorongan mundur|laser|pemanggilan|bom emas'
 };
 const terms=['catalog',...Object.keys(families),'gold'];
 const translated=Object.fromEntries(terms.map((t,i)=>[t,new Set(Object.values(keywords).map(row=>canon(row.split('|')[i]).replace(/[^\p{L}\p{N}]+/gu,' ').trim()))]));
 const isCatalog=q=>translated.catalog.has(q)||listQuery.test(q);
 const hasCategory=(tag,q)=>translated[tag]?.has(q)||families[tag]?.test(q);
 const purple={
 ru:'фиолетовый щит',en:'purple shield',es:'escudo morado',vi:'khiên tím',ar:'درع بنفسجي',zh:'紫色護盾','zh-hans':'紫色护盾',hr:'ljubičasti štit',it:'scudo viola',pt:'escudo roxo',de:'lila Schild',nl:'paars schild',fr:'bouclier violet',ja:'紫のシールド',ko:'보라색 보호막',th:'โล่สีม่วง',tr:'mor kalkan',pl:'fioletowa tarcza',ms:'perisai ungu',id:'perisai ungu'
 };
 const clonePhrases={
 ru:['копия императрицы','двойник императрицы','клон императрицы','копия королевы'],en:['empress clone','clone of the empress','empress duplicate'],es:['clon de la emperatriz','copia de la emperatriz'],vi:['bản sao nữ hoàng','phân thân nữ hoàng'],ar:['نسخة الإمبراطورة','استنساخ الإمبراطورة'],zh:['女皇分身'],'zh-hans':['女皇分身'],hr:['klon carice','kopija carice'],it:['clone dell imperatrice','copia dell imperatrice'],pt:['clone da imperatriz','cópia da imperatriz'],de:['klon der kaiserin','kaiserin klon'],nl:['kloon van de keizerin','kopie van de keizerin'],fr:['clone de l impératrice','copie de l impératrice'],ja:['女帝の分身'],ko:['여제의 분신','여제 분신'],th:['ร่างแยกจักรพรรดินี'],tr:['imparatoriçenin klonu','imparatoriçe klonu'],pl:['klon cesarzowej','kopia cesarzowej'],ms:['klon maharani','salinan maharani'],id:['klon maharani','salinan maharani']
 };
 const cleanWords=value=>canon(value).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const purplePhrases=Object.values(purple).map(cleanWords);
 const empressClones=Object.values(clonePhrases).flat().map(cleanWords);
 const empressCloneQuery=q=>empressClones.some(phrase=>q.includes(phrase))||/копи[яюи]|двойник|клон/.test(q)&&/императриц|королев/.test(q);

 const looksPurple=q=>visual.test(q)||purplePhrases.some(phrase=>q.includes(phrase));
 const hasShield=q=>shield.test(q)||translated.shield.has(q)||purplePhrases.some(phrase=>q.includes(phrase));
 const skillTags={};
 const tag=(keys,tags)=>{for(const k of keys.split(' '))skillTags[k]=tags.split(' ')};
 tag('84082690 84148229 84148235 84148237 100859976 100860000 101515271 101515272 101515274 101515277 101515280 101515281 84148234 84148236','defense');
 tag('84082691 84082693 84082694 84082695 84082698 84082702 84148227 84148233 100859980 101515266 101515282 101515283','buff');
 tag('84082692 84148228 84148230 101449741 100859975 101515268 101515269 101515270 101515278','buff damage');
 tag('84082696 84082697 84082699 84082701 84148226 84148231 100859979 100859989 101515267','buff defense');
 tag('84082700 84148232 101449734 101449739','buff damage laser');
 tag('101449730 101449738','damage laser');
 tag('101449731 100859986 100860014','missile damage');
 tag('101449732','summon');
 tag('101449735','buff control');
 tag('101449736 100860007','damage control');
 tag('101449737','control debuff');
 tag('101449740','laser control debuff');
 tag('101646338 101646339 100859982 100859983 100859990 100860004 100860010 100860016 100860019','damage');
 tag('101646340','summon buff damage');
 tag('101646341','damage bomb');
 tag('101646342','bomb control debuff');
 tag('101646343','revive heal');
 tag('100859984','damage bomb control');
 tag('100859978 100859987','heal');
 tag('100859985 100859977','debuff');
 tag('100859981 100860013 101515273 101515275','shield');
 tag('100860006','damage burn dot');
 tag('101515276','buff damage antiShield');
 const islandTags={
  50397440:'debuff',50397448:'debuff damage',50397451:'shield defense',50397452:'control dot damage',
  50397453:'debuff defense',50397454:'debuff damage',50397455:'buff',50397456:'buff defense',
  50397457:'antiShield buff damage',50397460:'defense',50397468:'shield defense',50397469:'debuff',
  50397245:'damage',50397246:'damage',50397247:'damage',50397336:'defense'
 };
 const bioTags={201326762:'damage buff',201326792:'shield defense damage',201326853:'buff damage',201326854:'buff defense',201326855:'buff damage',201326856:'debuff defense',201326857:'buff damage',201326858:'buff damage',201326859:'buff defense',201326860:'debuff damage'};
 const artifactNames={"ru":["Ракетная турель","Нанорой","Гигантское оружие"],"en":["Rocket Turret","Nano Swarm","Giant Weapons"],"es":["Torreta de cohetes","Nanoenjambre","Armas gigantes"],"vi":["Tháp pháo tên lửa","Bầy nano","Vũ khí khổng lồ"],"ar":["برج صواريخ","سرب نانوي","أسلحة عملاقة"],"zh":["火箭砲塔","奈米蜂群","巨型武器"],"hr":["Raketna kupola","Nanoroj","Divovsko oružje"],"it":["Torretta missilistica","Nanosciame","Armi giganti"],"pt":["Torreta de foguetes","Nanoenxame","Armas gigantes"],"tr":["Roket Tarret","Nano Sürme","Dev Silahlar"],"th":["ป้อมจรวด","ฝูงนาโน","อาวุธยักษ์"],"pl":["Rakietowy Wieża","Nano Roju","Gigantyczna broń"],"nl":["Rakettoren","Nanozwerm","Reuzenwapens"],"ms":["Menara Roket","Swarm Nano","Senjata Raksasa"],"ko":["로켓 포탑","나노 군집","거대 병기"],"ja":["ロケット砲塔","ナノスウォーム","巨大兵器"],"id":["Menara Roket","Nano Swarm","Senjata Raksasa"],"fr":["Tourelle lance-roquettes","Essaim nanotechnologique","Armes géantes"],"de":["Raketenturm","Nanoschwarm","Riesenwaffen"],"zh-hans":["火箭炮塔","纳米蜂群","巨型兵器"]};
 const titanTags=[["damage","defense buff","buff","damage laser","damage burn dot","buff","defense buff","defense buff","defense buff","buff","defense buff","buff","damage knockback control","defense buff","buff","defense buff","damage buff"],["damage","defense buff","defense buff","buff","defense buff","defense buff","damage shield","damage buff","shield buff","damage","buff","defense buff","damage summon","defense buff","debuff","defense buff","damage buff"]];
 const excluded=/щит (?:города|альянса|от разведки)|peace shield|city shield|alliance shield|escudo de ciudad/u;
 function bulkScore(q,entry){
  const tags=entry.tags;if(!tags?.length||excluded.test(q))return 0;
  if(isCatalog(q))return 105;
  if(empressCloneQuery(q))return String(entry.option?.titanTalent)==='1,12'?145:0;

  if(translated.gold.has(q)||/золот[а-я]* бомб|gold(?:en)? bomb|bomba dorada|bombe doree|金色炸弹|金色炸彈/u.test(q))return entry.skill===100859982?144:0;
  if(/авиаподдерж|авиационн[а-я]* поддерж|air support/u.test(q)&&entry.skill===100859982)return 135;
  if(/воскреш|возрож|reviv|resurrect|复活|復活/u.test(q)&&tags.includes('revive'))return 123;
  const anti=hasCategory('antiShield',q), anyShield=hasShield(q);
  if(anyShield&&!anti&&(looksPurple(q)||techContext.test(q)))return 0;
  if(/(?:ракеты|ракет[а-я]*|missiles?).*(?:самолет|plane|avion)|(?:самолет|plane|avion).*ракет/u.test(q)&&entry.k!=='plane')return 0;
  const matched=tags.filter(t=>hasCategory(t,q));
  if(anti)return tags.includes('antiShield')?117:0;
  if(anyShield&&!matched.includes('shield'))return 0;
  if(!matched.length)return 0;
  const scopedKey=officerQuery.test(q)?'officer':/самолет|warplane|aircraft|avi[oó]n/u.test(q)?'plane':/биолаб|biolab/u.test(q)?'biolab':/остров|island/u.test(q)?'island':/артефакт|artifact|artefact/u.test(q)?'artifacts':/титан|titan/u.test(q)?'titan':null;
  if(scopedKey&&entry.k!==scopedKey)return 0;
  const precise=matched.some(t=>!['damage','defense','buff','debuff','heal'].includes(t));
  return (precise?94:49)+Math.min(matched.length,3)*2+(scopedKey?9:0);
 }
 function decorate(entries, extraIsland=[]){
  for(const row of entries){
   const value=row.option?.id;
   if(row.k==='plane'&&[2,4].includes(row.option?.mode)){row.skill=value;row.tags=skillTags[value]||[]}
   if(row.k==='biolab'&&Array.isArray(value)){
    const [pet,tab,branch]=value,n=tab==='skill'?pet:branch;
    if(bioTags[n])row.tags=bioTags[n].split(' ');
   }
  }
  const titleByIsland=new Map(entries.filter(x=>x.k==='island'&&x.option?.adapter).map(x=>[x.option.id,x.title]));
  for(const [owner,skill,title,extra] of extraIsland){
   if(!islandTags[skill]||skill===50397468||!titleByIsland.has(owner)||!title)continue;
   entries.push({k:'island',title:title+' · '+titleByIsland.get(owner),extra,tags:islandTags[skill].split(' '),option:{adapter:true,id:owner}});
  }
  return entries;
 }
 function additional(lang, titles={}){
  const w=secondary[lang]||secondary.en;
  const a=gear.map(([id,skill])=>({k:'officer',skill,tags:skillTags[skill],effectId:skill===101515273?'force-field':'rampart',title:titles.equipment?.(skill)||w[skill===101515273?0:1],extra:'',option:{adapter:true,id:[id,skill],mode:8}}));
  const seeds=new Map(officers.map(([id,skill,effect])=>[skill,effect]));
  for(const [id,skill] of titles.roster||officers){
   const title=titles.officer?.(id,skill);
   if(title)a.push({k:'officer',effectId:seeds.get(skill),title,extra:titles.officerAliases?.(skill)||'',skill,tags:skillTags[skill]||[],option:{adapter:true,id:[id,skill],mode:3}});
  }
  for(const [id,skill] of titles.gear||[]){
   if(!skillTags[skill]||gear.some(([item,s])=>item===id&&s===skill))continue;
   const title=titles.equipment?.(skill);
   if(title)a.push({k:'officer',title,extra:'',skill,tags:skillTags[skill],option:{adapter:true,id:[id,skill],mode:8}});
  }
  const titanIndexes=titles.sources?[0,1].flatMap(who=>titanTags[who].map((_,i)=>[who,i])):[[1,6],[1,8]];
  for(const [who,i] of titanIndexes){
   const title=titles.titan?.(i,who);
   if(title)a.push({k:'titan',effectId:who===1?({6:'bloodfeast',8:'blood-activation'})[i]:undefined,title,extra:titles.titanAliases?.(i,who)||'',tags:titanTags[who][i].split(' '), option:{titanTalent:[who,i]}});
  }
  if(titles.sources){
   const artifactLabels=artifactNames[lang]||artifactNames.en;
   for(const [i,id,tags] of [[0,101711876,['missile','damage']],[1,101711877,['antiShield','buff','defense','damage']],[2,101711878,['buff','damage']]]){
    a.push({k:'artifacts',title:artifactLabels[i],extra:artifactNames.ru[i]+' '+artifactNames.en[i],tags,option:{adapter:true,id}});
   }
  }
  return a;
 }
 const shield=/щит|купол|shield|escudo|bouclier|schild|scudo|stit\b|khien|perisai|kalkan|tarcza|درع|حاجز|護盾|护盾|シールド|保護膜|보호막|방어막|โล่/u;
 const scoped=/energy|energi|energ|энерг|титан|titan|tytan|самолет|авиа|avion|plane|aircraft|flugzeug|戰機|战机|泰坦|巨人|королев|императриц|queen|empress|emperatriz|остров|island|островн|bar|mini|самол|عـ?مل|طائر/u;
 const visual=/фиолетов|сот[а-я]*|ячейк|purple|violet|hexagon|honeycomb|morado|agujeros|violet|lila|سداسي|بنفسجي|六角|紫色/u;
 const other=/щит\s+города|щит\s+альянса|от разведки|peace shield|city shield|alliance shield|psionic|псионич|кровавое пиршество|bloodfeast/u;
 const idFor=entry=>entry?.effectId||records.get(entry?.k+':'+entry?.option?.id);
 const techContext=/титан|titan|tytan|самолет|авиа|avion|plane|aircraft|flugzeug|戰機|战机|泰坦|королев|императриц|queen|empress|emperatriz|остров|island/u;
 const force=/силов[а-я]* поле|force field|campo de fuerza|campo de forca|kraftfeld|champ de force|защитное поле/u;
 const rampart=/бастион|вал оборон|оборонительн[а-я]* вал|rampart|bastion|baluarte|rempart/u;
 const psionic=/псионич|псион|psionic|сая|saya|биолаб|biolab/u;
 const blood=/кровав[а-я]* пир|bloodfeast|festin de sangre/u;
 const bloodActivation=/активаци[а-я]* кровн|blood activation/u;
 const officerQuery=/офицер|officer|oficial|ufficial|offizier/u;
 function score(query,entry){
  const q=cleanWords(query), id=idFor(entry), generic=bulkScore(q,entry);
  if(hasCategory('antiShield',q)||translated.gold.has(q))return generic;
  if(!id||isCatalog(q))return generic||((id&&isCatalog(q))?105:0);
  if(id==='plane-missile')return hasCategory('missile',q)?(officerQuery.test(q)?0:techContext.test(q)?118:100):generic;
  if(id==='plane-bomb')return hasCategory('bomb',q)&&techContext.test(q)?110:generic;
  if(id==='officer-missile')return hasCategory('missile',q)?(officerQuery.test(q)||/кэй|kay|мираж|tracking|самонавод/.test(q)?118:80):generic;
  if(id==='bloodfeast')return blood.test(q)?120:0;
  if(id==='blood-activation')return bloodActivation.test(q)?120:0;
  if(id==='psionic'&&psionic.test(q)&&shield.test(q))return 121;
  if(id==='force-field'&&force.test(q))return 122;
  if(id==='rampart'&&rampart.test(q))return 121;
  if(!hasShield(q)||other.test(q))return 0;
  if(id==='energy-shield')return scoped.test(q)||looksPurple(q)?115:75;
  if(id==='force-field')return looksPurple(q)||techContext.test(q)?112:officerQuery.test(q)?110:69;
  if(techContext.test(q)||looksPurple(q))return 0;
  if(id==='magnetic'&&/магнит|magnet|эон|aeon/.test(q))return 120;
  if(id==='emily'&&/эмили|emily/.test(q))return 120;
  return officerQuery.test(q)&&id!=='psionic'?89:60;
 }
 function describe(entry,lang,query){
  if(!score(query,entry))return '';
  const id=idFor(entry), words=localized[lang]||localized.en,w=secondary[lang]||secondary.en,q=cleanWords(query);
  if(!id)return '';
  const warning=looksPurple(q)?' · '+words[1]:'';
  if(id==='energy-shield')return words[0]+warning;
  if(id==='force-field')return words[0].split(' · ').at(-1)+' · '+w[3]+' 15'+warning;
  if(id==='rampart')return w[2]+' · '+w[3]+' 15';
  if(id==='psionic')return w[2];
  if(id==='bloodfeast'||id==='blood-activation')return w[5]+' · '+w[2];
  if(id.includes('missile')||id==='plane-bomb')return w[6];
  return w[4]+' · '+w[2];
 }
 return Object.freeze({score,describe,additional,decorate,queries:lang=>Object.freeze([...(keywords[lang]||keywords.en).split('|'),purple[lang]||purple.en,(clonePhrases[lang]||clonePhrases.en)[0]])});
})();
if(typeof module!=='undefined')module.exports=AOZEffectSearch;
