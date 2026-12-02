/* The Details screen dictionary is independent of the app's display language. */
const CityImportDetails = (() => {
  'use strict';
  // Shared language profiles are used by both screenshot and video import.
  // New scripts or numeric conventions belong in a named adapter, not a second OCR pipeline.
  const profiles = Object.freeze(Object.fromEntries(Object.entries({
    ru: {name: 'Русский', model: 'rus', units: ['ч', 'сек.'], commaGrouping: true, repairSeconds: true,
      reviewComma: true, screenshotRecovery: 'green-percent', discovery: [0, 1]},
    en: {name: 'English', model: 'eng', units: ['h', 's'], commaGrouping: true},
    es: {name: 'Español', model: 'spa', units: ['h', 's']},
    vi: {name: 'Tiếng Việt', model: 'vie', units: ['giờ', 'giây'], discovery: [3, 3]},
    ar: {name: 'العربية', model: 'ara', units: ['ساعة', 'ث'], direction: 'rtl',
      numericAdapter: 'arabic-mirrored', parallelAllowed: false, discovery: [1, 2]},
    zh: {name: '繁體中文', model: 'chi_tra', units: ['小時', '秒'], commaGrouping: true, videoRowRecovery: 'separated-columns', discovery: [2, 0]},
    hr: {name: 'Hrvatski', model: 'hrv', units: ['h', 's']},
    it: {name: 'Italiano', model: 'ita', units: ['h', 's']},
    pt: {name: 'Português', model: 'por', units: ['h', 's']}
  }).map(([lang, p]) => [lang, Object.freeze({direction: 'ltr', parallelAllowed: true, ...p,
    units: Object.freeze(p.units), ...(p.discovery ? {discovery: Object.freeze(p.discovery)} : {})})])));
  const languages = Object.freeze(Object.keys(profiles));
  const profile = lang => Object.prototype.hasOwnProperty.call(profiles, lang) ? profiles[lang] : undefined;
  const model = Object.freeze(Object.fromEntries(languages.map(lang => [lang, profile(lang).model])));
  function modelsFor(lang) {
    const code = profile(lang)?.model || 'eng';
    return code === 'eng' ? ['eng'] : [code, 'eng'];
  }
  function discoveryLanguages(game) {
    const rank = game === 'v3' ? 1 : 0;
    return languages.filter(lang => profile(lang).discovery).sort((a,b) => profile(a).discovery[rank] - profile(b).discovery[rank]);
  }
  const words = line => {
    const labels = line.split('|');
    if (labels.length !== languages.length || labels.some(label => !label.trim())) throw new Error('city-details-locale');
    return Object.fromEntries(labels.map((label, i) => [languages[i], label]));
  };
  const title = words('Подробности|Details|Detalles|Chi tiết|التفاصيل|詳情|Detalji|Dettagli|Detalhes');
  const sections = {
    military: words('Военное дело|Military|Militar|Quân sự|الشؤون العسكرية|軍事|Vojska|Militare|Militar'),
    resources: words('Ресурсы|Resources|Recursos|Tài nguyên|الموارد|資源|Resursi|Risorse|Recursos'),
    development: words('Развитие|Development|Desarrollo|Phát triển|التطوير|發展|Razvoj|Sviluppo|Desenvolvimento')
  };
  const stats = [];
  let section = 'military';
  function add(id, unit, line) {
    const labels = words(line);
    if (languages.some(lang => !labels[lang])) throw new Error('city-details-locale');
    stats.push({id, unit, section, labels});
  }
  add('march.count', 'split', 'Автоколонна|Fleet|Convoyes|Đoàn hành quân|طوابير المسير|車隊|Kolone|Convogli|Comboios');
  add('march.capacity', 'split', 'Лимит походных единиц|Fleet troop limit|Límite de tropas en marcha|Giới hạn quân hành quân|حد قوات المسير|出征部隊上限|Ograničenje broja postrojbi u pohodu|Limite truppe in marcia|Limite de tropas em marcha');
  add('march.crossServerCapacity', 'integer', 'Расширение отряда при кросс-серверной битве|Cross-server troop expansion|Expansión de tropas en batalla entre servidores|Mở rộng quân trong trận liên máy chủ|توسعة القوات في معارك الخوادم|跨服戰部隊擴容|Proširenje postrojbi u međuposlužiteljskoj borbi|Espansione truppe in battaglia tra server|Expansão de tropas em batalha entre servidores');
  add('march.speed', 'percent', 'Скорость похода|March speed|Velocidad de marcha|Tốc độ hành quân|سرعة المسير|行軍速度|Brzina pohoda|Velocità di marcia|Velocidade de marcha');
  add('training.speed', 'percent', 'Ускорение вербовки|Recruitment speed|Velocidad de reclutamiento|Tốc độ tuyển quân|سرعة التجنيد|招募速度|Brzina novačenja|Velocità di reclutamento|Velocidade de recrutamento');
  const ranges = {
    melee: words('ближнем|melee|cuerpo a cuerpo|cận chiến|قريبة المدى|近程|bliske borbe|corpo a corpo|curto alcance'),
    mid: words('среднем|mid-range|alcance medio|tầm trung|متوسطة المدى|中程|srednjeg dometa|medio raggio|médio alcance'),
    long: words('дальнем|long-range|largo alcance|tầm xa|بعيدة المدى|遠程|dugog dometa|lungo raggio|longo alcance')
  };
  const genitive = {melee: 'ближнего', mid: 'среднего', long: 'дальнего'};
  const plural = {melee: 'ближних', mid: 'средних', long: 'дальних'};
  const attacks = {
    attack: words('Атака|attack|Ataque|Tấn công|هجوم|攻擊|Napad|Attacco|Ataque'),
    defense: words('Защита|defense|Defensa|Phòng thủ|دفاع|防禦|Obrana|Difesa|Defesa'),
    hp: words('Здоровье|HP|Salud|Máu|صحة|生命|Zdravlje|Salute|Vida')
  };
  function grouped(range, templates, action) {
    const t = words(templates);
    return languages.map(lang => t[lang]
      .replace('{r}', ranges[range]?.[lang] || '')
      .replace('{g}', genitive[range] || '')
      .replace('{p}', plural[range] || '')
      .replace('{a}', attacks[action]?.[lang] || '')).join('|');
  }
  for (const range of Object.keys(ranges)) for (const action of Object.keys(attacks)) {
    add(`troop.${range}.${action}`, 'percent', grouped(range, '{a} в {r} бою|{r} {a}|{a} de {r}|{a} {r}|{a} القوات {r}|{r}{a}|{a} postrojbi {r}|{a} a {r}|{a} de {r}', action));
  }
  for (const range of ['long', 'mid', 'melee']) {
    add(`damage.${range}.increase`, 'percent', grouped(range, 'Повышение урона бойцам {g} боя|{r} troop damage increase|Aumento de daño de tropas de {r}|Tăng sát thương quân {r}|زيادة ضرر القوات {r}|{r}部隊傷害增加|Povećanje štete postrojbi {r}|Aumento danni delle truppe a {r}|Aumento de dano de tropas de {r}'));
  }
  for (const range of ['long', 'mid', 'melee']) {
    add(`damage.${range}.receivedReduction`, 'percent', grouped(range, 'Снижение урона, получаемого от {p} атак|Damage reduction from {r} attacks|Reducción de daño recibido de ataques de {r}|Giảm sát thương từ đòn đánh {r}|خفض الضرر من هجمات القوات {r}|受到{r}攻擊傷害減少|Smanjenje primljene štete od napada {r}|Riduzione danni subiti da attacchi a {r}|Redução de dano recebido de ataques de {r}'));
  }
  add('biochemical.trainingSpeed', 'percent', 'Ускорение вербовки биозомби|Biochemical Zombie recruitment speed|Velocidad de reclutamiento de zombis bioquímicos|Tốc độ tuyển Zombie sinh hóa|سرعة تجنيد الزومبي الحيوي|生化殭屍招募速度|Brzina novačenja biokemijskih zombija|Velocità di reclutamento degli zombi biochimici|Velocidade de recrutamento de zumbis bioquímicos');
  add('biochemical.gatherSpeed', 'percent', 'Повышение эффективности сбора биоматериалов|Biochemical material gathering efficiency|Eficiencia de recolección de biomateriales|Hiệu suất thu thập vật liệu sinh hóa|كفاءة جمع المواد الحيوية|生化材料採集效率|Učinkovitost prikupljanja bioloških materijala|Efficienza di raccolta dei biomateriali|Eficiência de coleta de biomateriais');
  for (const [action, ru] of [['attack', 'атаки'], ['hp', 'здоровья'], ['defense', 'защиты']]) {
    add(`biochemical.${action}`, 'percent', grouped(null, `Увеличение ${ru} биозомби|Biochemical Zombie {a} increase|Aumento de {a} de zombis bioquímicos|Tăng {a} Zombie sinh hóa|زيادة {a} الزومبي الحيوي|生化殭屍{a}增加|Povećanje vrijednosti „{a}” biokemijskih zombija|Aumento {a} degli zombi biochimici|Aumento de {a} de zumbis bioquímicos`, action));
  }
  add('biochemical.gatherCapacity', 'integer', 'Повышение лимита сбора биоматериалов|Biochemical material gathering limit increase|Aumento del límite de recolección de biomateriales|Tăng giới hạn thu thập vật liệu sinh hóa|زيادة حد جمع المواد الحيوية|生化材料採集上限提高|Povećanje ograničenja prikupljanja bioloških materijala|Aumento del limite di raccolta dei biomateriali|Aumento do limite de coleta de biomateriais');
  add('biochemical.trainingCapacity', 'integer', 'Увеличение лимита вербовки биозомби|Biochemical Zombie recruitment limit increase|Aumento del límite de reclutamiento de zombis bioquímicos|Tăng giới hạn tuyển Zombie sinh hóa|زيادة حد تجنيد الزومبي الحيوي|生化殭屍招募上限提高|Povećanje ograničenja novačenja biokemijskih zombija|Aumento del limite di reclutamento degli zombi biochimici|Aumento do limite de recrutamento de zumbis bioquímicos');
  add('biochemical.marchCapacity', 'integer', 'Увеличение лимита отправляемых биозомби|Biochemical Zombie dispatch limit increase|Aumento del límite de envío de zombis bioquímicos|Tăng giới hạn điều động Zombie sinh hóa|زيادة حد إرسال الزومبي الحيوي|生化殭屍出征上限提高|Povećanje broja biokemijskih zombija za pohod|Aumento del limite di invio degli zombi biochimici|Aumento do limite de envio de zumbis bioquímicos');
  add('biochemical.capacity', 'integer', 'Увеличение лимита биозомби|Biochemical Zombie limit increase|Aumento del límite de zombis bioquímicos|Tăng giới hạn Zombie sinh hóa|زيادة حد الزومبي الحيوي|生化殭屍上限提高|Povećanje ograničenja biokemijskih zombija|Aumento del limite di zombi biochimici|Aumento do limite de zumbis bioquímicos');
  add('troop.block', 'ratio', 'Блокировка всех войск|All troops block|Bloqueo de todas las tropas|Đỡ đòn toàn quân|صد جميع القوات|全體部隊格擋|Blokiranje svih postrojbi|Blocco di tutte le truppe|Bloqueio de todas as tropas');
  add('troop.jamResistance', 'ratio', 'Сопротивление всех войск помехам|All troops interference resistance|Resistencia a interferencias de todas las tropas|Kháng nhiễu toàn quân|مقاومة التشويش لجميع القوات|全體部隊干擾抗性|Otpornost svih postrojbi na ometanje|Resistenza alle interferenze di tutte le truppe|Resistência à interferência de todas as tropas');
  add('troop.ignitionResistance', 'ratio', 'Сопротивление всех войск возгоранию|All troops ignition resistance|Resistencia al incendio de todas las tropas|Kháng cháy toàn quân|مقاومة الاشتعال لجميع القوات|全體部隊點燃抗性|Otpornost svih postrojbi na zapaljenje|Resistenza all’incendio di tutte le truppe|Resistência à ignição de todas as tropas');
  for (const range of Object.keys(ranges)) for (const action of Object.keys(attacks)) {
    add(`crossServer.${range}.${action}`, 'percent', grouped(range, '{a} в {r} бою в кросс-серверной битве|Cross-server {r} {a}|{a} de {r} en batalla entre servidores|{a} {r} trong trận liên máy chủ|{a} القوات {r} في معارك الخوادم|跨服戰{r}{a}|{a} postrojbi {r} u međuposlužiteljskoj borbi|{a} a {r} in battaglia tra server|{a} de {r} em batalha entre servidores', action));
  }
  for (const action of Object.keys(attacks)) {
    add(`crossServer.biochemical.${action}`, 'percent', grouped(null, '{a} биозомби при Кросс-серверной войне|Cross-server Biochemical Zombie {a}|{a} de zombis bioquímicos en guerra entre servidores|{a} Zombie sinh hóa trong trận liên máy chủ|{a} الزومبي الحيوي في حرب الخوادم|跨服戰生化殭屍{a}|{a} biokemijskih zombija u međuposlužiteljskom ratu|{a} degli zombi biochimici in guerra tra server|{a} de zumbis bioquímicos na guerra entre servidores', action));
  }
  const effects = [
    ['attackAgainst', 'Повышение атаки против {g} боя|Attack increase against {r} troops|Aumento de ataque contra tropas de {r}|Tăng tấn công lên quân {r}|زيادة الهجوم ضد القوات {r}|對{r}部隊攻擊增加|Povećanje napada protiv postrojbi {r}|Aumento attacco contro truppe a {r}|Aumento de ataque contra tropas de {r}',
      'Повышение атаки против биозомби|Attack increase against Biochemical Zombies|Aumento de ataque contra zombis bioquímicos|Tăng tấn công lên Zombie sinh hóa|زيادة الهجوم ضد الزومبي الحيوي|對生化殭屍攻擊增加|Povećanje napada protiv biokemijskih zombija|Aumento attacco contro zombi biochimici|Aumento de ataque contra zumbis bioquímicos'],
    ['defenseAgainst', 'Повышена защита против {g} боя|Defense increase against {r} troops|Aumento de defensa contra tropas de {r}|Tăng phòng thủ trước quân {r}|زيادة الدفاع ضد القوات {r}|對{r}部隊防禦增加|Povećanje obrane protiv postrojbi {r}|Aumento difesa contro truppe a {r}|Aumento de defesa contra tropas de {r}',
      'Повышена защита против войска биозомби|Defense increase against Biochemical Zombies|Aumento de defensa contra zombis bioquímicos|Tăng phòng thủ trước Zombie sinh hóa|زيادة الدفاع ضد الزومبي الحيوي|對生化殭屍防禦增加|Povećanje obrane protiv biokemijskih zombija|Aumento difesa contro zombi biochimici|Aumento de defesa contra zumbis bioquímicos'],
    ['enemyAttackReduction', 'Понижение атаки врага в {r} бою|Enemy {r} attack reduction|Reducción de ataque enemigo de {r}|Giảm tấn công của địch {r}|خفض هجوم العدو {r}|敵方{r}攻擊降低|Smanjenje neprijateljskog napada {r}|Riduzione attacco nemico a {r}|Redução de ataque inimigo de {r}',
      'Понижение атаки биозомби врага|Enemy Biochemical Zombie attack reduction|Reducción de ataque de zombis bioquímicos enemigos|Giảm tấn công của Zombie sinh hóa địch|خفض هجوم زومبي العدو الحيوي|敵方生化殭屍攻擊降低|Smanjenje napada neprijateljskih biokemijskih zombija|Riduzione attacco degli zombi biochimici nemici|Redução de ataque de zumbis bioquímicos inimigos'],
    ['enemyDefenseReduction', 'Понижение защиты врага в {r} бою|Enemy {r} defense reduction|Reducción de defensa enemiga de {r}|Giảm phòng thủ của địch {r}|خفض دفاع العدو {r}|敵方{r}防禦降低|Smanjenje neprijateljske obrane {r}|Riduzione difesa nemica a {r}|Redução de defesa inimiga de {r}',
      'Понижена защита войска биозомби врага|Enemy Biochemical Zombie defense reduction|Reducción de defensa de zombis bioquímicos enemigos|Giảm phòng thủ của Zombie sinh hóa địch|خفض دفاع زومبي العدو الحيوي|敵方生化殭屍防禦降低|Smanjenje obrane neprijateljskih biokemijskih zombija|Riduzione difesa degli zombi biochimici nemici|Redução de defesa de zumbis bioquímicos inimigos']
  ];
  for (const [id, template, zombie] of effects) {
    for (const range of Object.keys(ranges)) add(`troop.${range}.${id}`, 'percent', grouped(range, template));
    add(`biochemical.${id}`, 'percent', zombie);
  }
  add('damage.titan.receivedReduction', 'percent', 'Уменьшение получаемого урона от Титанов|Titan damage taken reduction|Reducción de daño recibido de titanes|Giảm sát thương nhận từ Titan|خفض الضرر المتلقى من الجبابرة|受到泰坦傷害減少|Smanjenje primljene štete od Titana|Riduzione danni subiti dai Titani|Redução de dano recebido de Titãs');
  add('damage.aircraft.receivedReduction', 'percent', 'Снижение урона, получаемого от истребителя|Warplane damage taken reduction|Reducción de daño recibido de aviones|Giảm sát thương nhận từ máy bay chiến đấu|خفض الضرر المتلقى من الطائرة المقاتلة|受到戰機傷害減少|Smanjenje primljene štete od borbenog aviona|Riduzione danni subiti dai caccia|Redução de dano recebido de aviões de combate');
  add('damage.titan.increase', 'percent', 'Повышение урона против Титанов|Damage increase against Titans|Aumento de daño contra titanes|Tăng sát thương lên Titan|زيادة الضرر ضد الجبابرة|對泰坦傷害增加|Povećanje štete protiv Titana|Aumento danni contro i Titani|Aumento de dano contra Titãs');
  const resolutions = {
    steadfastness: words('Непоколебимость|Steadfastness|Firmeza|Kiên định|الثبات|堅定|Postojanost|Fermezza|Firmeza'),
    tenacity: words('Упорство|Tenacity|Tenacidad|Bền bỉ|المثابرة|韌性|Ustrajnost|Tenacia|Tenacidade')
  };
  const bonuses = {
    increase: words('увеличивает урон всех бойцов|all troop damage increase|aumenta el daño de todas las tropas|tăng sát thương của toàn quân|زيادة ضرر جميع القوات|全體部隊傷害增加|povećava štetu svih postrojbi|aumenta i danni di tutte le truppe|aumenta o dano de todas as tropas'),
    receivedReduction: words('снижает урон, получаемый всеми бойцами|all troop damage taken reduction|reduce el daño recibido por todas las tropas|giảm sát thương nhận vào của toàn quân|خفض الضرر المتلقى لجميع القوات|全體部隊受到傷害減少|smanjuje štetu koju primaju sve postrojbe|riduce i danni subiti da tutte le truppe|reduz o dano recebido por todas as tropas'),
    titanReduction: words('снижает урон, получаемый от титанов|damage taken from Titans reduction|reduce el daño recibido de titanes|giảm sát thương nhận từ Titan|خفض الضرر المتلقى من الجبابرة|受到泰坦傷害減少|smanjuje štetu primljenu od Titana|riduce i danni subiti dai Titani|reduz o dano recebido de Titãs')
  };
  for (const [key, header] of Object.entries(resolutions)) for (const [effect, labels] of Object.entries(bonuses)) {
    add(`${key}.${effect}`, 'ratio', languages.map(lang => header[lang] + ': ' + labels[lang]).join('|'));
  }
  section = 'resources';
  const resources = {
    oil: words('нефти|oil|petróleo|dầu|النفط|石油|nafte|petrolio|petróleo'),
    steel: words('железа|steel|acero|thép|الفولاذ|鋼鐵|čelika|acciaio|aço'),
    mineral: words('РЗЭ|mineral|minerales|khoáng sản|المعادن|礦物|minerala|minerali|minérios'),
    food: words('провизии|food|comida|lương thực|الطعام|糧食|hrane|cibo|alimentos'),
    gold: words('золота|gold|oro|vàng|الذهب|金幣|zlata|oro|ouro')
  };
  function resource(id, unit, resource, labels) {
    const t = words(labels);
    add(id, unit, languages.map(lang => t[lang].replace('{r}', resources[resource][lang])).join('|'));
  }
  for (const key of ['oil', 'steel', 'mineral', 'food']) {
    resource(`production.${key}`, 'hourly', key, 'Производство {r}|{r} production|Producción de {r}|Sản lượng {r}|إنتاج {r}|{r}產量|Proizvodnja {r}|Produzione di {r}|Produção de {r}');
  }
  for (const key of ['food', 'oil', 'steel', 'mineral', 'gold']) {
    resource(`gathering.${key}`, 'percent', key, 'Бонус добычи {r}|{r} gathering bonus|Bonificación de recolección de {r}|Thưởng thu thập {r}|مكافأة جمع {r}|{r}採集加成|Bonus prikupljanja {r}|Bonus di raccolta di {r}|Bônus de coleta de {r}');
  }
  section = 'development';
  add('construction.speed', 'percent', 'Дополнительное ускорение строительства|Additional construction speed|Velocidad adicional de construcción|Tốc độ xây dựng bổ sung|سرعة بناء إضافية|額外建造速度|Dodatna brzina gradnje|Velocità di costruzione aggiuntiva|Velocidade adicional de construção');
  add('research.speed', 'percent', 'Исследование технологий|Technology research|Investigación tecnológica|Nghiên cứu công nghệ|بحث التكنولوجيا|科技研究|Istraživanje tehnologije|Ricerca tecnologica|Pesquisa tecnológica');
  add('march.load', 'percent', 'Повышение тоннажа|Troop load increase|Aumento de carga de tropas|Tăng tải trọng quân|زيادة حمولة القوات|部隊載重提高|Povećanje nosivosti postrojbi|Aumento capacità di carico|Aumento de carga das tropas');
  add('march.zombieSpeed', 'percent', 'Скорость похода на зомби|March speed against zombies|Velocidad de marcha contra zombis|Tốc độ hành quân đánh Zombie|سرعة المسير ضد الزومبي|攻擊殭屍行軍速度|Brzina pohoda protiv zombija|Velocità di marcia contro gli zombi|Velocidade de marcha contra zumbis');
  add('mobility.recovery', 'interval', 'Восстановление мобильности|Mobility recovery|Recuperación de movilidad|Hồi phục cơ động|استعادة القدرة على الحركة|機動力恢復|Oporavak mobilnosti|Recupero mobilità|Recuperação de mobilidade');
  add('hospital.healingSpeed', 'percent', 'Скорость лечения|Healing speed|Velocidad de curación|Tốc độ chữa trị|سرعة العلاج|治療速度|Brzina liječenja|Velocità di cura|Velocidade de cura');
  add('hospital.capacity', 'split', 'Повышение лимита раненых единиц|Wounded troop limit increase|Aumento del límite de tropas heridas|Tăng giới hạn quân bị thương|زيادة حد القوات الجريحة|傷兵上限提高|Povećanje ograničenja broja ranjenih postrojbi|Aumento limite truppe ferite|Aumento do limite de tropas feridas');
  const aliases = {
    'march.count': {en: ['March queues', 'Fleets', 'Fleet count']},
    'march.capacity': {en: ['Fleet units limit', 'March size', 'Max fleet size', 'Troop limit']},
    'march.crossServerCapacity': {en: ['Fleet expansion in cross-server battles']},
    'march.speed': {en: ['Fleet speed', 'Marching speed']},
    'training.speed': {en: ['Recruiting speed', 'Training speed']},
    'production.mineral': {ru: ['Производство P33', 'Производство P39'], en: ['Rare earth production', 'Minerals production']},
    'gathering.mineral': {ru: ['Бонус добычи P33', 'Бонус добычи P39'], en: ['Rare earth gathering bonus', 'Minerals gathering bonus']},
    'production.steel': {en: ['Iron production']},
    'gathering.steel': {en: ['Iron gathering bonus']},
    'hospital.capacity': {en: ['Wounded units limit increase', 'Hospital capacity']},
    'research.speed': {en: ['Research speed', 'Technology research speed']},
    'construction.speed': {en: ['Construction speed bonus', 'Construction speed increase']}
  };
  // Alternate in-game Arabic labels share the existing stable stat IDs.
  for (const [id, label] of Object.entries({
    "march.capacity": "حد وحدات أسطول القوات",
    "march.crossServerCapacity": "توسيع الجيش في الحرب العابرة للعوالم",
    "march.speed": "سرعة المسيرة",
    "training.speed": "تسريع تجنيد الجنود",
    "biochemical.gatherSpeed": "رفع كفاءة تجميع المواد الحيوية",
    "biochemical.gatherCapacity": "رفع الحد الأقصى لتجميع المواد الحيوية",
    "biochemical.trainingCapacity": "زيادة سعة تجنيد وحدات الزومبي الحيوية",
    "biochemical.marchCapacity": "زيادة سعة حملات وحدات الزومبي الحيوية",
    "production.steel": "إنتاج الحديد",
    "production.food": "إنتاج الغذاء",
    "gathering.food": "زيادة جمع الغذاء",
    "gathering.oil": "زيادة جمع النفط",
    "gathering.steel": "زيادة جمع الحديد",
    "gathering.mineral": "زيادة جمع المعادن",
    "gathering.gold": "زيادة جمع الذهب",
    "construction.speed": "زيادة سرعة البناء",
    "research.speed": "بحث التقنيات",
    "march.load": "الحمولة",
    "march.zombieSpeed": "سرعة مسيرة مهاجمة الوحوش",
    "mobility.recovery": "استعادة قوة التنقل",
    "hospital.capacity": "زيادة الحد الأقصى للوحدات الجرحى",
    "troop.melee.attack": "هجوم المدى القريب",
    "troop.melee.defense": "دفاع المدى القريب",
    "troop.melee.hp": "صحة المدى القريب",
    "damage.melee.increase": "زيادة الضرر ضد قوات المدى القريب",
    "damage.melee.receivedReduction": "تقليل الضرر المتلقى من قوات المدى القريب",
    "troop.mid.attack": "هجوم المدى المتوسط",
    "troop.mid.defense": "دفاع المدى المتوسط",
    "troop.mid.hp": "صحة المدى المتوسط",
    "damage.mid.increase": "زيادة الضرر ضد قوات المدى المتوسط",
    "damage.mid.receivedReduction": "تقليل الضرر المتلقى من قوات المدى المتوسط",
    "troop.long.attack": "هجوم المدى البعيد",
    "troop.long.defense": "دفاع المدى البعيد",
    "troop.long.hp": "صحة المدى البعيد",
    "damage.long.increase": "زيادة الضرر ضد قوات المدى البعيد",
    "damage.long.receivedReduction": "تقليل الضرر المتلقى من قوات المدى البعيد"
  })) {
    if (!stats.some(stat => stat.id === id)) throw new Error('city-details-alias');
    aliases[id] = {...aliases[id], ar: [...(aliases[id]?.ar || []), label]};
  }
  // Additional labels verified on the Arabic Details screen; keep existing labels and IDs.
  for (const [id, label] of Object.entries({
    "march.count": "طابور المركبات",
    "biochemical.trainingSpeed": "زيادة سرعة تجنيد الزومبي الحيوي",
    "biochemical.attack": "زيادة هجوم الزومبي الحيوي",
    "biochemical.hp": "زيادة صحة الزومبي الحيوي",
    "biochemical.defense": "زيادة دفاع الزومبي الحيوي",
    "biochemical.capacity": "زيادة سعة إمتلاك وحدات الزومبي الحيوية",
    "troop.block": "صد كل الجنود",
    "troop.jamResistance": "مقاومة التشويش لجميع الجنود",
    "troop.ignitionResistance": "مقاومة إخفاق الرماية لجميع الجنود",
    "biochemical.attackAgainst": "زيادة الهجوم ضد الزومبي",
    "biochemical.defenseAgainst": "زيادة الدفاع ضد الزومبي الحيوي",
    "biochemical.enemyAttackReduction": "خفض هجوم زومبي العدو",
    "biochemical.enemyDefenseReduction": "خفض دفاع الزومبي الحيوي للعدو",
    "damage.titan.receivedReduction": "خفض الضرر المتلقى من العمالقة",
    "damage.aircraft.receivedReduction": "خفض الضرر المتلقى من الطائرة الحربية",
    "damage.titan.increase": "زيادة الضرر ضد العمالقة",
    "march.load": "زيادة الحمولة",
    "hospital.capacity": "زيادة الحد الأقصى لوحدات الجرحى",
    "crossServer.melee.attack": "هجوم المدى القريب للحرب العابرة للعوالم",
    "crossServer.melee.defense": "دفاع المدى القريب للحرب العابرة للعوالم",
    "crossServer.melee.hp": "صحة المدى القريب للحرب العابرة للعوالم",
    "troop.melee.attackAgainst": "زيادة الهجوم ضد المدى القريب",
    "troop.melee.defenseAgainst": "زيادة الدفاع ضد المدى القريب",
    "troop.melee.enemyAttackReduction": "خفض هجوم المدى القريب للعدو",
    "troop.melee.enemyDefenseReduction": "خفض دفاع المدى القريب للعدو",
    "crossServer.mid.attack": "هجوم المدى المتوسط للحرب العابرة للعوالم",
    "crossServer.mid.defense": "دفاع المدى المتوسط للحرب العابرة للعوالم",
    "crossServer.mid.hp": "صحة المدى المتوسط للحرب العابرة للعوالم",
    "troop.mid.attackAgainst": "زيادة الهجوم ضد المدى المتوسط",
    "troop.mid.defenseAgainst": "زيادة الدفاع ضد المدى المتوسط",
    "troop.mid.enemyAttackReduction": "خفض هجوم المدى المتوسط للعدو",
    "troop.mid.enemyDefenseReduction": "خفض دفاع المدى المتوسط للعدو",
    "crossServer.long.attack": "هجوم المدى البعيد للحرب العابرة للعوالم",
    "crossServer.long.defense": "دفاع المدى البعيد للحرب العابرة للعوالم",
    "crossServer.long.hp": "صحة المدى البعيد للحرب العابرة للعوالم",
    "troop.long.attackAgainst": "زيادة الهجوم ضد المدى البعيد",
    "troop.long.defenseAgainst": "زيادة الدفاع ضد المدى البعيد",
    "troop.long.enemyAttackReduction": "خفض هجوم المدى البعيد للعدو",
    "troop.long.enemyDefenseReduction": "خفض دفاع المدى البعيد للعدو",
    "crossServer.biochemical.attack": "هجوم الزومبي الحيوي في الحرب العابرة للعوالم",
    "crossServer.biochemical.defense": "دفاع الزومبي الحيوي في الحرب العابرة للعوالم",
    "crossServer.biochemical.hp": "صحة الزومبي الحيوي في الحرب العابرة للعوالم",
    "steadfastness.increase": "زيادة ضرر كل الجنود الصامدة",
    "steadfastness.receivedReduction": "خفض الضرر الذي يتلقاه كل الجنود الصامدة",
    "steadfastness.titanReduction": "خفض الضرر الذي يتلقاه الجنود الصامدة من العمالقة",
    "tenacity.increase": "زيادة ضرر كل الجنود المثابرة",
    "tenacity.receivedReduction": "خفض الضرر الذي يتلقاه كل الجنود المثابرة",
    "tenacity.titanReduction": "خفض الضرر الذي يتلقاه الجنود المثابرة من العمالقة"
  })) {
    if (!stats.some(stat => stat.id === id)) throw new Error('city-details-alias');
    aliases[id] = {...aliases[id], ar: [...new Set([...(aliases[id]?.ar || []), label])]};
  }
  return Object.freeze({id: 'details', title, sections, stats, aliases, languages, model, profiles, profile, modelsFor, discoveryLanguages});
})();
if (typeof module !== 'undefined' && module.exports) module.exports = CityImportDetails;
