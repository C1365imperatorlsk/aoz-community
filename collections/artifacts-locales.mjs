const keys='title sub all sets upgrade catalog search every legendary epic rare stars unowned from target held total missing opened power buffs progress noResults next choose threshold blocked'.split(' ');
const lines={
ru:'Артефакты|Каталог, наборы и расчёт звёздности.|Все|Наборы|Повысить звёздность|Артефакты|Найти артефакт|Все артефакты|Легендарные|Эпические|Редкие|До|Не открыт|Сейчас|Цель|Фрагментов в запасе|Нужно фрагментов|Не хватает|Из них на открытие|Прирост боевой мощи|Бонусы на цели|Шаги улучшения|Ничего не найдено.|Следующий шаг|Выберите артефакт|Пороги по звёздам|Эффект требует проверки',
en:'Artifacts|Browse artifacts, sets and star upgrades.|All|Sets|Star upgrades|Artifacts|Find an artifact|All artifacts|Legendary|Epic|Rare|Up to|Not unlocked|Current|Target|Fragments owned|Fragments needed|Still needed|Unlock cost included|Battle power gained|Target bonuses|Upgrade steps|No matches.|Next step|Choose an artifact|Star thresholds|Effect not verified',
es:'Artefactos|Consulta artefactos, conjuntos y mejoras de estrellas.|Todos|Conjuntos|Mejorar estrellas|Artefactos|Buscar artefacto|Todos los artefactos|Legendarios|Épicos|Raros|Hasta|Sin desbloquear|Actual|Objetivo|Fragmentos disponibles|Fragmentos necesarios|Faltan|Incluye desbloqueo|Aumento de poder|Bonificaciones objetivo|Pasos de mejora|Sin resultados.|Siguiente paso|Elige un artefacto|Umbrales de estrellas|Efecto no verificado',
vi:'Cổ vật|Xem cổ vật, bộ sưu tập và nâng sao.|Tất cả|Bộ cổ vật|Nâng sao|Cổ vật|Tìm cổ vật|Mọi cổ vật|Huyền thoại|Sử thi|Hiếm|Tối đa|Chưa mở|Hiện tại|Mục tiêu|Mảnh đang có|Mảnh cần|Còn thiếu|Gồm để mở khóa|Sức mạnh tăng|Chỉ số mục tiêu|Các bước nâng|Không có kết quả.|Bước tiếp theo|Chọn cổ vật|Mốc sao|Hiệu ứng chưa xác nhận',
ar:'القطع الأثرية|تصفح القطع والمجموعات وترقيات النجوم.|الكل|المجموعات|ترقية النجوم|القطع الأثرية|البحث عن قطعة|كل القطع الأثرية|أسطورية|ملحمية|نادرة|حتى|غير مفتوح|الحالي|الهدف|الشظايا المتوفرة|الشظايا المطلوبة|المتبقي|يشمل تكلفة الفتح|زيادة القوة القتالية|مكافآت الهدف|خطوات الترقية|لا توجد نتائج.|الخطوة التالية|اختر قطعة أثرية|حدود النجوم|التأثير غير مؤكد',
zh:'神器|查看神器、套裝和升星需求。|全部|套裝|提升星級|神器|搜尋神器|所有神器|傳奇|史詩|稀有|最高|未解鎖|目前|目標|已有碎片|所需碎片|仍缺|包含解鎖|增加戰力|目標加成|提升步驟|找不到相符項目。|下一步|選擇神器|星級門檻|效果尚未驗證',
hr:'Artefakti|Pregledajte artefakte, zbirke i nadogradnje zvjezdica.|Svi|Zbirke|Nadogradnja zvjezdica|Artefakti|Traži artefakt|Svi artefakti|Legendarni|Epski|Rijetki|Do|Nije otključano|Trenutno|Cilj|Dostupni ulomci|Potrebni ulomci|Nedostaje|Uključen trošak otključavanja|Rast borbene moći|Ciljani bonusi|Koraci nadogradnje|Nema rezultata.|Sljedeći korak|Odaberite artefakt|Pragovi zvjezdica|Učinak nije potvrđen',
it:'Artefatti|Esplora artefatti, set e potenziamenti delle stelle.|Tutti|Set|Aumenta le stelle|Artefatti|Cerca artefatto|Tutti gli artefatti|Leggendari|Epici|Rari|Fino a|Non sbloccato|Attuale|Obiettivo|Frammenti posseduti|Frammenti necessari|Mancano|Include lo sblocco|Potenza di battaglia guadagnata|Bonus obiettivo|Passaggi di potenziamento|Nessun risultato.|Passaggio successivo|Scegli un artefatto|Soglie delle stelle|Effetto non verificato',
pt:'Artefatos|Consulte artefatos, conjuntos e melhorias de estrelas.|Todos|Conjuntos|Melhorar estrelas|Artefatos|Pesquisar artefato|Todos os artefatos|Lendários|Épicos|Raros|Até|Não desbloqueado|Atual|Objetivo|Fragmentos em estoque|Fragmentos necessários|Faltam|Inclui desbloqueio|Aumento do poder de batalha|Bônus no objetivo|Passos de melhoria|Nenhum resultado.|Próximo passo|Escolha um artefato|Limites de estrelas|Efeito não verificado',
  ka: "არტეფაქტები|დაათვალიერეთ არტეფაქტები, ნაკრებები და ვარსკვლავებით გაუმჯობესება.|ყველა|ნაკრებები|ვარსკვლავებით გაუმჯობესება|არტეფაქტები|არტეფაქტის ძიება|ყველა არტეფაქტი|ლეგენდარული|ეპიკური|იშვიათი|მაქსიმუმ|ჩაკეტილია|მიმდინარე|სამიზნე|არსებული ფრაგმენტები|საჭირო ფრაგმენტები|აკლია|გახსნის ჩათვლით|სიმძლავრე|ბონუსები|პროგრესი|შედეგები ვერ მოიძებნა|შემდეგი|აირჩიეთ|ზღვარი|დაბლოკილია"
};
export const words=Object.fromEntries(Object.entries(lines).map(([code,line])=>{const v=line.split('|');if(v.length!==keys.length)throw Error(code);return [code,Object.fromEntries(keys.map((k,i)=>[k,v[i]]))]}));
export const ruEffects={50397384:'Снижение урона по войскам ближнего боя от ближних, средних и дальних войск',50397254:'Атака войск',50397255:'Здоровье войск',50397279:'Защита войск',50397422:'Атака против ближнего боя',50397423:'Атака против среднего боя',50397424:'Атака против дальнего боя',50397426:'Снижение атаки ближнего боя противника',50397427:'Снижение атаки среднего боя противника',50397428:'Снижение атаки дальнего боя противника',50397247:'Урон по войскам ближнего боя',50397246:'Урон по войскам среднего боя',50397245:'Урон по войскам дальнего боя',50462870:'Лимит походных единиц',50462851:'Лимит биозомби'};

// The host registry must admit zh-hans before the caller asks for draft copy.
export async function loadZhHans(artifacts, sets, effects) {
 const url=new URL('../localization/drafts/zh-Hans/artifacts.json',import.meta.url);
 const response=await fetch(url);
 if(!response.ok)throw new Error('artifacts-zh-hans');
 const locale=await response.json();
 const groups={ui:keys,artifactNames:artifacts.map(x=>x.id),setNames:sets.map(x=>x.id),effectNames:Object.keys(effects)};
 for(const [group,expected] of Object.entries(groups)){
  const table=locale?.[group];
  if(!table||expected.some(key=>typeof table[key]!=='string'||!table[key].trim()))throw new Error('artifacts-zh-hans '+group);
 }
 return locale;
}
