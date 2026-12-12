/* Report labels resolve to characteristic IDs before any source is ranked. */
const AOZCombatSearch = (() => {
  'use strict';

  const copy = {
    ru: 'Значение в отчёте может складываться из нескольких бонусов.|Связь с этой характеристикой пока не подтверждена.|Подтверждённого совпадения для этой строки отчёта нет.|Это название подходит нескольким характеристикам. Вставьте полную строку из отчёта.|Единица измерения не совпадает с характеристикой.|В индексе пока нет источников этой характеристики.|Уровень|У всех артефактов набора|У всех украшений набора|Эволюция|Узел|Потенциал|Близость|Пассивный бонус|При назначении офицера|От титана|Технология альянса|Кросс-серверная битва|Изучить навык. Бонус зависит от мастерства.|Базовый навык. Бонус зависит от мастерства.|Доп. характеристика|Открыть слот доп. свойств с|Возможное совпадение|Абсолютная величина|Активация',
    en: 'The report value can combine several bonuses.|This report label has yet to be linked to this stat.|No confirmed match for this report line.|This name matches several stats. Paste the complete report line.|The unit differs from the stat’s unit.|No sources for this stat are indexed yet.|Level|Each artifact in the set|Each decoration in the set|Evolution|Node|Potential|Intimacy|Passive bonus|With the officer assigned|From the Titan|Alliance technology|Cross-server battle|Learn the skill. Its bonus depends on mastery.|Basic skill. Its bonus depends on mastery.|Extra attribute|Unlock an extra attribute slot from|Possible match|Absolute value|Activation',
    es: 'El valor del informe puede combinar varias bonificaciones.|El vínculo entre esta línea del informe y la característica aún está sin confirmar.|Esta línea del informe carece de coincidencias confirmadas.|Este nombre corresponde a varias características. Pega la línea completa del informe.|La unidad difiere de la unidad de la característica.|Aún faltan fuentes indexadas para esta característica.|Nivel|Cada artefacto del conjunto|Cada decoración del conjunto|Evolución|Nodo|Potencial|Afinidad|Bonificación pasiva|Con el oficial asignado|Del titán|Tecnología de alianza|Batalla entre servidores|Aprende la habilidad. Su bonificación depende de la maestría.|Habilidad básica. Su bonificación depende de la maestría.|Atributo adicional|Desbloquea una ranura adicional desde|Posible coincidencia|Valor absoluto|Activación',
    vi: 'Giá trị trong báo cáo có thể gồm nhiều phần thưởng chỉ số.|Mối liên hệ giữa dòng báo cáo và chỉ số này chưa được xác nhận.|Chưa có kết quả đã xác nhận cho dòng báo cáo này.|Tên này trùng với nhiều chỉ số. Hãy dán toàn bộ dòng báo cáo.|Đơn vị khác với đơn vị của chỉ số.|Chưa có nguồn được lập chỉ mục cho chỉ số này.|Cấp|Mỗi cổ vật trong bộ|Mỗi trang trí trong bộ|Tiến hóa|Nút|Tiềm năng|Độ thân mật|Chỉ số thụ động|Khi bố trí sĩ quan|Từ Titan|Công nghệ liên minh|Trận chiến liên máy chủ|Học kỹ năng. Chỉ số phụ thuộc vào độ thành thạo.|Kỹ năng cơ bản. Chỉ số phụ thuộc vào độ thành thạo.|Thuộc tính bổ sung|Mở ô thuộc tính bổ sung từ|Có thể trùng khớp|Giá trị tuyệt đối|Kích hoạt',
    ar: 'قد تجمع قيمة التقرير عدة مكافآت.|لم يتأكد ربط هذا السطر في التقرير بهذه السمة بعد.|لا توجد مطابقة مؤكدة لهذا السطر من التقرير.|يطابق هذا الاسم عدة سمات. الصق سطر التقرير كاملاً.|تختلف الوحدة عن وحدة السمة.|لم تُفهرس مصادر لهذه السمة بعد.|المستوى|كل قطعة أثرية في المجموعة|كل زينة في المجموعة|التطور|العقدة|الإمكانات|الألفة|مكافأة سلبية|عند تعيين الضابط|من التيتان|تقنية التحالف|معركة بين الخوادم|تعلّم المهارة. تعتمد المكافأة على الإتقان.|مهارة أساسية. تعتمد المكافأة على الإتقان.|سمة إضافية|افتح خانة السمة الإضافية ابتداءً من|مطابقة محتملة|قيمة مطلقة|التفعيل',
    zh: '戰報數值可能包含多項加成。|尚未確認這條戰報與此屬性的對應關係。|此戰報行沒有已確認的匹配。|此名稱對應多項屬性。請貼上完整戰報行。|數值的單位與屬性單位不同。|此屬性暫無已收錄的來源。|等級|套裝內每件神器|套裝內每件裝飾|進化|節點|潛能|親密度|被動加成|指派軍官時|來自泰坦|聯盟科技|跨服戰鬥|學習技能，加成取決於熟練度。|基礎技能，加成取決於熟練度。|附加屬性|從此星級開始解鎖附加屬性欄|可能匹配|絕對數值|啟用',
    'zh-hans': '战报数值可能包含多项加成。|尚未确认这条战报与此属性的对应关系。|此战报行没有已确认的匹配。|此名称对应多项属性。请粘贴完整战报行。|数值的单位与属性单位不同。|此属性暂无已收录的来源。|等级|套装内每件神器|套装内每件装饰|进化|节点|潜能|亲密度|被动加成|指派军官时|来自泰坦|联盟科技|跨服战斗|学习技能，加成取决于熟练度。|基础技能，加成取决于熟练度。|附加属性|从此星级开始解锁附加属性栏|可能匹配|绝对数值|激活',
    hr: 'Vrijednost iz izvješća može obuhvatiti više bonusa.|Veza ove stavke iz izvješća s tom osobinom još nije potvrđena.|Za ovaj redak izvješća nema potvrđenog podudaranja.|Naziv odgovara više osobina. Zalijepi cijeli redak izvješća.|Jedinica se razlikuje od jedinice osobine.|Izvori ove osobine još nisu u indeksu.|Razina|Svaki artefakt u kompletu|Svaki ukras u kompletu|Evolucija|Čvor|Potencijal|Bliskost|Pasivni bonus|Uz dodijeljenog časnika|Od Titana|Tehnologija saveza|Bitka među poslužiteljima|Nauči vještinu. Bonus ovisi o ovladanosti.|Osnovna vještina. Bonus ovisi o ovladanosti.|Dodatna osobina|Otključaj mjesto za dodatnu osobinu od|Moguće podudaranje|Apsolutna vrijednost|Aktivacija',
    it: 'Il valore del rapporto può includere più bonus.|Il legame tra questa riga del rapporto e la statistica è ancora da confermare.|Nessuna corrispondenza confermata per questa riga del rapporto.|Questo nome corrisponde a più statistiche. Incolla la riga completa del rapporto.|L’unità differisce da quella della statistica.|Le fonti di questa statistica sono ancora da indicizzare.|Livello|Ogni artefatto del set|Ogni decorazione del set|Evoluzione|Nodo|Potenziale|Affinità|Bonus passivo|Con l’ufficiale assegnato|Dal titano|Tecnologia dell’alleanza|Battaglia tra server|Apprendi l’abilità. Il bonus dipende dalla maestria.|Abilità base. Il bonus dipende dalla maestria.|Attributo extra|Sblocca uno slot extra a partire da|Possibile corrispondenza|Valore assoluto|Attivazione',
    pt: 'O valor do relatório pode incluir vários bônus.|O vínculo desta linha do relatório com o atributo ainda precisa de confirmação.|Nenhuma correspondência confirmada para esta linha do relatório.|Este nome corresponde a vários atributos. Cole a linha completa do relatório.|A unidade difere da unidade do atributo.|Ainda não há fontes indexadas para este atributo.|Nível|Cada artefato do conjunto|Cada decoração do conjunto|Evolução|Nó|Potencial|Intimidade|Bônus passivo|Com o oficial designado|Do titã|Tecnologia de aliança|Batalha entre servidores|Aprenda a habilidade. O bônus depende da maestria.|Habilidade básica. O bônus depende da maestria.|Atributo adicional|Desbloqueie um espaço extra a partir de|Possível correspondência|Valor absoluto|Ativação',
    de: 'Der Berichtswert kann mehrere Boni enthalten.|Die Zuordnung dieser Berichtszeile zu diesem Attribut ist noch offen.|Für diese Berichtszeile gibt es keine bestätigte Übereinstimmung.|Der Name passt zu mehreren Attributen. Füge die vollständige Berichtszeile ein.|Die Einheit weicht von der Einheit des Attributs ab.|Für dieses Attribut sind noch keine Quellen im Index.|Stufe|Jedes Artefakt im Set|Jede Dekoration im Set|Evolution|Knoten|Potenzial|Vertrautheit|Passiver Bonus|Bei zugewiesenem Offizier|Vom Titanen|Allianztechnologie|Serverübergreifende Schlacht|Lerne die Fähigkeit. Der Bonus hängt von der Meisterschaft ab.|Grundfähigkeit. Der Bonus hängt von der Meisterschaft ab.|Zusatzattribut|Zusatzattributplatz freischalten ab|Mögliche Übereinstimmung|Absoluter Wert|Aktivierung',
    nl: 'De rapportwaarde kan meerdere bonussen bevatten.|De koppeling tussen deze rapportregel en de eigenschap is nog onbevestigd.|Geen bevestigde overeenkomst voor deze rapportregel.|Deze naam komt overeen met meerdere eigenschappen. Plak de hele rapportregel.|De eenheid wijkt af van de eenheid van de eigenschap.|Voor deze eigenschap staan nog geen bronnen in de index.|Niveau|Elk artefact in de set|Elke decoratie in de set|Evolutie|Knooppunt|Potentieel|Vertrouwdheid|Passieve bonus|Met de officier toegewezen|Van de Titaan|Alliantietechnologie|Serveroverschrijdend gevecht|Leer de vaardigheid. De bonus hangt af van meesterschap.|Basisvaardigheid. De bonus hangt af van meesterschap.|Extra eigenschap|Ontgrendel een extra plaats vanaf|Mogelijke overeenkomst|Absolute waarde|Activering',
    fr: 'La valeur du rapport peut réunir plusieurs bonus.|Le lien entre cette ligne du rapport et cette statistique reste à confirmer.|Aucune correspondance confirmée pour cette ligne du rapport.|Ce nom correspond à plusieurs statistiques. Collez la ligne complète du rapport.|L’unité diffère de celle de la statistique.|Les sources de cette statistique restent à indexer.|Niveau|Chaque artefact de l’ensemble|Chaque décoration de l’ensemble|Évolution|Nœud|Potentiel|Affinité|Bonus passif|Avec l’officier assigné|Du titan|Technologie d’alliance|Bataille interserveurs|Apprenez la compétence. Le bonus dépend de la maîtrise.|Compétence de base. Le bonus dépend de la maîtrise.|Attribut supplémentaire|Débloquez un emplacement supplémentaire à partir de|Correspondance possible|Valeur absolue|Activation',
    ja: '戦闘報告の数値には複数のボーナスが含まれる場合があります。|この報告行と能力値の対応は未確認です。|この報告行に確認済みの一致はありません。|同じ名称に複数の能力値があります。報告の行全体を貼り付けてください。|数値の単位がこの能力値の単位と異なります。|この能力値の獲得元はまだ登録されていません。|レベル|セット内の各アーティファクト|セット内の各装飾|進化|ノード|潜在能力|親密度|パッシブボーナス|士官の配置時|タイタンから|同盟技術|サーバー間戦闘|スキルを習得。ボーナスは熟練度によります。|基礎スキル。ボーナスは熟練度によります。|追加能力|次の星数から追加枠を解放|一致の可能性あり|絶対値|有効化',
    ko: '보고서 수치에는 여러 보너스가 합산될 수 있습니다.|이 보고서 항목과 능력치의 연결은 아직 확인되지 않았습니다.|이 보고서 항목에 대해 확인된 일치가 없습니다.|여러 능력치에 해당하는 이름입니다. 보고서의 전체 줄을 붙여넣으세요.|수치와 능력치의 단위가 다릅니다.|이 능력치의 획득처가 아직 등록되지 않았습니다.|레벨|세트의 각 유물|세트의 각 장식|진화|노드|잠재력|친밀도|패시브 보너스|장교 배치 시|타이탄 효과|연맹 기술|서버 간 전투|스킬을 배우세요. 보너스는 숙련도에 따라 달라집니다.|기본 스킬. 보너스는 숙련도에 따라 달라집니다.|추가 능력치|다음 별 등급부터 추가 슬롯 해제|일치 가능성|절대 수치|활성화',
    th: 'ค่าในรายงานอาจรวมโบนัสหลายรายการ|ยังไม่ยืนยันความเชื่อมโยงของบรรทัดรายงานกับค่านี้|ไม่พบผลที่ยืนยันสำหรับบรรทัดรายงานนี้|ชื่อนี้ตรงกับหลายค่า โปรดวางทั้งบรรทัดจากรายงาน|หน่วยของตัวเลขต่างจากหน่วยของค่านี้|ยังไม่มีแหล่งที่จัดทำดัชนีสำหรับค่านี้|ระดับ|อาร์ติแฟกต์ทุกชิ้นในชุด|ของตกแต่งทุกชิ้นในชุด|วิวัฒนาการ|โหนด|ศักยภาพ|ความสนิท|โบนัสติดตัว|เมื่อมอบหมายเจ้าหน้าที่|จากไททัน|เทคโนโลยีพันธมิตร|การต่อสู้ข้ามเซิร์ฟเวอร์|เรียนรู้ทักษะ โบนัสขึ้นกับความชำนาญ|ทักษะพื้นฐาน โบนัสขึ้นกับความชำนาญ|คุณสมบัติเพิ่มเติม|ปลดล็อกช่องคุณสมบัติเพิ่มเติมตั้งแต่|อาจตรงกัน|ค่าสัมบูรณ์|เปิดใช้งาน',
    tr: 'Rapor değeri birden fazla bonusun toplamı olabilir.|Bu rapor satırıyla özelliğin bağlantısı henüz doğrulanmadı.|Bu rapor satırı için doğrulanmış eşleşme yok.|Bu ad birden fazla özellikle eşleşiyor. Rapor satırının tamamını yapıştırın.|Birim, özelliğin biriminden farklı.|Bu özellik için henüz indekslenmiş kaynak yok.|Seviye|Setteki her eser|Setteki her dekorasyon|Evrim|Düğüm|Potansiyel|Yakınlık|Pasif bonus|Subay görevlendirildiğinde|Titandan|İttifak teknolojisi|Sunucular arası savaş|Beceriyi öğrenin. Bonus ustalığa bağlıdır.|Temel beceri. Bonus ustalığa bağlıdır.|Ek özellik|Ek özellik yuvasını şu seviyeden itibaren açın|Olası eşleşme|Mutlak değer|Etkinleştirme',
    pl: 'Wartość w raporcie może sumować kilka premii.|Powiązanie tego wiersza raportu z parametrem wciąż wymaga potwierdzenia.|Brak potwierdzonego dopasowania do tego wiersza raportu.|Nazwa pasuje do kilku parametrów. Wklej cały wiersz raportu.|Jednostka różni się od jednostki parametru.|Źródła tego parametru nie są jeszcze w indeksie.|Poziom|Każdy artefakt w zestawie|Każda dekoracja w zestawie|Ewolucja|Węzeł|Potencjał|Zażyłość|Premia pasywna|Przy przydzielonym oficerze|Od tytana|Technologia sojuszu|Bitwa między serwerami|Naucz się umiejętności. Premia zależy od biegłości.|Umiejętność podstawowa. Premia zależy od biegłości.|Dodatkowy atrybut|Odblokuj miejsce na dodatkowy atrybut od|Możliwe dopasowanie|Wartość bezwzględna|Aktywacja',
    ms: 'Nilai laporan boleh menggabungkan beberapa bonus.|Perkaitan baris laporan ini dengan atribut ini masih belum disahkan.|Tiada padanan yang disahkan untuk baris laporan ini.|Nama ini sepadan dengan beberapa atribut. Tampal seluruh baris laporan.|Unitnya berbeza daripada unit atribut.|Belum ada sumber diindeks untuk atribut ini.|Tahap|Setiap artifak dalam set|Setiap hiasan dalam set|Evolusi|Nod|Potensi|Keakraban|Bonus pasif|Apabila pegawai ditugaskan|Daripada Titan|Teknologi pakatan|Pertempuran rentas pelayan|Pelajari kemahiran. Bonus bergantung pada penguasaan.|Kemahiran asas. Bonus bergantung pada penguasaan.|Atribut tambahan|Buka slot atribut tambahan bermula dari|Kemungkinan padanan|Nilai mutlak|Pengaktifan',
    id: 'Nilai laporan dapat mencakup beberapa bonus.|Kaitan antara baris laporan dan atribut ini belum terkonfirmasi.|Tidak ada kecocokan terkonfirmasi untuk baris laporan ini.|Nama ini cocok dengan beberapa atribut. Tempel seluruh baris laporan.|Satuannya berbeda dari satuan atribut.|Sumber atribut ini belum tercatat dalam indeks.|Level|Setiap artefak dalam set|Setiap dekorasi dalam set|Evolusi|Simpul|Potensi|Keakraban|Bonus pasif|Saat perwira ditugaskan|Dari Titan|Teknologi aliansi|Pertempuran lintas server|Pelajari keahlian. Bonus bergantung pada penguasaan.|Keahlian dasar. Bonus bergantung pada penguasaan.|Atribut tambahan|Buka slot atribut tambahan mulai dari|Kemungkinan cocok|Nilai absolut|Aktivasi',
  ka: "ანგარიშში რამდენიმე ბონუსის ჯამი შეიძლება ჩანდეს.|ანგარიშის ეს წარწერა ჯერ არ არის დაკავშირებული ამ მახასიათებელთან.|ანგარიშის ამ მწკრივისთვის დადასტურებული დამთხვევა ვერ მოიძებნა.|ამ სახელით რამდენიმე მახასიათებელი მოიძებნა. ჩასვით ანგარიშის სრული მწკრივი.|საზომი ერთეული მახასიათებლის ერთეულისგან განსხვავდება.|ამ მახასიათებლის წყაროები ჯერ არ არის ჩამოთვლილი.|დონე|ნაკრების თითოეული არტეფაქტი|ნაკრების თითოეული დეკორაცია|ევოლუცია|კვანძი|პოტენციალი|სიახლოვე|პასიური ბონუსი|ოფიცრის დანიშვნისას|ტიტანისგან|ალიანსის ტექნოლოგია|სერვერებს შორის ბრძოლა|ისწავლეთ უნარი. ბონუსი ოსტატობაზეა დამოკიდებული.|საბაზო უნარი. ბონუსი ოსტატობაზეა დამოკიდებული.|დამატებითი მახასიათებელი|დამატებითი მახასიათებლის ადგილის გახსნა შემდეგიდან|შესაძლო დამთხვევა|აბსოლუტური მნიშვნელობა|გააქტიურება"
  };
  const copyKeys = [
    'total','unverified','missing','ambiguous','unitMismatch','noSources','level','setStars','setLevel',
    'evolution','node','potential','trust','passive','officer','titan','alliance','crossServer',
    'learn','basic','extra','slots','possible','absolute','activation'
  ];
  const words = Object.fromEntries(Object.entries(copy).map(([lang,line]) => {
    const entries = line.split('|');
    if (entries.length!==copyKeys.length) throw Error('Combat stat locale: '+lang);
    return [lang,Object.fromEntries(copyKeys.map((key,i) => [key,entries[i]]))];
  }));
  const pick = (names,lang) => names?.[lang] || names?.en || names?.ru || '';

  const normalize = value => String(value).toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'')
    .replace(/\bdefence\b/g,'defense').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const inputText = value => String(value).normalize('NFKC')
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'')
    .replace(/[٠-٩۰-۹]/g, char => String(char.charCodeAt(0) & 15)).trim();
  const suffix = /([+−-]?\s*\d(?:[\d.,٫٬'’ ]*\d)?)\s*([%٪])?\s*[.!;。]?$/u;
  const prefixPercent = /[%٪]\s*$/u;
  const leadingPercent = /^\s*[+−-]?\s*\d(?:[\d.,٫٬'’ ]*\d)?\s*[%٪]\s*/u;
  const combatWords = /атак|урон|защит|показател|бонус|\b(?:attack|defense|damage|bonus)\b|ضرر|دفاع|هجوم|攻[擊击撃]|[傷伤]害|防[禦御]|tấn công|sát thương|ataque|daño|dano|danni|difesa/iu;

  function readReport(raw) {
    const text = inputText(raw);
    const leading = text.match(leadingPercent);
    if (leading && /\p{L}/u.test(text.slice(leading[0].length))) {
      return {text,query:normalize(text.slice(leading[0].length)),unit:'percent'};
    }
    const value = text.match(suffix);
    if (!value || !/\p{L}/u.test(text.slice(0,value.index))) return {text, query:normalize(text)};
    let name = text.slice(0,value.index).trim();
    const percent = value[2] || prefixPercent.test(name);
    if (percent) name = name.replace(prefixPercent,'');
    return {text, query:normalize(name), unit:percent?'percent':'absolute'};
  }

  function build(data) {
    const aliases = new Map();
    const sections = ['plane','titan','island','decorations','artifacts','biolab','tech','officer','commander'];
    for (const [id, stat] of Object.entries(data.stats)) {
      for (const label of Object.values(stat.labels).flat()) {
        const term = normalize(label);
        if (!term) continue;
        if (!aliases.has(term)) aliases.set(term,new Set());
        aliases.get(term).add(id);
      }
    }
    return {data,aliases,sections};
  }

  const possibleReports = new Map([[normalize('Бонус к атаке войск'),'50462916']]);

  function resolve(index, raw, mode) {
    const report = readReport(raw);
    const {stats} = index.data;
    const exact = index.aliases.get(normalize(report.text));
    const byId = Object.hasOwn(stats,report.text) ? [report.text] : null;
    const ids = byId || [...(exact || index.aliases.get(report.query) || [])];
    const unit = exact || byId ? undefined : report.unit;
    if (!ids.length) {
      const possible = possibleReports.get(report.query);
      if (possible && (!unit || unit === stats[possible]?.unit)) return {state:'possible',id:possible};
      return (possible || unit==='percent' || unit==='absolute' && combatWords.test(report.query)) && !mode ? {state:'missing'} : null;
    }
    const matching = ids.filter(id => (!unit || stats[id].unit===unit) && (!mode || stats[id].scope===mode));
    if (!matching.length) return {state:mode?'missing':'unitMismatch'};
    if (matching.length>1) return {state:'ambiguous'};
    return {state:'match',id:matching[0],report:!!unit};
  }

  function label(stat,lang) {
    return (stat.labels[lang] || stat.labels.en || stat.labels.ru || [])[0] || '';
  }

  function formatLevel(lang) {
    return new Intl.NumberFormat(lang==='zh'?'zh-TW':lang,{maximumFractionDigits:3});
  }

  function gateText(index, gate, lang, s, number) {
    const [kind,value,extra,parts] = gate;
    const lookup = index.data.lookup;
    const n = number.format;
    switch (kind) {
      case 'level': case 'node': return s[kind]+' '+n(value);
      case 'stars': return n(value)+'★';
      case 'setStars': return s.setStars+' '+n(value)+'★';
      case 'setLevel': return s.setLevel+' · '+s.level+' '+n(value);
      case 'artifact': return value===0?s.activation:n(value)+'★'+(extra?' · '+n(extra)+'/'+n(parts):'');
      case 'gear': return (pick(lookup.officerGearLevel,lang)||s.level)+' '+n(value);
      case 'component': return pick(index.data.lookup.plane[extra],lang)+' · '+s.level+' '+n(value);
      case 'evolution': return (pick(lookup.planeStage,lang)||s.evolution)+' '+n(value)+' · '+n(extra);
      case 'trust': return s.potential+' '+n(value)+(extra?' · '+s.trust+' '+n(extra):'');
      case 'research': {
        const needs = extra.map(([id,level])=>[pick(lookup.technology[id],lang),level]);
        for (const [id,level] of parts) {
          const building = id===16842759?'academy':id===16842780?'garage':'building';
          needs.push([pick(lookup.technologyLabels[building],lang),level]);
        }
        return [s.level+' '+n(value),...needs.filter(([name])=>name).map(([name,level])=>
          name+' '+n(level))].join(' · ');
      }
      case 'allianceLevel': return s.level+' '+n(value)+' · '+
        (pick(lookup.technologyLabels.allianceThreshold,lang)||s.alliance)+' '+n(extra);
      case 'slots': return s.slots+' '+n(value)+'★';
      default: return s[kind] || '';
    }
  }

  function result(index, match, lang, valid = () => true) {
    if (!match) return null;
    const s = words[lang] || words.en;
    if (match.state==='possible') return {
      title:s.possible+' · '+label(index.data.stats[match.id],lang), note:s.unverified, rows:[]
    };
    if (match.state!=='match') return {note:s[match.state],rows:[]};
    const stat = index.data.stats[match.id];
    const title = label(stat,lang);
    const number = formatLevel(lang);
    const percent = new Intl.NumberFormat(lang==='zh'?'zh-TW':lang,{style:'percent',maximumFractionDigits:3});
    const format = stat.unit==='percent' ? value=>percent.format(value/100) : number.format;
    const rows = stat.sources.flatMap(source => {
      const target = index.data.targets[source.target];
      if (!valid(target.k)) return [];
      const { gate, scope, first, last } = source;
      const name = target.titleKind==='gene' ? s.node+' '+number.format(gate[1]) :
        target.titleKind==='extra' ? s.extra : pick(index.data.titles[target.title],lang);
      if (!name) return [];
      const amounts = first === undefined ? '' : format(first)+(last===undefined?'':' → '+format(last));
      const description = [s[scope], target.titleKind==='gene' ? '' : gateText(index,gate,lang,s,number), amounts]
        .filter(Boolean).join(' · ');
      const option = target.titleKind==='gene' ?
        {...target.option,mode:{...target.option.mode,heading:name,label:title,value:amounts}} : target.option;
      return [{k:target.k, option, title:[name,target.owner].filter(Boolean).join(' · '), description}];
    }).sort((a,b)=>index.sections.indexOf(a.k)-index.sections.indexOf(b.k));
    const note = [pick(stat.meaning,lang),stat.unit==='absolute' ? s.absolute : '',match.report ? s.total : '',!rows.length ? s.noSources : '']
      .filter(Boolean).join(' · ');
    return {title,note,rows};
  }

  return {build,resolve,result,readReport,words};
})();

if (typeof module !== 'undefined') module.exports = AOZCombatSearch;
