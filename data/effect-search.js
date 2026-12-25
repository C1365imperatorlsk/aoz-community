/* Semantic entry points for substantiated in-game effects; existing search remains intact. */
const AOZEffectSearch=(()=>{
 const localized={"ru":["Энергетический щит · титанам и самолётам на 10 с в начале боя","Внешний вид не подтверждён"],"en":["Energy Shield · titans and warplanes for 10 s at battle start","Appearance not verified"],"es":["Escudo de energía · titanes y aviones durante 10 s al iniciar la batalla","Aspecto no confirmado"],"vi":["Khiên năng lượng · Titan và máy bay trong 10 giây đầu trận","Chưa xác nhận hình dáng"],"ar":["درع الطاقة · للعمالقة والطائرات الحربية لمدة 10 ثوانٍ عند بداية المعركة","المظهر غير مؤكد"],"zh":["能量護盾 · 戰鬥開始時為泰坦與戰機提供 10 秒護盾","外觀尚未確認"],"zh-hans":["能量护盾 · 战斗开始时为泰坦与战机提供 10 秒护盾","外观尚未确认"],"hr":["Energetski štit · titani i ratni avioni 10 s na početku bitke","Izgled nije potvrđen"],"it":["Scudo energetico · titani e aerei per 10 s all’inizio dello scontro","Aspetto non confermato"],"pt":["Escudo de energia · titãs e aviões por 10 s no início da batalha","Aparência não confirmada"],"de":["Energieschild · für Titanen und Kampfflugzeuge, 10 s ab Kampfbeginn","Aussehen nicht bestätigt"],"nl":["Energieschild · titanen en gevechtsvliegtuigen, 10 s bij de start","Uiterlijk niet bevestigd"],"fr":["Bouclier d’énergie · titans et avions pendant 10 s au début du combat","Aspect non confirmé"],"ja":["エネルギーシールド · 戦闘開始時にタイタンと戦闘機を10秒間保護","外見は未確認"],"ko":["에너지 보호막 · 전투 시작 시 타이탄과 전투기를 10초간 보호","외형 미확인"],"th":["โล่พลังงาน · ป้องกันไททันและเครื่องบินรบ 10 วินาทีเมื่อเริ่มต่อสู้","ยังไม่ยืนยันรูปลักษณ์"],"tr":["Enerji kalkanı · savaş başında titanları ve uçakları 10 sn korur","Görünüm doğrulanmadı"],"pl":["Tarcza energetyczna · chroni tytany i samoloty przez 10 s na początku bitwy","Wygląd niepotwierdzony"],"ms":["Perisai tenaga · melindungi Titan dan pesawat selama 10 saat pada awal pertempuran","Rupa belum disahkan"],"id":["Perisai energi · melindungi titan dan pesawat selama 10 detik saat pertempuran dimulai","Tampilan belum dikonfirmasi"],"ka":["Energy Shield · მოკავშირე ტიტანებსა და თვითმფრინავებს ბრძოლის დასაწყისში 10 წამით იცავს","იერსახე დაუდასტურებელია"]};
 const secondary={"ru":["Защитное силовое поле","Оборонительный вал","Щит для отрядов","Снаряжение: уровень","Навык прорыва","Таланты Императрицы","Ракеты в бою"],"en":["Protection Force Field","Defensive Rampart","Shield for troops","Equipment level","Breakthrough skill","Empress talents","Missiles in battle"],"es":["Campo de fuerza protector","Baluarte defensivo","Escudo para tropas","Nivel de equipo","Habilidad de avance","Talentos de la Emperatriz","Misiles en combate"],"vi":["Trường lực bảo vệ","Thành lũy phòng thủ","Khiên cho binh lính","Cấp trang bị","Kỹ năng đột phá","Tài năng Nữ hoàng","Tên lửa trong trận"],"ar":["حقل قوة واقٍ","متراس دفاعي","درع للقوات","مستوى المعدات","مهارة الاختراق","مواهب الإمبراطورة","صواريخ في المعركة"],"zh":["防護力場","防禦壁壘","部隊護盾","裝備等級","突破技能","女皇天賦","戰鬥飛彈"],"zh-hans":["防护力场","防御壁垒","部队护盾","装备等级","突破技能","女皇天赋","战斗导弹"],"hr":["Zaštitno polje","Obrambeni bedem","Štit za postrojbe","Razina opreme","Vještina proboja","Talenti Carice","Rakete u bitci"],"it":["Campo di forza protettivo","Bastione difensivo","Scudo per le truppe","Livello equipaggiamento","Abilità di svolta","Talenti dell’Imperatrice","Missili in battaglia"],"pt":["Campo de força protetor","Baluarte defensivo","Escudo para tropas","Nível do equipamento","Habilidade de avanço","Talentos da Imperatriz","Mísseis em batalha"],"de":["Schützendes Kraftfeld","Verteidigungswall","Schild für Truppen","Ausrüstungsstufe","Durchbruchsfähigkeit","Talente der Kaiserin","Raketen im Kampf"],"nl":["Beschermend krachtveld","Verdedigingswal","Schild voor troepen","Uitrustingsniveau","Doorbraakvaardigheid","Talenten van de Keizerin","Raketten in de strijd"],"fr":["Champ de force protecteur","Rempart défensif","Bouclier pour les troupes","Niveau d’équipement","Compétence de percée","Talents de l’Impératrice","Missiles en combat"],"ja":["防護フィールド","防御の砦","部隊用シールド","装備レベル","突破スキル","女帝の才能","戦闘中のミサイル"],"ko":["보호 역장","방어 보루","부대용 보호막","장비 레벨","돌파 스킬","여제의 특성","전투 미사일"],"th":["สนามพลังป้องกัน","ป้อมป้องกัน","โล่สำหรับกองทัพ","ระดับอุปกรณ์","ทักษะทะลวง","พรสวรรค์จักรพรรดินี","ขีปนาวุธในการต่อสู้"],"tr":["Koruyucu kuvvet alanı","Savunma siperi","Birlik kalkanı","Ekipman seviyesi","Atılım yeteneği","İmparatoriçe yetenekleri","Savaş füzeleri"],"pl":["Ochronne pole siłowe","Wał obronny","Tarcza dla oddziałów","Poziom wyposażenia","Umiejętność przełomu","Talenty Cesarzowej","Pociski w walce"],"ms":["Medan daya pelindung","Benteng pertahanan","Perisai untuk tentera","Tahap peralatan","Kemahiran terobosan","Bakat Maharani","Peluru berpandu dalam pertempuran"],"id":["Medan gaya pelindung","Benteng pertahanan","Perisai untuk pasukan","Level perlengkapan","Keahlian terobosan","Bakat Maharani","Rudal dalam pertempuran"],"ka":["Protection Force Field","Defensive Rampart","ჯარის ფარი","აღჭურვილობის დონე","გარღვევის უნარი","Empress-ის ტალანტები","რაკეტები ბრძოლაში"]};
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
 ,"ka":"საბრძოლო ეფექტები|ფარი|რაკეტა|ბომბი|გაშეშება|გაცოცხლება|მკურნალობა|წვა|ზიანი|პერიოდული ზიანი|გაძლიერება|დასუსტება|დაცვა|ფარის გარღვევა|უკუგდება|ლაზერი|გამოძახება|ოქროს ბომბი"};
 const terms=['catalog',...Object.keys(families),'gold'];
 const translated=Object.fromEntries(terms.map((t,i)=>[t,new Set(Object.values(keywords).map(row=>canon(row.split('|')[i]).replace(/[^\p{L}\p{N}]+/gu,' ').trim()))]));
 const isCatalog=q=>translated.catalog.has(q)||listQuery.test(q);
 let lastCategoryQuery='',categoryMatches=new Set();
 const embeddedTerm=(q,t)=>t.length>=2&&(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(t)?q.includes(t):(' '+q+' ').includes(' '+t+' '));
 const hasCategory=(tag,q)=>{
  if(q!==lastCategoryQuery){lastCategoryQuery=q;categoryMatches=new Set(Object.keys(families).filter(k=>families[k].test(q)||[...translated[k]].some(t=>embeddedTerm(q,t))));}
  return categoryMatches.has(tag);
 };

 const purple={
 ru:'фиолетовый щит',en:'purple shield',es:'escudo morado',vi:'khiên tím',ar:'درع بنفسجي',zh:'紫色護盾','zh-hans':'紫色护盾',hr:'ljubičasti štit',it:'scudo viola',pt:'escudo roxo',de:'lila Schild',nl:'paars schild',fr:'bouclier violet',ja:'紫のシールド',ko:'보라색 보호막',th:'โล่สีม่วง',tr:'mor kalkan',pl:'fioletowa tarcza',ms:'perisai ungu',id:'perisai ungu'
 ,"ka":"იისფერი ფარი"};
 const clonePhrases={
 ru:['копия императрицы','двойник императрицы','клон императрицы','копия королевы'],en:['empress clone','clone of the empress','empress duplicate'],es:['clon de la emperatriz','copia de la emperatriz'],vi:['bản sao nữ hoàng','phân thân nữ hoàng'],ar:['نسخة الإمبراطورة','استنساخ الإمبراطورة'],zh:['女皇分身'],'zh-hans':['女皇分身'],hr:['klon carice','kopija carice'],it:['clone dell imperatrice','copia dell imperatrice'],pt:['clone da imperatriz','cópia da imperatriz'],de:['klon der kaiserin','kaiserin klon'],nl:['kloon van de keizerin','kopie van de keizerin'],fr:['clone de l impératrice','copie de l impératrice'],ja:['女帝の分身'],ko:['여제의 분신','여제 분신'],th:['ร่างแยกจักรพรรดินี'],tr:['imparatoriçenin klonu','imparatoriçe klonu'],pl:['klon cesarzowej','kopia cesarzowej'],ms:['klon maharani','salinan maharani'],id:['klon maharani','salinan maharani'],
 ka:['Empress-ის კლონი','დედოფლის კლონი']
 };
 const cleanWords=value=>canon(value).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const purplePhrases=Object.values(purple).map(cleanWords);
 const empressClones=Object.values(clonePhrases).flat().map(cleanWords);
 const empressCloneQuery=q=>empressClones.some(phrase=>q.includes(phrase))||/копи[яюи]|двойник|клон/.test(q)&&/императриц|королев/.test(q);

 const looksPurple=q=>visual.test(q)||purplePhrases.some(phrase=>q.includes(phrase));
 const hasShield=q=>shield.test(q)||translated.shield.has(q)||purplePhrases.some(phrase=>q.includes(phrase));
 const playerTerms={
 ru:['механические тараканы','летающая женщина','перечеркнутый пистолет','Возможные источники. Механика подтверждена, внешний вид нет.','Лучшая королева холода','Осечка: обычные атаки не работают, навыки работают.'],
 en:['mechanical cockroaches','flying woman','crossed out pistol','Possible sources. The effects are verified, but their appearance is not.','Ultimate-Winter Queen','Misfire: normal attacks are disabled; skills still work.'],
 es:['cucarachas mecánicas','mujer voladora','pistola tachada','Posibles fuentes. El efecto está confirmado, pero no su aspecto.','Reina del Invierno Suprema','Fallo de disparo: bloquea ataques normales, no habilidades.'],
 vi:['gián máy','người phụ nữ bay','súng lục bị gạch','Nguồn có thể gây hiệu ứng. Cơ chế đã xác nhận, hình ảnh thì chưa.','Nữ hoàng Mùa đông tối thượng','Trục trặc: không thể tấn công thường nhưng vẫn dùng được kỹ năng.'],
 ar:['صراصير آلية','امرأة طائرة','مسدس مشطوب','مصادر محتملة. التأثير مؤكد، لكن مظهره غير مؤكد.','ملكة الشتاء العظمى','تعطل الإطلاق: تتوقف الهجمات العادية وتظل المهارات متاحة.'],
 zh:['機械蟑螂','飛行女子','劃掉的手槍','可能來源。效果已確認，但外觀尚未確認。','終極冰雪女王','啞火：無法普攻，但仍可施放技能。'],
 'zh-hans':['机械蟑螂','飞行女子','划掉的手枪','可能来源。效果已确认，但外观尚未确认。','终极冰雪女王','哑火：无法普攻，但仍可释放技能。'],
 hr:['mehanički žohari','leteća žena','prekriženi pištolj','Mogući izvori. Učinak je potvrđen, ali izgled nije.','Vrhovna Zimska kraljica','Zatajenje: zaustavlja obične napade, a vještine i dalje rade.'],
 it:['scarafaggi meccanici','donna volante','pistola barrata','Possibili fonti. L’effetto è confermato, l’aspetto no.','Regina dell’Inverno Suprema','Inceppamento: blocca gli attacchi normali, non le abilità.'],
 pt:['baratas mecânicas','mulher voadora','pistola riscada','Fontes possíveis. O efeito foi confirmado, mas a aparência não.','Rainha do Inverno Suprema','Falha de disparo: impede ataques normais, mas não habilidades.'],
 de:['mechanische Kakerlaken','fliegende Frau','durchgestrichene Pistole','Mögliche Quellen. Die Wirkung ist bestätigt, das Aussehen nicht.','Ultimative Winterkönigin','Ladehemmung: Normale Angriffe fallen aus, Fähigkeiten bleiben verfügbar.'],
 nl:['mechanische kakkerlakken','vliegende vrouw','doorgestreept pistool','Mogelijke bronnen. De werking is bevestigd, het uiterlijk niet.','Ultieme Winterkoningin','Hapering: gewone aanvallen werken niet, vaardigheden wel.'],
 fr:['cafards mécaniques','femme volante','pistolet barré','Sources possibles. L’effet est confirmé, mais pas son apparence.','Reine de l’hiver ultime','Raté de tir : les attaques normales sont bloquées, pas les compétences.'],
 ja:['機械ゴキブリ','空飛ぶ女性','斜線の入ったピストル','考えられる発生源です。効果は確認済みですが、見た目は未確認です。','究極の冬の女王','不発：通常攻撃はできませんが、スキルは使えます。'],
 ko:['기계 바퀴벌레','날아다니는 여자','빗금 친 권총','가능한 출처입니다. 효과는 확인됐지만 외형은 확인되지 않았습니다.','궁극의 겨울 여왕','불발: 일반 공격은 막히지만 스킬은 사용할 수 있습니다.'],
 th:['แมลงสาบจักรกล','ผู้หญิงบินได้','ปืนพกถูกขีดฆ่า','แหล่งที่เป็นไปได้ ยืนยันผลแล้ว แต่ยังไม่ยืนยันรูปลักษณ์','ราชินีเหมันต์ขั้นสูงสุด','ปืนขัดข้อง: โจมตีปกติไม่ได้ แต่ยังใช้สกิลได้'],
 tr:['mekanik hamamböcekleri','uçan kadın','üstü çizili tabanca','Olası kaynaklar. Etki doğrulandı, görünümü doğrulanmadı.','Nihai Kış Kraliçesi','Ateşleme arızası: Normal saldırıları engeller, becerileri engellemez.'],
 pl:['mechaniczne karaluchy','latająca kobieta','przekreślony pistolet','Możliwe źródła. Efekt potwierdzono, ale nie jego wygląd.','Najwyższa Królowa Zimy','Niewypał: blokuje zwykłe ataki, ale nie umiejętności.'],
 ms:['lipas mekanikal','wanita terbang','pistol dipangkah','Sumber yang mungkin. Kesan disahkan, tetapi rupanya belum.','Ratu Musim Sejuk Terunggul','Salah tembak: serangan biasa disekat, tetapi kemahiran masih boleh digunakan.'],
 id:['kecoak mekanis','wanita terbang','pistol dicoret','Kemungkinan sumber. Efeknya terkonfirmasi, tetapi tampilannya belum.','Ratu Musim Dingin Tertinggi','Gagal tembak: serangan biasa terblokir, tetapi kemampuan masih bisa digunakan.']
 ,"ka":["მექანიკური ტარაკნები","მფრინავი ქალი","გადახაზული პისტოლეტი","შესაძლო წყაროები. ეფექტები დადასტურებულია, მათი ვიზუალური იერსახე კი გადასამოწმებელია.","Ultimate-Winter Queen","Misfire: ჩვეულებრივი შეტევები იბლოკება, უნარები კი მოქმედებს."]};
 const winterPicker={"ru":"Лучшая королева холода","zh-hans":"终极·寒冬女王","tr":"Ultimate-Winter Kraliçesi","th":"สุดยอดราชินีเหมันต์","pl":"Ostateczna-Zimowa Królowa","nl":"Ultieme winterse koningin","ms":"Ratu Musim Sejuk","ko":"궁극의 겨울 여왕","ja":"究極・冬の女王","id":"Ratu Musim Dingin Utama","fr":"Reine d'hiver ultime","de":"Ultimative Winterkönigin"};
 const winterDetails={
 ru:'С 1-го уровня: −5% защиты вражеских войск в первые 20 с.',
 en:'From level 1: enemy troop defense −5% in the first 20 s.',
 es:'Desde el nivel 1: −5% de defensa enemiga durante los primeros 20 s.',
 vi:'Từ cấp 1: giảm 5% phòng thủ địch trong 20 giây đầu.',
 ar:'من المستوى 1: ينخفض دفاع قوات العدو 5% خلال أول 20 ثانية.',
 zh:'等級 1 起：開戰後前 20 秒，敵軍防禦降低 5%。',
 'zh-hans':'等级 1 起：开战后前 20 秒，敌军防御降低 5%。',
 hr:'Od 1. razine: obrana neprijateljskih postrojbi −5% prvih 20 s.',
 it:'Dal livello 1: −5% alla difesa nemica per i primi 20 s.',
 pt:'A partir do nível 1: −5% de defesa inimiga nos primeiros 20 s.',
 de:'Ab Stufe 1: −5 % gegnerische Truppenverteidigung in den ersten 20 s.',
 nl:'Vanaf niveau 1: −5% verdediging voor vijandelijke troepen in de eerste 20 s.',
 fr:'Dès le niveau 1 : −5 % de défense des troupes ennemies pendant les 20 premières secondes.',
 ja:'レベル1から：開戦後20秒間、敵部隊の防御力−5%。',
 ko:'레벨 1부터: 전투 시작 후 20초 동안 적군 방어력 −5%.',
 th:'ตั้งแต่เลเวล 1: พลังป้องกันของทหารศัตรู −5% ใน 20 วินาทีแรก',
 tr:'1. seviyeden itibaren: İlk 20 sn düşman birliklerinin savunması −%5.',
 pl:'Od poziomu 1: −5% obrony wojsk wroga przez pierwsze 20 s.',
 ms:'Dari tahap 1: pertahanan tentera musuh −5% dalam 20 saat pertama.',
 id:'Mulai level 1: pertahanan pasukan musuh −5% selama 20 detik pertama.'
 ,"ka":"პირველი დონიდან: მტრის ჯარის დაცვა პირველ 20 წამში 5%-ით მცირდება."};
 const playerHints=Object.values(playerTerms).map(row=>row.slice(0,3).map(cleanWords));
 function visualIntent(q){
  const i=[0,1,2].find(i=>playerHints.some(row=>q.includes(row[i])));
  if(i!==undefined)return ['golem','winter','misfire'][i];
  if(/таракан|mechanical bugs?|cucarach|cafard|scarafagg|kakerlak|karaluch/u.test(q))return 'golem';
  if(/морозн.{0,8}королев|зимн.{0,8}королев|ледян.{0,8}королев|королев.{0,9}холода|winter queen|frost queen|snow queen|reina del (?:invierno|hielo)|冰雪女王/u.test(q)&&!hasShield(q))return 'winter';
  if(/(?:зачеркнут|перечеркнут|перечеркнута|зачеркнута).{0,18}(?:пистолет|ружье|оружие)|(?:пистолет|ружье).{0,18}(?:перечеркнут|зачеркнут)|crossed.{0,10}(?:gun|pistol)|pistola tachada/u.test(q))return 'misfire';
  if(hasShield(q)&&looksPurple(q)&&!other.test(q))return 'purple';
  return '';
 }
 const definiteMisfire=q=>/осечк|misfire|fallo de disparo|ladehemmung|啞火|哑火|不発|불발|niewypal/u.test(q)&&!/сопротив|resist|устойчив|immun/u.test(q);
 function appearanceNotice(query,lang,entries){
  const intent=visualIntent(cleanWords(query));
  if(!intent||!entries.some(e=>{
   const id=idFor(e);
   return intent==='purple'?['energy-shield','force-field'].includes(id):intent==='golem'?[101449732,101646340].includes(e.skill):
    intent==='misfire'?[100859984,100860007].includes(e.skill):id==='winter-queen';
  }))return '';
  return (playerTerms[lang]||playerTerms.en)[3];
 }
 const skillTags={};
 const tag=(keys,tags)=>{for(const k of keys.split(' '))skillTags[k]=tags.split(' ')};
 tag('84082690 84148229 84148235 84148237 100859976 100860000 101515271 101515272 101515274 101515277 101515280 101515281 84148234 84148236','defense');
 tag('84082691 84082693 84082694 84082695 84082698 84082702 84148227 84148233 100859980 101515266 101515282 101515283','buff');
 tag('84082692 84148228 84148230 101449741 100859975 101515268 101515269 101515270 101515278','buff damage');
 tag('84082696 84082697 84082699 84082701 84148226 84148231 100859979 100859989 101515267','buff defense');
 tag('84082700 84148232 101449734 101449739','buff damage laser');
 tag('101449730 101449738','damage laser');
 tag('101449731 100859986 100860014 100860020','missile damage');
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
 tag('101515279','defense');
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
  if(isCatalog(q))return entry.passive?75:105;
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
  return (precise?94:49)+Math.min(matched.length,3)*2+(scopedKey?9:0)-(entry.passive?12:0);
 }
 function decorate(entries, extraIsland=[]){
  for(const row of entries){
   const value=row.option?.id;
   if(row.k==='plane'&&[2,3,4,5].includes(row.option?.mode)){
    row.skill=value;
    row.tags=skillTags[value]||(row.option.mode===3?['buff','defense']:{68616195:['buff','missile','laser'],68616196:['buff','control'],68616197:['buff','laser']}[value]||[]);
   }
   if(row.k==='officer'&&row.option?.mode===5){
    row.skill=value;
    row.tags={68550658:['buff','damage'],68550659:['buff','shield'],68550660:['buff','damage'],68550661:['defense'],68550662:['buff','damage'],68550663:['damage'],68550664:['buff','defense'],68550665:['heal']}[value]||[];
   }

   if(row.k==='biolab'&&Array.isArray(value)){
    const [pet,tab,branch]=value,n=tab==='skill'?pet:branch;
    if(bioTags[n])row.tags=bioTags[n].split(' ');
   }
  }
  const islandRows=entries.filter(x=>x.k==='island'&&x.option?.adapter);
  const titleByIsland=new Map(islandRows.map(x=>[x.option.id,x.title]));
  const byOwner=new Map(islandRows.map(x=>[x.option.id,x]));
  const bulk=new Map();
  for(const [owner,skill,title,extra] of extraIsland){
   if(!title||islandTags[skill]||!byOwner.has(owner))continue;
   const corpus=cleanWords(extra+' '+title);
   if(/resource|gather|research|limit|march size|attack speed up construction|recruit|добыч|строит|найм|наем|вместим/u.test(corpus))continue;
   const tags=[];
   if(/damage|attack|атака|урон/u.test(corpus))tags.push('damage');
   if(/defense|defence|health|\bhp\b|защит|здоров/u.test(corpus))tags.push('defense');
   if(!tags.length)continue;
   const v=bulk.get(owner)||{tags:new Set(['buff']),names:new Set()};
   for(const t of tags)v.tags.add(t);v.names.add(title);if(extra)v.names.add(extra);bulk.set(owner,v);
  }
  for(const [id,v] of bulk){const row=byOwner.get(id);row.tags=[...v.tags];row.passive=true;row.extra+=' '+[...v.names].join(' ');}

  for(const [owner,skill,title,extra] of extraIsland){
   if(!islandTags[skill]||skill===50397468||!titleByIsland.has(owner)||!title)continue;
   entries.push({k:'island',title:title+' · '+titleByIsland.get(owner),extra,tags:islandTags[skill].split(' '),effectKey:'island:'+skill,option:{adapter:true,id:owner}});
  }
  return entries;
 }
 const referenceCopy={
  ru:['Боевые способности','Навык войск','Городское оружие','Оборона стены'],en:['Combat abilities','Troop ability','City weapon','Wall defense'],es:['Habilidades de combate','Habilidad de tropa','Arma urbana','Defensa de muralla'],vi:['Kỹ năng chiến đấu','Kỹ năng lính','Vũ khí thành phố','Phòng thủ tường thành'],ar:['قدرات القتال','قدرة القوات','سلاح المدينة','دفاع السور'],zh:['戰鬥能力','部隊能力','城市武器','城牆防禦'],'zh-hans':['战斗能力','部队能力','城市武器','城墙防御'],hr:['Borbene sposobnosti','Sposobnost postrojbe','Gradsko oružje','Obrana zidina'],it:['Abilità di combattimento','Abilità delle truppe','Arma cittadina','Difesa delle mura'],pt:['Habilidades de combate','Habilidade da tropa','Arma da cidade','Defesa da muralha'],de:['Kampffähigkeiten','Truppenfähigkeit','Stadtwaffe','Mauerverteidigung'],nl:['Gevechtsvaardigheden','Troepenvaardigheid','Stadswapen','Muurverdediging'],fr:['Aptitudes de combat','Aptitude des troupes','Arme urbaine','Défense des remparts'],ja:['戦闘能力','部隊能力','都市兵器','城壁防衛'],ko:['전투 능력','부대 능력','도시 무기','성벽 방어'],th:['ความสามารถต่อสู้','ทักษะกองทัพ','อาวุธเมือง','ป้องกันกำแพง'],tr:['Savaş yetenekleri','Birlik yeteneği','Şehir silahı','Duvar savunması'],pl:['Umiejętności bojowe','Umiejętność wojsk','Broń miejska','Obrona murów'],ms:['Keupayaan tempur','Keupayaan tentera','Senjata bandar','Pertahanan tembok'],id:['Kemampuan tempur','Kemampuan pasukan','Senjata kota','Pertahanan tembok'],
  ka: ["საბრძოლო უნარები","ჯარის უნარი","ქალაქის იარაღი","კედლის დაცვა"]
 };
 const referenceGroup=l=>(referenceCopy[l]||referenceCopy.en)[0];
 const modeTerms={
 ru:'Треугольная война|Дуэль доминирования|Подземная фабрика|Испытания|Святилище альянса|Кровавое поле|Битва в пустошах|Полярное вторжение|Отчаянная охота|Навык командира',
 en:'Triangle War|Duel of Dominance|Underground Factory|Trials|Alliance Sanctuary|Ironblood Battlefield|Wasteland Showdown|Polar Invasion|Desperate Hunt|Commander skill',
 es:'Guerra triangular|Duelo de Dominio|Fábrica subterránea|Pruebas|Santuario de la alianza|Campo de sangre|Duelo del páramo|Invasión polar|Caza desesperada|Habilidad del comandante',
 vi:'Chiến tranh Tam giác|Đấu trường Thống trị|Nhà máy ngầm|Thử thách|Thánh điện liên minh|Chiến trường đẫm máu|Đối đầu hoang mạc|Xâm lược vùng cực|Cuộc săn tuyệt vọng|Kỹ năng chỉ huy',
 ar:'حرب المثلث|مبارزة الهيمنة|المصنع تحت الأرض|التجارب|ملاذ التحالف|ساحة الدم والحديد|مواجهة الأراضي القاحلة|الغزو القطبي|الصيد اليائس|مهارة القائد',
 zh:'三角戰爭|支配對決|地下工廠|試煉|聯盟聖所|鐵血戰場|荒地對決|極地入侵|絕境狩獵|指揮官技能',
 'zh-hans':'三角战争|支配对决|地下工厂|试炼|联盟圣所|铁血战场|荒地对决|极地入侵|绝境狩猎|指挥官技能',
 hr:'Trokutasti rat|Dvoboj dominacije|Podzemna tvornica|Kušnje|Svetište saveza|Krvavo bojište|Obračun u pustari|Polarna invazija|Očajnički lov|Zapovjednikova vještina',
 it:'Guerra triangolare|Duello del dominio|Fabbrica sotterranea|Prove|Santuario dell’alleanza|Campo di battaglia sanguinario|Scontro nella landa|Invasione polare|Caccia disperata|Abilità del comandante',
 pt:'Guerra triangular|Duelo de Dominação|Fábrica subterrânea|Provas|Santuário da aliança|Campo de sangue|Confronto no ermo|Invasão polar|Caçada desesperada|Habilidade do comandante',
 de:'Dreieckskrieg|Duell der Dominanz|Unterirdische Fabrik|Prüfungen|Allianzheiligtum|Eisenblut-Schlachtfeld|Ödland-Duell|Polarinvasion|Verzweifelte Jagd|Kommandantenfähigkeit',
 nl:'Driehoeksoorlog|Dominantieduel|Ondergrondse fabriek|Beproevingen|Alliantieheiligdom|IJzerbloeds slagveld|Confrontatie in de woestenij|Polaire invasie|Wanhopige jacht|Commandantsvaardigheid',
 fr:'Guerre triangulaire|Duel de domination|Usine souterraine|Épreuves|Sanctuaire de l’alliance|Champ de bataille sanglant|Affrontement des terres désolées|Invasion polaire|Chasse désespérée|Compétence du commandant',
 ja:'三角戦争|支配の決闘|地下工場|試練|同盟聖域|鉄血戦場|荒野決戦|極地侵攻|絶望の狩り|司令官スキル',
 ko:'삼각 전쟁|지배 결투|지하 공장|시련|동맹 성소|철혈 전장|황무지 결전|극지 침공|필사의 사냥|지휘관 스킬',
 th:'สงครามสามเหลี่ยม|ศึกชิงอำนาจ|โรงงานใต้ดิน|บททดสอบ|วิหารพันธมิตร|สนามรบเหล็กและเลือด|ศึกแดนร้าง|บุกขั้วโลก|ล่าสิ้นหวัง|สกิลผู้บัญชาการ',
 tr:'Üçgen Savaşı|Hâkimiyet Düellosu|Yeraltı Fabrikası|Sınavlar|İttifak Mabedi|Demir Kan Savaş Alanı|Çorak Toprak Hesaplaşması|Kutup İstilası|Umutsuz Av|Komutan becerisi',
 pl:'Wojna Trójkąta|Pojedynek Dominacji|Podziemna fabryka|Próby|Sanktuarium sojuszu|Krwawe pole bitwy|Starcie na pustkowiu|Inwazja polarna|Rozpaczliwe łowy|Umiejętność dowódcy',
 ms:'Perang Segi Tiga|Duel Dominasi|Kilang bawah tanah|Ujian|Santuari pakatan|Medan perang besi dan darah|Pertarungan tanah tandus|Pencerobohan kutub|Pemburuan terdesak|Kemahiran komander',
 id:'Perang Segitiga|Duel Dominasi|Pabrik bawah tanah|Ujian|Suaka aliansi|Medan perang besi dan darah|Pertarungan tanah tandus|Invasi kutub|Perburuan putus asa|Kemampuan komandan'
 ,"ka":"Triangle War|Duel of Dominance|Underground Factory|გამოცდები|Alliance Sanctuary|Ironblood Battlefield|Wasteland Showdown|Polar Invasion|Desperate Hunt|მეთაურის უნარი"};
 const dawnTerms={ru:'Руины рассвета',en:'Dawn Ruins',es:'Ruinas del alba',vi:'Tàn tích bình minh',ar:'أطلال الفجر',zh:'黎明遺跡','zh-hans':'黎明遗迹',hr:'Ruševine zore',it:'Rovine dell’alba',pt:'Ruínas do alvorecer',de:'Morgenruinen',nl:'Dageraadruïnes',fr:'Ruines de l’aube',ja:'暁の遺跡',ko:'새벽 유적',th:'ซากปรักหักพังแห่งรุ่งอรุณ',tr:'Şafak Harabeleri',pl:'Ruiny świtu',ms:'Runtuhan fajar',id:'Reruntuhan fajar'};
 dawnTerms.ka=dawnTerms.en;
 for(const [lang,label] of Object.entries(dawnTerms))modeTerms[lang]+='|'+label;
 const modes=['triangle','dominance','factory','trials','alliance','ironblood','wasteland','polar','hunt','commander','dawn'];
 const byMode=Object.fromEntries(modes.map((k,i)=>[k,new Set(Object.values(modeTerms).map(s=>cleanWords(s.split('|')[i])))]));
 const modeAliases={triangle:/\bdelta\b|битв.{0,5}дельта|треуголь/u,dominance:/дуэл.{0,10}доминирован|\bdod\b/u,factory:/подземн.{0,12}фабрик/u};
 let lastModeQuery='',cachedMode=null;
 function requestedMode(q){
  if(q===lastModeQuery)return cachedMode;
  lastModeQuery=q;cachedMode=modes.find(k=>modeAliases[k]?.test(q)||[...byMode[k]].some(label=>embeddedTerm(q,label)))||null;
  return cachedMode;
 }
 function modeRows(lang){
  const data=typeof AOZCombatModeRows!=='undefined'?AOZCombatModeRows:(typeof require==='function'?require('./effect-source-modes.js'):[]);
  const copy=(modeTerms[lang]||modeTerms.en).split('|'), ruMode=modeTerms.ru.split('|'), enMode=modeTerms.en.split('|');
  const vocab=(keywords[lang]||keywords.en).split('|');
  return data.map(([mode,id,en,ru,tags,traits,dr,de])=>{
   const j=modes.indexOf(mode),title=(lang==='ru'&&ru)||en,source=copy[j];
   const detail=(lang==='ru'?dr:lang==='en'?de:'')||tags.map(k=>vocab[terms.indexOf(k)]).filter(Boolean).join(' · ');
   return {k:'combatRef',effectKey:id,modeScope:mode,title,source,extra:[en,ru,source,ruMode[j],enMode[j]].join(' '),traits,tags,option:{reference:{title,source,detail,owners:[]}}};
  });
 }
 function referenceNames(lang){
  const copy=referenceCopy[lang]||referenceCopy.en;
  const aliases=(keywords[lang]||keywords.en).split('|');
  return referenceRows.map(([id,family,en,ru,tags,traits,summary,owners])=>{
   const title=lang==='ru'?ru:en, source=copy[family+1];
   const detail=lang==='ru'?summary[1]:lang==='en'?summary[0]:tags.map(k=>aliases[terms.indexOf(k)]).filter(Boolean).join(' · ');
   return {k:'combatRef',skill:id,title,extra:[en,ru,source,...owners].join(' '),traits,tags,source,option:{reference:{title,source,detail,owners}}};
  });
 }
 function bonusRows(lang){
  const data=typeof AOZCombatStatOwners!=='undefined'?AOZCombatStatOwners:(typeof require==='function'?require('./effect-source-stats.js'):[]);
  return data.filter(([k,id])=>k!=='artifacts'||![101711876,101711877,101711878].includes(id)).map(([k,id,type,ru,en,names,tags,bonus])=>{
   const target=lang==='ru'?ru:names[lang]||en;
   return {k,skill:id,passive:true,title:target,extra:[en,ru,...bonus.flat()].join(' '),tags,option:{adapter:true,id,mode:{type,target,en}}};
  });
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
    a.push({k:'artifacts',title:artifactLabels[i],extra:artifactNames.ru[i]+' '+artifactNames.en[i],tags,skill:id,option:{adapter:true,id}});
   }
  }
  if(titles.awakening)for(const [who,tagSets] of [[0,['damage dot','buff','debuff']],[1,['defense','defense','buff damage']]]){
   for(const [i,tags] of tagSets.entries()){
    const title=titles.awakening(i,who);
    if(title)a.push({k:'titan',skill:101384194+who*3+i,title,extra:titles.awakeningAliases?.(i,who)||'',tags:tags.split(' '),option:{titanAwakening:[who,i]}});
   }
  }
  if(titles.titanEquipment)for(const who of [0,1]){
   for(let i=0;i<12;i++){
    const title=titles.titanEquipment(i,who), defense=[1,3,5,9,11].includes(i);
    if(title)a.push({k:'titan',title,extra:'',passive:true,tags:!who&&[6,7].includes(i)?['debuff']:['buff',defense?'defense':'damage'],option:{titanBonus:[who,i,'equipment']}});
   }
   for(let i=0;i<(who?4:3);i++){
    const title=titles.titanSkin(i,who);
    if(title)a.push({k:'titan',title,extra:'',passive:true,tags:['buff','damage'],option:{titanBonus:[who,i,'skins']}});
   }
  }
  if(titles.sources)for(const [id,en,ru,tags,traits] of [
   [50397363,'Abundant Energy','Изобилие энергии',['buff'],['battleStart']],
   [50397364,'Blaster Cannon','Бластерная пушка',['damage'],['rearRow']],
   [50397447,'Corrupted Poison Fog','Ядовитый туман',['control','debuff'],[]],
   [50397362,'Bio Zombie Damage Taken Reduction','Снижение урона по биозомби',['defense'],[]],
   [50397368,'Adrenaline Reagent','Адреналиновый реагент',['buff','damage','defense'],[]]
  ])a.push({k:'biolab',skill:id,title:lang==='ru'?ru:en,extra:en+' '+ru,tags,traits,option:{adapter:true,id:id===50397368?[201326792,'health',null]:[null,'genes',null]}});
  if(titles.sources){
   const bonuses=bonusRows(lang);
   a.push(...referenceNames(lang),...bonuses,...modeRows(lang));
   for(const [owner,skill,en,ru,tags,traits] of [
    [69074949,50397526,'Disaster Command','Приказ бедствия',['debuff','defense'],['battleStart','twentySeconds','troops']],
    [69074946,50462955,'Ultimate Soundwave','Мощная звуковая волна',['buff','damage'],['troops']],
    [69074949,50397527,'Disaster Halo','Аура бедствия',['buff','defense'],['area','troops']],
    [69074946,50462954,'Rock Halo','Аура рок-звезды',['buff','damage'],['area','troops']],
    [69074950,50397530,'Everfrost Halo','Аура вечной мерзлоты',['buff','damage'],['area','troops']]
   ]){const base=bonuses.find(row=>row.k==='decorations'&&row.skill===owner);if(base){
    const title=(lang==='ru'?ru:en)+' · '+base.title;
    a.push({k:'decorations',skill,title,extra:[ru,en,base.title].join(' '),tags,traits,option:base.option});
   }}
  }
  if(titles.sources)a.push({k:'decorations',effectId:'winter-queen',skill:69074950,title:winterPicker[lang]||(playerTerms[lang]||playerTerms.en)[4],extra:'Ultimate-Winter Queen Лучшая королева холода Frost Nova',tags:['debuff','damage'],option:{adapter:true,id:69074950,mode:winterPicker[lang]||playerTerms.en[4]}});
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
 // Descriptive queries combine verified behavior, target and timing.
 // A broad token (damage, defense, shield) does not override a more specific observation.
 const referenceRows=[[100728834,0,"Home Guard","Защита дома",["defense","buff"],["defending","repeats"],["While defending, periodically reduces damage taken.","При обороне каждые 8 секунд ненадолго снижает получаемый урон."],["Apocalypse Infantry","Basic Infantry","Elite Infantry","Intermediate Infantry","Shielded Infantry","Skilled Infantry","Titan Infantry"]],[100728835,0,"Fire Suppression","Подавляющий огонь",["buff"],[],["After several attacks, briefly increases attack speed.","После определённого числа атак повышает скорость атаки на 3 секунды. В PvE величина бонуса другая."],["Basic Gunner","Death Gatling","Hades Gatling","Intermediate Gunner","Mad Gatling","Skilled Gunner","Specialist Gunner"]],[100728836,0,"Overshoot","Выстрел по заднему ряду",["damage"],[],["After several attacks, fires at one target, prioritizing the rear row.","После определённого числа атак наносит сильный урон одной цели, предпочитая задний ряд в радиусе."],["Basic Rocket Launcher","Blaster Rocket Launcher","Fanatic Terminator","Intermediate Rocket Launcher","Pyromaster","Skilled Rocket Launcher"]],[100728837,0,"Sniper Hit","Снайперское попадание",["damage"],["oneTarget"],["After several attacks, strikes one target for extra damage.","После определённого числа атак наносит одной цели усиленный удар."],["Basic Sniper","Cobra Sniper","Eagle Eye Shot","Intermediate Sniper","Sharpshooter Sniper","Skilled Sniper"]],[100728838,0,"Bulletproof Armor","Бронезащита",["defense"],[],["May block part of incoming damage.","При получении урона с некоторой вероятностью блокирует его часть."],["Basic Tank","Blaze Tank","Death Tank","Destruction Tank","Hell Tank","Intermediate Tank","Strong Tank"]],[100728839,0,"Defensive Stance","Защитная стойка",["defense","buff"],[],["Every eight seconds, briefly reduces damage taken.","Каждые 8 секунд ненадолго снижает получаемый урон."],["Basic Shredder","Hell King","Intermediate Shredder","Strong Shredder","War Shredder","Wasteland King"]],[100728840,0,"Speed Racer","Гонщик",["buff"],[],["Raises attack speed at battle start.","Повышает скорость атаки в начале боя. Продолжительность в PvE отличается."],["Basic War Biker","Demon Raider","Intermediate War Biker","Skilled War Biker","Storm Raider","Swift Raider"]],[100728841,0,"Bomb Launcher","Бомбомёт",["bomb","damage"],[],["Throws several bombs after a series of attacks.","После определённого числа атак выпускает несколько бомб по противнику."],["Basic Cannon","Death Cannon","Doomsday Cannon","Flame Cannon","Intermediate Cannon","Strong Cannon","Uranium Cannon"]],[100728842,0,"Reflective Armor","Отражающая броня",["reflect","defense"],["reflect"],["May reflect part of incoming damage.","При получении урона с некоторой вероятностью отражает его часть."],["Armored Soldier","Heavy Armored Soldier","Ultima Armored Soldier","Ultimate Armored Soldier"]],[100728843,0,"Electromagnetic Conduction","Электромагнитная цепь",["damage"],["chain","rearRow"],["Fires chain lightning after several attacks, prioritizing the rear row.","После определённого числа атак бьёт цепной молнией, предпочитая задний ряд в радиусе. Несколько ударов могут попасть в одну цель."],["Havoc Breaker","Havoc Dominator","Havoc Storm Trooper","Storm Trooper","Superior Storm Trooper"]],[100728844,0,"Shield","Щит",["shield","defense"],["absorb"],["After several attacks, puts a damage-absorbing shield on an ally.","После определённого числа атак накладывает на союзника щит, поглощающий часть урона."],["Advanced Shielder","Immortal Shielder","Light Energy Shielder","Shielder","Supreme Shielder"]],[100728845,0,"Laser","Лазер",["laser","damage"],["laser"],["Fires a laser at up to three targets after a series of attacks.","После определённого числа атак выпускает лазер по максимум трём целям."],["EMP Cannon 1","Enhanced EMP Cannon","Supreme EMP Cannon","Ultima EMP Cannon"]],[269156354,1,"Machine Gun Tower","Пулемётная башня",["damage"],["oneTarget"],["Deals heavy damage to one target at long range.","Наносит большой урон одной цели с большой дистанции."],[]],[269221890,1,"Rocket Turret","Ракетная турель",["missile","damage","area"],["area"],["Fires rockets that damage targets in an area.","Выпускает ракеты, наносящие урон по площади."],[]],[269352962,1,"Laser Tower","Лазерная башня",["damage","laser","debuff"],["laser","oneTarget"],["Damages one target and increases its damage taken; the effect does not stack.","Наносит урон одной цели и увеличивает весь получаемый ею урон. Эффект не складывается."],[]],[100663338,2,"Machine Gun","Пулемёт",["damage"],["oneTarget"],["Fires a machine-gun burst at one target.","Обстреливает одну цель очередью из пулемёта."],["Machine Gun"]],[100663339,2,"Rocket Launch","Пуск ракет",["missile","damage","area"],["area"],["Fires several explosive rockets into the chosen area.","Выпускает несколько ракет в выбранную область, нанося взрывной урон."],["Rocket Turret"]],[100663340,2,"Lightning Orb","Шаровая молния",["damage"],[],["Hits enemies with energy orbs.","Поражает врага энергетическими шарами."],["High Energy Turret"]],[100663341,2,"Missile","Ракета",["missile","damage","area"],["area"],["Fires a missile with a wide blast radius.","Запускает ракету с широким радиусом взрыва."],["Bomb Launchpad"]]];
 const observedTraits={
  100859981:['absorb','troops'],
  100859982:['aerialStrike','commander'],
  100859984:['misfire','commander','twoSeconds','troops'],
  100859986:['largest','commander','troops'],
  100860007:['misfire','commander','twoSeconds','troops'],
  100860013:['absorb','troops'],
  100860014:['homing'],
  100860020:['largest','commander','troops','tenSeconds'],
  101384194:['lightning','repeats'],
  101384197:['repeats'],
  101449730:['laser'],
  101449731:['random'],
  101449732:['summon','frontline','repeats','tenSeconds'],
  101449736:['blocksSkills','repeats','tenSeconds'],
  101449737:['blocksSkills'],
  101449738:['laser','largest','repeats','tenSeconds','troops'],
  101646340:['summon','reflect'],
  101646341:['repeats','tenSeconds','troops'],
  101646342:['blocksSkills','troops'],
  101646343:['revive','aircraftTitan','once'],
  101515273:['absorb','aircraftTitan','battleStart','tenSeconds'],
  101515275:['absorb','troops','battleStart','tenSeconds'],
  101515276:['antiShield','troops'],
  101515279:['woundedCapacity'],
  101515281:['resistsMisfire'],
  84148234:['resistsMisfire'],
  101711876:['largest','commander','troops','repeats','twoSeconds'],
  101711877:['antiShield','commander','troops','repeats','tenSeconds'],
  101711878:['aircraftTitan','battleStart','twentySeconds'],
  69074950:['battleStart','twentySeconds','enemyDefense','troops']
 };
 const specialTraits={
  'energy-shield':['absorb','aircraftTitan','battleStart','tenSeconds'],
  psionic:['absorb','reflect','troops'],
  bloodfeast:['absorb','troops'],
  'blood-activation':['absorb','troops'],
  'titan:0:6':['area','troops'],
  'titan:0:12':['knockback'],
  'titan:1:12':['summon','clone'],
  'island:50397451':['absorb','troops','battleStart','tenSeconds'],
  'island:50397457':['antiShield','troops'],
  'island:50397469':['aerialStrike','troops','battleStart','twentySeconds'],
  'island:50397452':['repeats','troops']
 };
 const observation={
  chain:/цепн.{0,16}молни|chain lightning|relampago en cadena|连锁闪电|連鎖閃電/u,
  rearRow:/задн.{0,12}(?:ряд|лини)|rear (?:row|line)|fila trasera|后排|後排/u,
  lightning:/молни|lightning|relampago|闪电|閃電/u,
  blocksSkills:/блокир.{0,25}навык|запрещ.{0,25}навык|не (?:может|могут) (?:использовать|применять) (?:свои )?навык|(?:prevent|stop|disable|block|silenc).{0,25}(?:skills?|abilit)|(?:impide|bloquea).{0,24}habilidad|无法施放技能|無法施放技能|技能.{0,5}使用不可|تعطيل المهارات/u,
  misfire:/осечк|misfire|fallo de disparo|ladehemmung|啞火|哑火|不発|불발|niewypal|обычн.{0,12}атак.{0,30}не (?:работ|стрел)|(?:normal|basic) attacks? (?:stop|disabled|blocked)|bloquea ataques normales/u,
  resistsMisfire:/(?:сопротив|защит|иммун|resist|immun|resisten|抗性).{0,25}(?:осечк|misfire|fallo de disparo|啞火|哑火)|(?:осечк|misfire|fallo de disparo|哑火).{0,12}(?:resist|анти|сопротив|抗性)/u,
  largest:/сам(?:ы[ий]|ому|ого|о[ий]) (?:больш|крупн|многочислен)|наибольш.{0,20}(?:числ|колич)|most (?:troops|units)|largest (?:troop|group|stack|unit)|(?:mas|mayor numero de) tropas|部隊數量最多|部队数量最多/u,
  homing:/самонавод|наведени|homing|autoguiad|teleguiad|追蹤飛彈|追踪导弹/u,
  random:/случа[ий]н.{0,16}(?:цел|отряд)|random (?:target|unit|troop)|objetiv.{0,14}aleatori|随机目标|隨機目標/u,
  frontline:/передн.{0,10}(?:ряд|лини)|на передов|front ?(?:line|row)|primera (?:fila|linea)|前排/u,
  reflect:/отраж.{0,15}урон|reflect.{0,16}damage|reflej.{0,18}dano|反弹伤害|反彈傷害/u,
  battleStart:/в (?:самом )?начале боя|с начала боя|перв.{0,17}(?:секунд|\bс\b)|battle start|start of (?:the )?battle|first \d+ (?:s|seconds)|al (?:iniciar|comenzar) (?:la )?batalla|primeros? \d+ segundos|战斗开始|戰鬥開始/u,
  repeats:/кажд.{0,10}(?:\b\d+\b|секунд)|every \d+|cada \d+|每\s*\d+/u,
  twoSeconds:/\b2 (?:с|сек(?:унд[а-я]*)?|s|seconds?|segundos?)(?: |$)|2\s*秒/u,
  tenSeconds:/\b10 (?:с|сек(?:унд[а-я]*)?|s|seconds?|segundos?)(?: |$)|10\s*秒/u,
  twentySeconds:/\b20 (?:с|сек(?:унд[а-я]*)?|s|seconds?|segundos?)(?: |$)|20\s*秒/u,
  once:/один раз за бой|раз за битву|once per battle|una vez por batalla|每場戰鬥一次|每场战斗一次/u,
  area:/по области|внутри зоны|в радиусе|area of effect|area around|en el area|范围内|範圍內/u,
  enemyDefense:/сниж.{0,20}защит.{0,20}(?:враг|противник)|reduc.{0,15}(?:enemy.{0,14}defen|defensa enemiga)|降低敌军防御|降低敵軍防禦/u,
  woundedCapacity:/вместимост.{0,25}ранен|лимит.{0,20}ранен|wounded (?:cap|capacity|limit)|capacidad de heridos|伤兵容量|傷兵容量/u
 };
 let lastObservationQuery='',lastObservations=[];
 function observations(q){
  if(q===lastObservationQuery)return lastObservations;
  lastObservationQuery=q;
  lastObservations=Object.keys(observation).filter(key=>observation[key].test(q));
  if(lastObservations.includes('resistsMisfire'))lastObservations=lastObservations.filter(x=>x!=='misfire');
  return lastObservations;
 }
 const exclusiveObservation=['chain','rearRow','resistsMisfire','misfire','blocksSkills','largest','homing','random','frontline','reflect','enemyDefense','woundedCapacity','once','area'];
 function evidenceRank(q,entry,baseline){
  if(!entry||(!entry.tags?.length&&!idFor(entry)&&!entry.effectKey))return baseline;
  const seen=observations(q), gates=seen.filter(x=>exclusiveObservation.includes(x));
  if(!seen.length)return baseline;
  const id=idFor(entry), talent=entry.option?.titanTalent;
  const traits=entry.traits||(entry.stats?.includes(50462940)?['resistsMisfire']:entry.stats?.includes(50397285)?['woundedCapacity']:null)||observedTraits[entry.skill]||specialTraits[id]||specialTraits[entry.effectKey]||(talent?specialTraits['titan:'+talent.join(':')]:null)||[];
  const found=seen.filter(x=>traits.includes(x));
  const matchedGate=gates.filter(x=>traits.includes(x));
  const noGate=gates.length&&!matchedGate.length;
  if(noGate)return 0;
  if(gates.includes('chain')&&!traits.includes('chain'))return 0;
  if(!found.length)return baseline;
  const precise=matchedGate.length>0||found.length>=2&&Boolean(baseline);
  if(!precise&&!baseline)return 0;
  return Math.max(baseline,(precise?123:82)+found.length*7+Math.min(3,matchedGate.length)*5);
 }
 function scoreBase(query,entry){
  const q=cleanWords(query), id=idFor(entry), generic=bulkScore(q,entry);
  const intent=visualIntent(q);
  if(intent==='golem')return entry?.skill===101449732?144:entry?.skill===101646340?132:0;
  if(intent==='winter'){
   if(/остров|island|isla|島|岛/u.test(q)&&!playerHints.some(row=>q.includes(row[1])))return entry?.k==='island'&&entry?.option?.id===402653280?143:0;
   return id==='winter-queen'?143:0;
  }
  if(intent==='misfire'||definiteMisfire(q))return entry?.skill===100859984?143:entry?.skill===100860007?142:0;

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
 function score(query,entry){
  const q=cleanWords(query);
  const base=scoreBase(q,entry);
  const intent=visualIntent(q), scoped=requestedMode(q);
  if(scoped){
   if(entry?.modeScope!==scoped)return 0;
   const ranked=evidenceRank(q,entry,base);
   return ranked?ranked+24:(observations(q).some(k=>exclusiveObservation.includes(k))?0:54);
  }
  if(entry?.modeScope){
   const ranked=evidenceRank(q,entry,base);
   return ranked?Math.max(1,ranked-45):0;
  }
  if(intent&&intent!=='purple')return base;
  if(entry?.passive&&intent==='purple')return 0;
  return evidenceRank(q,entry,base);
 }
 function describe(entry,lang,query){
  if(!score(query,entry))return '';
  const id=idFor(entry), words=localized[lang]||localized.en,w=secondary[lang]||secondary.en,q=cleanWords(query);
  if([100859984,100860007].includes(entry?.skill)&&(visualIntent(q)==='misfire'||definiteMisfire(q)))return (playerTerms[lang]||playerTerms.en)[5];
  if(id==='winter-queen')return winterDetails[lang]||winterDetails.en;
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
 return Object.freeze({score,describe,additional,decorate,appearanceNotice,referenceGroup,requestedMode,visualQueries:l=>(playerTerms[l]||playerTerms.en).slice(0,3),queries:lang=>Object.freeze([...(keywords[lang]||keywords.en).split('|'),purple[lang]||purple.en,(clonePhrases[lang]||clonePhrases.en)[0]])});
})();
if(typeof module!=='undefined')module.exports=AOZEffectSearch;
