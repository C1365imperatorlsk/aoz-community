'use strict';
// Language of the screenshot is independent of the Hub interface.
const CityStockGame = (() => {
 const keys=['food','oil','steel','minerals','fuel','xp','universal','construction','healing','recruitment','research'];
 const data={
 ru:['rus','Детали ресурсов и ускорений|Сумма предметов|Всего ресурсов|Общее время ускорения','Провизия;Еда|Нефть|Железо;Сталь|РЗЭ;p33;p3э;pзэ|Мобильность;Топливо|Опыт персонажа|Универсальное ускорение|Ускорение строительства|Ускорение лечения|Ускорение очереди вербовки бойцов;Ускорение вербовки|Ускорение очереди исследования технологий;Ускорение исследований'],
 en:['eng','Resources and Speed Up Info;Resource and Speedup Details|Total Items;Item Total|Total Resources|Total Speed Up Time;Total Speedup Time','Food|Oil|Steel|Minerals|Mobility;Fuel|Character EXP;Character XP|Universal Speed Up;Universal Speedup;Speed Up|Construction Speed Up;Building Speed Up|Healing Speed Up|Recruitment Speed Up;Troop Recruitment Speed Up|Research Speed Up;Technology Research Speed Up'],
 es:['spa','Detalles de recursos y aceleraciones;Información de recursos y aceleración|Total de objetos;Total de artículos|Total de recursos|Tiempo total de aceleración','Comida;Alimentos;Alimento|Petróleo|Acero|Minerales|Movilidad;Combustible|EXP del personaje;Experiencia del personaje|Aceleración universal|Aceleración de construcción|Aceleración de curación|Aceleración de reclutamiento|Aceleración de investigación'],
 vi:['vie','Chi tiết tài nguyên và tăng tốc;Thống kê tài nguyên và tăng tốc|Tổng vật phẩm;Tổng số vật phẩm|Tổng tài nguyên|Tổng thời gian tăng tốc','Thức ăn;Lương thực|Dầu;Dầu mỏ|Thép|Khoáng sản|Cơ động;Nhiên liệu;Điểm cơ động|Kinh nghiệm nhân vật;EXP nhân vật|Tăng tốc đa năng;Tăng tốc chung|Tăng tốc xây dựng|Tăng tốc chữa trị|Tăng tốc tuyển quân|Tăng tốc nghiên cứu'],
 ar:['ara','تفاصيل الموارد والتسريع;إحصائيات الموارد والتسريع|إجمالي العناصر;مجموع العناصر|إجمالي الموارد;مجموع الموارد|إجمالي وقت التسريع;إجمالي مدة التسريع','طعام;الطعام;غذاء|نفط;النفط|فولاذ;الفولاذ;صلب|معادن;المعادن|تنقل;التنقل;وقود;الوقود|خبرة الشخصية;خبرة القائد|تسريع عام;تسريع شامل|تسريع البناء|تسريع العلاج;تسريع الشفاء|تسريع التجنيد|تسريع البحث'],
 zh:['chi_tra','資源與加速詳情;資源及加速統計;資源和加速詳情|道具總量;道具總數|資源總量;資源總計|總加速時間;加速總時間','糧食;食物|石油|鋼鐵;鋼材|礦石;礦產;稀土|機動力;燃料|角色經驗;指揮官經驗|通用加速|建造加速;建築加速|治療加速|招募加速;徵兵加速|研究加速;科研加速'],
 hr:['hrv','Detalji resursa i ubrzanja;Podaci o resursima i ubrzanju|Ukupno predmeta|Ukupno resursa|Ukupno vrijeme ubrzanja','Hrana|Nafta|Čelik|Minerali;Ruda|Mobilnost;Gorivo|Iskustvo lika;XP lika|Univerzalno ubrzanje|Ubrzanje gradnje|Ubrzanje liječenja|Ubrzanje regrutiranja|Ubrzanje istraživanja'],
 it:['ita','Dettagli risorse e accelerazioni;Informazioni su risorse e accelerazioni|Totale oggetti|Totale risorse|Tempo totale di accelerazione','Cibo;Alimenti|Petrolio|Acciaio|Minerali|Mobilità;Carburante|PE del personaggio;EXP personaggio;Esperienza del personaggio|Accelerazione universale|Accelerazione costruzione;Accelerazione di costruzione|Accelerazione cura;Accelerazione di cura|Accelerazione reclutamento;Accelerazione di reclutamento|Accelerazione ricerca;Accelerazione di ricerca'],
 pt:['por','Detalhes de recursos e acelerações;Informações de recursos e aceleração|Total de itens|Total de recursos|Tempo total de aceleração','Comida;Alimento;Alimentos|Petróleo|Aço|Minerais|Mobilidade;Combustível|EXP do personagem;XP do personagem|Aceleração universal|Aceleração de construção|Aceleração de cura|Aceleração de recrutamento|Aceleração de pesquisa'],
 de:['deu','Details zu Ressourcen und Beschleunigungen;Ressourcen und Beschleunigungen|Gegenstände gesamt;Items gesamt|Ressourcen gesamt;Gesamtressourcen|Gesamte Beschleunigungszeit;Beschleunigungszeit gesamt','Nahrung;Lebensmittel|Öl;Erdöl|Stahl|Mineralien;Erz|Mobilität;Treibstoff|Charakter-EP;Charakter-EXP|Universelle Beschleunigung;Allgemeine Beschleunigung|Baubeschleunigung|Heilungsbeschleunigung|Rekrutierungsbeschleunigung|Forschungsbeschleunigung'],
 nl:['nld','Details van grondstoffen en versnellingen;Grondstoffen en versnellingen|Totaal voorwerpen;Totaal items|Totaal grondstoffen|Totale versnellingstijd','Voedsel|Olie|Staal|Mineralen|Mobiliteit;Brandstof|Personage-XP;Ervaring personage|Universele versnelling|Bouwversnelling|Genezingsversnelling|Rekruteringsversnelling|Onderzoeksversnelling'],
 fr:['fra','Détails des ressources et accélérations;Infos des ressources et accélérations|Total des objets;Total objets|Total des ressources;Total ressources|Temps total d’accélération','Nourriture;Vivres|Pétrole|Acier|Minéraux;Minerai|Mobilité;Carburant|XP du personnage;EXP du personnage|Accélération universelle;Accélération générale|Accélération de construction|Accélération de soin;Accélération de soins|Accélération de recrutement|Accélération de recherche'],
 'zh-hans':['chi_sim','资源与加速详情;资源及加速统计;资源和加速详情|道具总量;道具总数|资源总量;资源总计|总加速时间;加速总时间','粮食;食物|石油|钢铁;钢材|矿石;矿产;稀土|机动力;燃料|角色经验;指挥官经验|通用加速|建造加速;建筑加速|治疗加速|招募加速;征兵加速|研究加速;科研加速'],
 ja:['jpn','資源と加速の詳細;資源と加速情報|アイテム合計;アイテム総数|資源合計;資源総量|合計加速時間;総加速時間','食料|石油|鋼鉄;鉄鋼|鉱物;鉱石;レアアース|機動力;燃料|キャラクター経験値;指揮官経験値|汎用加速;万能加速|建設加速|治療加速|募集加速;訓練加速|研究加速'],
 ko:['kor','자원 및 가속 상세 정보;자원 및 가속 정보|총 아이템;아이템 합계|총 자원;자원 합계|총 가속 시간','식량;음식|석유|철강;강철|광물;희토류|기동력;연료|캐릭터 경험치;지휘관 경험치|범용 가속;일반 가속|건설 가속|치료 가속|모집 가속;훈련 가속|연구 가속'],
 th:['tha','รายละเอียดทรัพยากรและการเร่งเวลา;ข้อมูลทรัพยากรและการเร่งเวลา|ไอเทมทั้งหมด;โอเทมทั้งหมด;จำนวนไอเทมรวม|ทรัพยากรทั้งหมด;ทรัพยากรรวม|เวลาเร่งทั้งหมด;เวลาเร่งรวม','อาหาร;เสบียง|น้ำมัน|เหล็ก;เหล็กกล้า|แร่ธาตุ;แร่|ความคล่องตัว;เชื้อเพลิง;ค่าความคล่องตัว|ค่าประสบการณ์ตัวละคร;ประสบการณ์ตัวละคร|เร่งเวลาทั่วไป|เร่งเวลาก่อสร้าง|เร่งเวลารักษา|เร่งเวลาเกณฑ์ทหาร;เร่งเวลาฝึกทหาร|เร่งเวลาวิจัย'],
 tr:['tur','Kaynak ve hızlandırma ayrıntıları;Kaynak ve hızlandırma bilgileri|Toplam eşya;Toplam öğe|Toplam kaynak|Toplam hızlandırma süresi','Yiyecek;Gıda|Petrol|Çelik|Mineraller;Maden|Hareketlilik;Yakıt|Karakter deneyimi;Karakter XP|Evrensel hızlandırma;Genel hızlandırma|İnşaat hızlandırması|Tedavi hızlandırması;İyileştirme hızlandırması|Asker alımı hızlandırması|Araştırma hızlandırması'],
 pl:['pol','Szczegóły zasobów i przyspieszeń;Informacje o zasobach i przyspieszeniach|Łącznie przedmiotów;Suma przedmiotów|Łącznie zasobów;Suma zasobów|Łączny czas przyspieszeń;Całkowity czas przyspieszenia','Żywność|Ropa;Ropa naftowa|Stal|Minerały|Mobilność;Paliwo|PD postaci;XP postaci|Uniwersalne przyspieszenie|Przyspieszenie budowy|Przyspieszenie leczenia|Przyspieszenie rekrutacji|Przyspieszenie badań'],
 ms:['msa','Statistik Sumber dan Pecutan;Butiran sumber dan pecutan|Jumlah Item|Jumlah Sumber|Jumlah masa pecutan','Makanan|Minyak|Keluli|Mineral;Galian|Mobiliti;Bahan api|EXP watak;XP watak;Pengalaman watak|Pecutan universal;Pecutan umum|Pecutan pembinaan|Pecutan rawatan|Pecutan pengambilan|Pecutan penyelidikan'],
 id:['ind','Rincian sumber daya dan percepatan;Statistik sumber daya dan percepatan|Total barang;Jumlah item|Total sumber daya;Jumlah sumber daya|Total waktu percepatan','Makanan;Pangan|Minyak|Baja|Mineral|Mobilitas;Bahan bakar|EXP karakter;XP karakter|Percepatan universal;Percepatan umum|Percepatan konstruksi|Percepatan penyembuhan|Percepatan perekrutan|Percepatan riset;Percepatan penelitian']
 };
 const normalize=x=>String(x).normalize('NFKD').toLowerCase().replace(/ı/g,'i').replace(/ł/g,'l').replace(/đ/g,'d').replace(/[\u0640\p{M}\p{Cf}\p{P}\p{Z}\s]/gu,'');
 const parse=s=>s.split('|').map(v=>v.split(';'));
 const profiles=Object.fromEntries(Object.entries(data).map(([lang,[model,columns,rows]])=>[lang,{model,columns:parse(columns),rows:parse(rows)}]));
 const matches=(raw,list)=>list?.some(s=>normalize(s)===normalize(raw));
 function identify(lang,title,first,second) {
   const cols=profiles[lang]?.columns;
   if(!cols||!matches(title,cols[0]))return null;
   if(matches(first,cols[1])&&matches(second,cols[2]))return 'balance';
   return matches(first,cols[3])?'speed':null;
 }
 function row(lang,type,raw) {
   const profile=profiles[lang];
   const i=profile?.rows.findIndex((names,j)=>(type==='balance'?j<6:j>=6)&&matches(raw,names));
   return i>=0?keys[i]:undefined;
 }
 return {profiles,identify,row};
})();
if(typeof module!=='undefined')module.exports=CityStockGame;
