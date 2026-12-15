// Each locale has the same eight labels and one rule for the limited event.
const copy={
 ru:['Нет изображения','Активные бонусы','Ограниченная разведка','За 50 попыток или раньше выпадет случайный легендарный артефакт события. Считайте только ограниченную разведку. Один предмет даёт одну попытку. Целый легендарный артефакт обнуляет счётчик, фрагменты его сохраняют. Прогресс переходит в следующий цикл.','Попыток с начала отсчёта','Предметов разведки в запасе','До гарантии, максимум попыток','Ещё нужно предметов','Сбросить после получения целого легендарного артефакта'],
 en:['No image','Active bonuses','Limited Exploration','A random Legendary Limited Antique drops within 50 Limited Explorations. Count only these attempts. One item gives one attempt. A complete Legendary Antique resets the count, fragments keep it. Progress carries over to the next cycle.','Attempts since last full reward','Exploration items in stock','At most this many attempts left','More items needed','Received a complete Legendary Antique'],
 es:['Sin imagen','Bonificaciones activas','Exploración limitada','En 50 exploraciones limitadas o menos obtendrás una antigüedad legendaria limitada al azar. Solo cuentan estas exploraciones. Cada objeto da un intento. La antigüedad legendaria completa reinicia el contador. Los fragmentos conservan el progreso, que pasa al siguiente ciclo.','Intentos desde el último premio completo','Objetos de exploración disponibles','Máximo de intentos restantes','Objetos que faltan','Recibí una antigüedad legendaria completa'],
 vi:['Chưa có ảnh','Thưởng đang có','Thám hiểm giới hạn','Trong tối đa 50 lần thám hiểm giới hạn, bạn sẽ nhận ngẫu nhiên một cổ vật giới hạn huyền thoại. Chỉ tính lượt giới hạn. Mỗi vật phẩm cho một lượt. Nhận cổ vật huyền thoại nguyên vẹn sẽ đặt lại bộ đếm. Nhận mảnh vẫn giữ tiến độ cho chu kỳ sau.','Số lượt từ lần nhận cổ vật gần nhất','Vật phẩm thám hiểm hiện có','Số lượt còn lại tối đa','Số vật phẩm cần thêm','Đã nhận cổ vật huyền thoại nguyên vẹn'],
 ar:['الصورة غير متاحة','المكافآت النشطة','الاستكشاف المحدود','تحصل على تحفة أسطورية محدودة عشوائية خلال 50 محاولة على الأكثر. تُحسب محاولات الاستكشاف المحدود فقط. كل عنصر يمنح محاولة واحدة. تعود المحاولات إلى الصفر عند الحصول على تحفة أسطورية كاملة. تبقى المحاولات عند جمع الشظايا وتنتقل إلى الدورة التالية.','المحاولات منذ آخر مكافأة كاملة','عناصر الاستكشاف المتوفرة','الحد الأقصى للمحاولات المتبقية','العناصر الإضافية المطلوبة','حصلت على تحفة أسطورية كاملة'],
 zh:['暫無圖片','生效中的加成','限定探索','最多進行 50 次限定探索即可隨機獲得一件限定傳說藏品。只計限定探索，每件道具可探索一次。獲得完整傳說藏品後次數歸零，獲得碎片會保留次數。進度可累積到下期活動。','上次獲得完整傳說藏品後的探索次數','持有的限定探索道具','最多還需探索次數','還需道具數量','已獲得完整傳說藏品'],
 'zh-hans':['暂无图片','生效中的加成','限定探索','最多进行 50 次限定探索即可随机获得一件限定传说藏品。只计限定探索，每件道具可探索一次。获得完整传说藏品后次数清零，获得碎片会保留次数。进度可累积到下期活动。','上次获得完整传说藏品后的探索次数','持有的限定探索道具','最多还需探索次数','还需道具数量','已获得完整传说藏品'],
 hr:['Nema slike','Aktivni bonusi','Ograničeno istraživanje','U najviše 50 ograničenih istraživanja dobit ćeš nasumičnu legendarnu starinu iz događaja. Broje se samo ta istraživanja. Jedan predmet daje jedan pokušaj. Cijela legendarna starina vraća brojač na nulu. Fragmenti čuvaju napredak koji se prenosi u sljedeći ciklus.','Pokušaji od zadnje cijele nagrade','Predmeti za istraživanje na zalihi','Najviše preostalih pokušaja','Predmeti koji nedostaju','Dobivena je cijela legendarna starina'],
 it:['Immagine assente','Bonus attivi','Esplorazione limitata','Entro 50 esplorazioni limitate ottieni un reperto leggendario limitato casuale. Contano solo queste esplorazioni. Ogni oggetto dà un tentativo. Un reperto leggendario completo azzera il contatore. I frammenti conservano i progressi, che passano al ciclo successivo.','Tentativi dopo l’ultimo premio completo','Oggetti di esplorazione disponibili','Tentativi rimasti al massimo','Oggetti mancanti','Ho ricevuto un reperto leggendario completo'],
 pt:['Sem imagem','Bônus ativos','Exploração limitada','Em até 50 explorações limitadas você recebe uma antiguidade lendária limitada aleatória. Só essas explorações contam. Cada item dá uma tentativa. Uma antiguidade lendária completa zera o contador. Fragmentos mantêm o progresso, que passa ao próximo ciclo.','Tentativas desde a última recompensa completa','Itens de exploração em estoque','Máximo de tentativas restantes','Itens que faltam','Recebi uma antiguidade lendária completa'],
 ka:['სურათი არ არის','აქტიური ბონუსები','შეზღუდული ძიება','მაქსიმუმ 50 შეზღუდულ ძიებაში მიიღებთ ღონისძიების შემთხვევით ლეგენდარულ არტეფაქტს. ითვლება მხოლოდ შეზღუდული ძიება. ერთი ნივთი ერთ ცდას გაძლევთ. მთლიანი ლეგენდარული არტეფაქტის მიღება მრიცხველს ანულებს. ფრაგმენტების მიღებისას პროგრესი რჩება და შემდეგ ციკლში გადადის.','ცდები ბოლო სრული ჯილდოს შემდეგ','ძიების ნივთების მარაგი','დარჩენილი ცდების მაქსიმუმი','დამატებით საჭირო ნივთები','მივიღე მთლიანი ლეგენდარული არტეფაქტი'],
 de:['Kein Bild','Aktive Boni','Zeitlich begrenzte Erkundung','In höchstens 50 zeitlich begrenzten Erkundungen erhältst du eine zufällige legendäre Event-Antiquität. Nur diese Erkundungen zählen. Ein Gegenstand ermöglicht einen Versuch. Eine vollständige legendäre Antiquität setzt den Zähler zurück. Fragmente erhalten den Fortschritt, der in die nächste Runde übernommen wird.','Versuche seit dem letzten vollständigen Gewinn','Erkundungsgegenstände im Vorrat','Höchstens verbleibende Versuche','Fehlende Gegenstände','Vollständige legendäre Antiquität erhalten'],
 fr:['Image indisponible','Bonus actifs','Exploration limitée','En 50 explorations limitées au plus, vous obtenez une antiquité légendaire limitée aléatoire. Seules ces explorations comptent. Un objet donne un essai. Une antiquité légendaire complète remet le compteur à zéro. Les fragments conservent la progression, qui passe au cycle suivant.','Essais depuis le dernier gain complet','Objets d’exploration en stock','Essais restants au maximum','Objets manquants','Antiquité légendaire complète obtenue'],
 nl:['Geen afbeelding','Actieve bonussen','Tijdelijke verkenning','Binnen 50 tijdelijke verkenningen krijg je een willekeurig legendarisch evenementartefact. Alleen deze verkenningen tellen mee. Eén voorwerp geeft één poging. Een heel legendarisch artefact zet de teller op nul. Bij fragmenten blijft de voortgang behouden en deze gaat mee naar de volgende ronde.','Pogingen sinds de laatste volledige beloning','Verkenningsvoorwerpen op voorraad','Maximaal resterende pogingen','Nog benodigde voorwerpen','Volledig legendarisch artefact ontvangen'],
 ja:['画像なし','発動中のボーナス','限定探索','限定探索を最大50回行うとランダムな限定レジェンド骨董品が1つ手に入ります。限定探索のみが対象で、アイテム1個につき1回です。レジェンド骨董品の本体を獲得すると回数はリセットされます。欠片ではリセットされず、回数は次回に引き継がれます。','前回の本体獲得後の探索回数','所持している限定探索アイテム','確定までの最大残り回数','不足アイテム数','レジェンド骨董品の本体を獲得'],
 ko:['이미지 없음','활성 보너스','한정 탐사','한정 탐사 50회 이내에 무작위 한정 전설 골동품을 얻습니다. 한정 탐사만 집계하며 아이템 1개로 1회 탐사합니다. 전설 골동품 완제품을 얻으면 횟수가 초기화됩니다. 조각은 횟수를 유지하며 진행도는 다음 회차로 이월됩니다.','최근 완제품 획득 후 탐사 횟수','보유한 한정 탐사 아이템','확정 획득까지 최대 횟수','추가로 필요한 아이템','전설 골동품 완제품 획득'],
 th:['ไม่มีภาพ','โบนัสที่ใช้งาน','การสำรวจจำกัดเวลา','รับโบราณวัตถุระดับตำนานแบบจำกัดแบบสุ่มภายใน 50 ครั้ง นับเฉพาะการสำรวจจำกัดเวลา ไอเทมหนึ่งชิ้นใช้สำรวจได้หนึ่งครั้ง ตัวนับจะเริ่มใหม่เมื่อได้รับโบราณวัตถุระดับตำนานครบชิ้น การได้ชิ้นส่วนจะคงจำนวนครั้งไว้และยกยอดไปรอบถัดไป','จำนวนครั้งหลังได้รับรางวัลครบชิ้นล่าสุด','ไอเทมสำรวจที่มี','จำนวนครั้งที่เหลือสูงสุด','ไอเทมที่ต้องเพิ่ม','ได้รับโบราณวัตถุระดับตำนานครบชิ้นแล้ว'],
 tr:['Görsel yok','Etkin bonuslar','Sınırlı keşif','En fazla 50 sınırlı keşifte rastgele bir sınırlı efsanevi antika kazanırsın. Yalnızca sınırlı keşifler sayılır. Her eşya bir deneme sağlar. Tam bir efsanevi antika sayacı sıfırlar. Parçalar ilerlemeyi korur ve ilerleme sonraki döneme aktarılır.','Son tam ödülden sonraki denemeler','Eldeki keşif eşyaları','Kalan en fazla deneme','Gereken ek eşya','Tam bir efsanevi antika aldım'],
 pl:['Brak obrazu','Aktywne premie','Eksploracja limitowana','W ciągu maksymalnie 50 eksploracji limitowanych zdobędziesz losowy legendarny antyk z wydarzenia. Liczą się tylko te eksploracje. Jeden przedmiot daje jedną próbę. Cały legendarny antyk zeruje licznik. Fragmenty zachowują postęp, który przechodzi na kolejny cykl.','Próby od ostatniej pełnej nagrody','Dostępne przedmioty do eksploracji','Pozostałe próby maksymalnie','Brakujące przedmioty','Zdobyto cały legendarny antyk'],
 ms:['Tiada imej','Bonus aktif','Penerokaan Terhad','Dalam maksimum 50 Penerokaan Terhad anda menerima satu Koleksi Legenda Terhad rawak. Hanya penerokaan ini dikira. Satu item memberi satu percubaan. Koleksi Legenda lengkap menetapkan semula kiraan. Serpihan mengekalkan kemajuan yang dibawa ke kitaran seterusnya.','Percubaan sejak ganjaran lengkap terakhir','Item penerokaan dalam simpanan','Baki percubaan maksimum','Item tambahan diperlukan','Koleksi Legenda lengkap diperoleh'],
 id:['Gambar tidak tersedia','Bonus aktif','Eksplorasi terbatas','Dalam maksimal 50 eksplorasi terbatas, kamu mendapat satu barang antik legendaris terbatas acak. Hanya eksplorasi ini yang dihitung. Satu item memberi satu percobaan. Barang antik legendaris utuh mengatur ulang hitungan. Fragmen mempertahankan progres yang dibawa ke siklus berikutnya.','Percobaan sejak hadiah utuh terakhir','Persediaan item eksplorasi','Maksimal sisa percobaan','Item tambahan yang dibutuhkan','Mendapat barang antik legendaris utuh']
};

