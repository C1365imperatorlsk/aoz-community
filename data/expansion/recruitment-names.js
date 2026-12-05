/* Localized troop type labels, shared by recruitment and city goals. */
'use strict';
globalThis.AOZRecruitmentLabel=(()=>{
 const types='infantry gunner rocket sniper tank cannon shredder biker stormTrooper shielder armored empCannon biochemicalZombie'.split(' ');
 const rows={
  "ru":"Пехота|Пулемётчик|Ракетчик|Снайпер|Танк|Пушка|Шреддер|Байкер|Штурмовик|Щитоносец|Бронированный солдат|ЭМИ-пушка|Биохимический зомби",
  "es":"Infantería|Ametrallador|Lanzacohetes|Francotirador|Tanque|Cañón|Triturador|Motorista|Soldado de asalto|Escudero|Soldado blindado|Cañón PEM|Zombi bioquímico",
  "vi":"Bộ binh|Lính súng máy|Lính tên lửa|Lính bắn tỉa|Xe tăng|Pháo|Máy nghiền|Kỵ binh mô tô|Lính xung kích|Lính khiên|Lính giáp|Pháo EMP|Thây ma sinh hóa",
  "ar":"مشاة|رشاش|قاذف صواريخ|قناص|دبابة|مدفع|آلة تمزيق|راكب دراجة نارية|جندي اقتحام|حامل درع|جندي مدرع|مدفع كهرومغناطيسي|زومبي كيميائي حيوي",
  "zh":"步兵|機槍兵|火箭兵|狙擊手|坦克|加農炮|粉碎機|摩托車兵|突擊兵|盾兵|裝甲兵|電磁脈衝炮|生化殭屍",
  "zh-hans":"步兵|机枪兵|火箭兵|狙击手|坦克|加农炮|粉碎机|摩托车兵|突击兵|盾兵|装甲兵|电磁脉冲炮|生化僵尸",
  "hr":"Pješaštvo|Mitraljezac|Raketni strijelac|Snajperist|Tenk|Top|Drobilica|Motociklist|Jurišnik|Štitonoša|Oklopljeni vojnik|EMP top|Biokemijski zombi",
  "it":"Fanteria|Mitragliere|Lanciarazzi|Cecchino|Carro armato|Cannone|Trituratore|Motociclista|Soldato d’assalto|Portascudo|Soldato corazzato|Cannone EMP|Zombie biochimico",
  "pt":"Infantaria|Metralhador|Lança-foguetes|Atirador de elite|Tanque|Canhão|Triturador|Motociclista|Soldado de assalto|Porta-escudo|Soldado blindado|Canhão PEM|Zumbi bioquímico",
  "de":"Infanterie|MG-Schütze|Raketenschütze|Scharfschütze|Panzer|Kanone|Schredder|Motorradfahrer|Sturmsoldat|Schildträger|Gepanzerter Soldat|EMP-Kanone|Biochemischer Zombie",
  "nl":"Infanterie|Mitrailleurschutter|Raketschutter|Sluipschutter|Tank|Kanon|Versnipperaar|Motorrijder|Stormsoldaat|Schilddrager|Gepantserde soldaat|EMP-kanon|Biochemische zombie",
  "fr":"Infanterie|Mitrailleur|Lance-roquettes|Tireur d’élite|Char|Canon|Broyeur|Motard|Soldat d’assaut|Porte-bouclier|Soldat blindé|Canon IEM|Zombie biochimique",
  "ja":"歩兵|機関銃兵|ロケット兵|狙撃手|戦車|大砲|シュレッダー|バイク兵|突撃兵|盾兵|装甲兵|EMP砲|生化学ゾンビ",
  "ko":"보병|기관총병|로켓병|저격수|전차|대포|파쇄기|오토바이병|돌격병|방패병|장갑병|EMP 포|생화학 좀비",
  "th":"ทหารราบ|พลปืนกล|พลจรวด|พลซุ่มยิง|รถถัง|ปืนใหญ่|เครื่องบด|ทหารมอเตอร์ไซค์|ทหารจู่โจม|พลโล่|ทหารเกราะ|ปืน EMP|ซอมบี้ชีวเคมี",
  "tr":"Piyade|Makineli tüfekçi|Roketçi|Keskin nişancı|Tank|Top|Parçalayıcı|Motosikletli|Taarruz askeri|Kalkanlı asker|Zırhlı asker|EMP topu|Biyokimyasal zombi",
  "pl":"Piechota|Strzelec maszynowy|Strzelec rakietowy|Snajper|Czołg|Działo|Rozdrabniacz|Motocyklista|Szturmowiec|Tarczownik|Opancerzony żołnierz|Działo EMP|Biochemiczny zombie",
  "id":"Infanteri|Penembak senapan mesin|Peluncur roket|Penembak runduk|Tank|Meriam|Penghancur|Pasukan motor|Pasukan serbu|Pembawa perisai|Prajurit lapis baja|Meriam EMP|Zombi biokimia",
 };
 return (unit,locale)=>{
  const i=types.indexOf(unit?.type);
  return unit?.names?.[locale]||(i>=0?rows[locale]?.split('|')[i]:null)||unit?.names?.en||unit?.name||'';
 };
})();