export function uiText(lang){
 const [unavailable,active,title,rule,done,stock,left,need,reset]=copy[lang];
 return {unavailable,active,title,rule,done,stock,left,need,reset};
}
export const limit=50;
export function remaining(done,stock){
 if(!Number.isSafeInteger(done)||done<0||done>=limit||!Number.isSafeInteger(stock)||stock<0)return null;
 return {left:limit-done,need:Math.max(0,limit-done-stock)};
}
export function renderExploration({el,ui,nf,state}){
 const box=el('details',null,'art-exploration');
 box.open=state.open;
 box.ontoggle=()=>{state.open=box.open};
 box.append(el('summary',ui.title),el('p',ui.rule));
 function field(key,range){
  const label=el('label'),caption=el('span',ui[key]);
  const input=el('input');
  input.dataset.exploration=key;
  input.type='number';input.inputMode='numeric';input.min='0';input.step='1';input.required=true;
  if(range){
   input.max=String(limit-1);input.placeholder=nf.format(0)+'–'+nf.format(limit-1);
   const bounds=el('bdi','('+input.placeholder+')');
   bounds.dir='ltr';caption.append(' ',bounds);
  }
  input.value=state[key];
  input.oninput=()=>{state[key]=input.value;update()};
  input.onfocus=()=>input.select();
  input.dir='ltr';label.append(caption,input);box.append(label);
  return input;
 }
 const done=field('done',true),stock=field('stock',false);
 const result=el('dl'),left=el('dd'),need=el('dd');
 result.setAttribute('aria-live','polite');
 result.append(el('dt',ui.left),left,el('dt',ui.need),need);
 const reset=el('button',ui.reset);
 reset.type='button';reset.onclick=()=>{state.done=done.value='0';update()};
 function update(){
  const values=remaining(done.valueAsNumber,stock.valueAsNumber);
  for(const input of [done,stock])input.setAttribute('aria-invalid',String(!input.validity.valid&&(input.value!==''||input.validity.badInput)));
  left.textContent=values?nf.format(values.left):'—';
  need.textContent=values?nf.format(values.need):'—';
 }
 box.append(result,reset);update();
 return box;
}
