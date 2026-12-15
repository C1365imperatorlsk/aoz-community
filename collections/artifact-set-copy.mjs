// Each locale follows the same order as the catalog set definitions below.
const copy={
ru:[
'Звёзд у каждого артефакта','Атака, защита и здоровье войск','Снижение урона по войскам ближнего боя','Снижение атаки врага в среднем и дальнем бою','Здоровье и защита войск','Атака титанов и самолёта','Атака, защита и здоровье биозомби','Дополнительно в межсерверном бою','Лимит войск флота',
'Усиливает атаку, защиту и здоровье всех твоих войск.',
'Твои войска ближнего боя получают меньше урона. У противника снижается атака войск среднего и дальнего боя.',
'В боях с другими командирами турель каждые 2 секунды атакует самый многочисленный отряд противника. Урон зависит от числа твоих выживших бойцов.',
'Повышает здоровье и защиту всех твоих войск. В боях с командирами каждые 10 секунд наносит урон трём случайным вражеским отрядам. Урон зависит от числа твоих выживших бойцов. Нанорой выбирает цели со щитом в первую очередь и наносит им на 20% больше урона.',
'В первые 20 секунд боя повышает атаку обоих титанов и самолёта.',
'Повышает атаку, защиту и здоровье биозомби. В межсерверном бою бонус на 20% больше.',
'Увеличивает максимальное число войск во флоте.'],
en:[
'Stars on each artifact','Troop attack, defense and HP','Damage reduction for melee troops','Enemy mid- and long-range attack reduction','Troop HP and defense','Titan and warplane attack','Biochemical zombie attack, defense and HP','Extra in cross-nation battles','Fleet troop limit',
'Increases attack, defense and HP for all your troops.',
'Your melee troops take less damage. Enemy mid- and long-range troops have lower attack.',
'Against other commanders, the turret hits the largest enemy unit group every 2 seconds. Damage scales with your surviving troops.',
'Raises all your troops’ HP and defense. Against commanders, the swarm hits three random enemy groups every 10 seconds. Damage scales with your surviving troops. It prioritizes shielded targets and deals 20% more damage to them.',
'Raises both Titans’ and the warplane’s attack for the first 20 seconds of battle.',
'Raises biochemical zombies’ attack, defense and HP. The bonus is 20% stronger in cross-nation battles.',
'Raises the maximum number of troops in the fleet.'],
es:[
'Estrellas de cada artefacto','Ataque, defensa y PV de las tropas','Reducción del daño recibido por tropas cuerpo a cuerpo','Reducción del ataque enemigo a media y larga distancia','PV y defensa de las tropas','Ataque de titanes y avión de combate','Ataque, defensa y PV de zombis bioquímicos','Extra en batallas entre naciones','Límite de tropas de la flota',
'Aumenta el ataque, la defensa y los PV de todas tus tropas.','Tus tropas cuerpo a cuerpo reciben menos daño. Las tropas enemigas de media y larga distancia tienen menos ataque.','Contra otros comandantes, la torreta ataca al grupo enemigo más numeroso cada 2 segundos. El daño depende de cuántas tropas tuyas sobrevivan.','Aumenta los PV y la defensa de tus tropas. Contra comandantes, daña a tres grupos enemigos al azar cada 10 segundos. El daño depende de tus tropas supervivientes. Prioriza objetivos con escudo y les inflige un 20 % más de daño.','Aumenta el ataque de ambos titanes y del avión de combate durante los primeros 20 segundos.','Mejora el ataque, la defensa y los PV de los zombis bioquímicos. La bonificación es un 20 % mayor en batallas entre naciones.','Aumenta el máximo de tropas de la flota.'],
vi:[
'Sao của mỗi cổ vật','Tấn công, phòng thủ và máu của quân','Giảm sát thương nhận vào của quân cận chiến','Giảm tấn công của quân địch tầm trung và tầm xa','Máu và phòng thủ của quân','Tấn công của Titan và máy bay chiến đấu','Tấn công, phòng thủ và máu của zombie sinh hóa','Thêm trong trận liên quốc gia','Giới hạn quân của hạm đội',
'Tăng tấn công, phòng thủ và máu của toàn bộ quân ta.','Quân cận chiến của ta chịu ít sát thương hơn. Quân địch tầm trung và tầm xa bị giảm tấn công.','Khi đấu với chỉ huy khác, tháp pháo bắn nhóm quân địch đông nhất mỗi 2 giây. Sát thương phụ thuộc số quân ta còn sống.','Tăng máu và phòng thủ của toàn quân. Khi đấu với chỉ huy, bầy nano đánh 3 nhóm địch ngẫu nhiên mỗi 10 giây. Sát thương phụ thuộc số quân ta còn sống. Ưu tiên mục tiêu có khiên và gây thêm 20% sát thương cho chúng.','Tăng tấn công của cả hai Titan và máy bay chiến đấu trong 20 giây đầu trận.','Tăng tấn công, phòng thủ và máu của zombie sinh hóa. Hiệu ứng mạnh hơn 20% trong trận liên quốc gia.','Tăng số quân tối đa của hạm đội.'],
ar:[
'النجوم المطلوبة لكل قطعة أثرية','هجوم القوات ودفاعها وصحتها','تقليل الضرر الواقع على قوات القتال القريب','تقليل هجوم العدو متوسط وبعيد المدى','صحة القوات ودفاعها','هجوم العملاقين والطائرة الحربية','هجوم الزومبي البيوكيميائي ودفاعه وصحته','إضافة في المعارك بين الدول','الحد الأقصى لقوات الأسطول',
'يزيد هجوم جميع قواتك ودفاعها وصحتها.','تتلقى قوات القتال القريب ضررًا أقل. ينخفض هجوم قوات العدو متوسطة وبعيدة المدى.','في المعارك ضد القادة الآخرين، يستهدف البرج أكبر مجموعة معادية كل ثانيتين. يعتمد الضرر على عدد قواتك الباقية.','يزيد صحة قواتك ودفاعها. ضد القادة، يضرب ثلاث مجموعات معادية عشوائيًا كل عشر ثوانٍ. يعتمد الضرر على عدد قواتك الباقية. يعطي الأولوية للأهداف المحمية بدروع ويلحق بها ضررًا إضافيًا بنسبة ٢٠٪.','يزيد هجوم العملاقين والطائرة الحربية خلال أول ٢٠ ثانية من المعركة.','يعزز هجوم الزومبي البيوكيميائي ودفاعه وصحته. تزيد المكافأة بنسبة ٢٠٪ في المعارك بين الدول.','يرفع الحد الأقصى لعدد قوات الأسطول.'],
zh:[
'每件神器的星級','部隊攻擊、防禦與生命','近戰部隊受到的傷害降低','敵方中遠程部隊攻擊降低','部隊生命與防禦','泰坦及戰機攻擊','生化殭屍攻擊、防禦與生命','跨國戰額外加成','艦隊兵力上限',
'提升我方所有部隊的攻擊、防禦與生命。','我方近戰部隊受到的傷害降低，敵方中遠程部隊的攻擊降低。','與其他指揮官交戰時，炮塔每2秒攻擊人數最多的敵方部隊，傷害取決於我方存活兵力。','提升我方所有部隊的生命與防禦。與指揮官交戰時，每10秒隨機攻擊3組敵軍，傷害取決於我方存活兵力。優先攻擊帶護盾的目標，對其額外造成20%傷害。','戰鬥開始的20秒內，提升兩名泰坦及戰機的攻擊。','提升生化殭屍的攻擊、防禦與生命。跨國戰中加成再提高20%。','提高艦隊的兵力上限。'],
'zh-hans':[
'每件神器的星级','部队攻击、防御与生命','近战部队受到的伤害降低','敌方中远程部队攻击降低','部队生命与防御','泰坦及战机攻击','生化僵尸攻击、防御与生命','跨国战额外加成','舰队兵力上限',
'提升我方所有部队的攻击、防御与生命。','我方近战部队受到的伤害降低，敌方中远程部队的攻击降低。','与其他指挥官交战时，炮塔每2秒攻击人数最多的敌方部队，伤害取决于我方存活兵力。','提升我方所有部队的生命与防御。与指挥官交战时，每10秒随机攻击3组敌军，伤害取决于我方存活兵力。优先攻击带护盾的目标，对其额外造成20%伤害。','战斗开始的20秒内，提升两名泰坦及战机的攻击。','提升生化僵尸的攻击、防御与生命。跨国战中加成再提高20%。','提高舰队的兵力上限。'],
hr:[
'Zvjezdice na svakom artefaktu','Napad, obrana i zdravlje postrojbi','Smanjenje štete za bliske postrojbe','Smanjenje neprijateljskog napada srednjeg i dugog dometa','Zdravlje i obrana postrojbi','Napad titana i borbenog zrakoplova','Napad, obrana i zdravlje biokemijskih zombija','Dodatak u međunacionalnim bitkama','Ograničenje vojnika u floti',
'Povećava napad, obranu i zdravlje svih tvojih postrojbi.','Bliske postrojbe primaju manje štete, a neprijateljskim postrojbama srednjeg i dugog dometa smanjuje se napad.','Protiv drugih zapovjednika kupola svake 2 sekunde napada najbrojniju neprijateljsku skupinu. Šteta ovisi o broju preživjelih vojnika.','Povećava zdravlje i obranu tvojih postrojbi. Protiv zapovjednika svakih 10 sekundi pogađa tri nasumične skupine. Šteta ovisi o preživjelim vojnicima. Prednost daje metama sa štitom i nanosi im 20% više štete.','Prvih 20 sekundi bitke povećava napad obaju titana i borbenog zrakoplova.','Povećava napad, obranu i zdravlje biokemijskih zombija. U međunacionalnim bitkama bonus je 20% veći.','Povećava najveći broj vojnika u floti.'],
it:[
'Stelle per ogni artefatto','Attacco, difesa e PS delle truppe','Riduzione danni subiti dalle truppe da mischia','Riduzione attacco nemico a medio e lungo raggio','PS e difesa delle truppe','Attacco di titani e aereo da guerra','Attacco, difesa e PS degli zombi biochimici','Bonus extra nelle battaglie tra nazioni','Limite truppe della flotta',
'Aumenta attacco, difesa e PS di tutte le tue truppe.','Le tue truppe da mischia subiscono meno danni. Le truppe nemiche a medio e lungo raggio hanno un attacco ridotto.','Contro altri comandanti, la torretta colpisce il gruppo nemico più numeroso ogni 2 secondi. I danni dipendono dalle tue truppe sopravvissute.','Aumenta PS e difesa delle tue truppe. Contro i comandanti, ogni 10 secondi colpisce tre gruppi nemici casuali. I danni dipendono dalle tue truppe sopravvissute. Dà priorità ai bersagli con scudo e infligge loro il 20% di danni in più.','Aumenta l’attacco di entrambi i titani e dell’aereo da guerra per i primi 20 secondi di battaglia.','Aumenta attacco, difesa e PS degli zombi biochimici. Il bonus è maggiore del 20% nelle battaglie tra nazioni.','Aumenta il numero massimo di truppe della flotta.'],
pt:[
'Estrelas em cada artefato','Ataque, defesa e vida das tropas','Redução de dano recebido pelas tropas corpo a corpo','Redução do ataque inimigo de médio e longo alcance','Vida e defesa das tropas','Ataque dos titãs e do avião de guerra','Ataque, defesa e vida dos zumbis bioquímicos','Bônus extra em batalhas entre nações','Limite de tropas da frota',
'Aumenta o ataque, a defesa e a vida de todas as suas tropas.','Suas tropas corpo a corpo recebem menos dano. O ataque das tropas inimigas de médio e longo alcance diminui.','Contra outros comandantes, a torre ataca o maior grupo inimigo a cada 2 segundos. O dano depende do número de tropas sobreviventes.','Aumenta a vida e a defesa das suas tropas. Contra comandantes, acerta três grupos inimigos aleatórios a cada 10 segundos. O dano depende das suas tropas sobreviventes. Prioriza alvos com escudo e causa 20% a mais de dano a eles.','Aumenta o ataque dos dois titãs e do avião de guerra nos primeiros 20 segundos da batalha.','Aumenta o ataque, a defesa e a vida dos zumbis bioquímicos. O bônus é 20% maior em batalhas entre nações.','Aumenta o número máximo de tropas da frota.'],
de:[
'Sterne pro Artefakt','Angriff, Verteidigung und LP der Truppen','Weniger erlittener Schaden für Nahkampftruppen','Weniger Angriff für gegnerische Mittel- und Fernkampftruppen','LP und Verteidigung der Truppen','Angriff von Titanen und Kampfflugzeug','Angriff, Verteidigung und LP der biochemischen Zombies','Zusatzbonus im Nationenkampf','Truppenlimit der Flotte',
'Erhöht Angriff, Verteidigung und LP aller deiner Truppen.','Deine Nahkampftruppen erleiden weniger Schaden. Der Angriff gegnerischer Mittel- und Fernkampftruppen sinkt.','Gegen andere Kommandanten trifft der Turm alle 2 Sekunden die größte gegnerische Gruppe. Der Schaden hängt von deinen überlebenden Truppen ab.','Erhöht LP und Verteidigung deiner Truppen. Gegen Kommandanten trifft der Schwarm alle 10 Sekunden drei zufällige Gruppen. Der Schaden hängt von deinen überlebenden Truppen ab. Ziele mit Schild haben Vorrang und erleiden 20 % mehr Schaden.','Erhöht den Angriff beider Titanen und des Kampfflugzeugs in den ersten 20 Sekunden des Kampfes.','Erhöht Angriff, Verteidigung und LP der biochemischen Zombies. Im Nationenkampf ist der Bonus um 20 % stärker.','Erhöht die maximale Truppenzahl der Flotte.'],
fr:[
'Étoiles par artefact','Attaque, défense et PV des troupes','Réduction des dégâts subis par les troupes de mêlée','Réduction de l’attaque ennemie à moyenne et longue portée','PV et défense des troupes','Attaque des titans et de l’avion de combat','Attaque, défense et PV des zombies biochimiques','Bonus supplémentaire en bataille entre nations','Limite de troupes de la flotte',
'Renforce l’attaque, la défense et les PV de toutes tes troupes.','Tes troupes de mêlée subissent moins de dégâts. L’attaque des troupes ennemies à moyenne et longue portée diminue.','Contre d’autres commandants, la tourelle frappe le groupe ennemi le plus nombreux toutes les 2 secondes. Les dégâts dépendent de tes troupes survivantes.','Renforce les PV et la défense de tes troupes. Contre des commandants, l’essaim frappe trois groupes ennemis au hasard toutes les 10 secondes. Les dégâts dépendent de tes survivants. Il cible en priorité les unités protégées par un bouclier et leur inflige 20 % de dégâts supplémentaires.','Renforce l’attaque des deux titans et de l’avion de combat pendant les 20 premières secondes.','Renforce l’attaque, la défense et les PV des zombies biochimiques. Le bonus est supérieur de 20 % en bataille entre nations.','Augmente le nombre maximal de troupes de la flotte.'],
nl:[
'Sterren per artefact','Aanval, verdediging en HP van troepen','Minder schade voor mêleetroepen','Minder aanval voor vijanden op middellange en lange afstand','HP en verdediging van troepen','Aanval van titanen en gevechtsvliegtuig','Aanval, verdediging en HP van biochemische zombies','Extra in gevechten tussen naties','Troepenlimiet van de vloot',
'Verhoogt aanval, verdediging en HP van al je troepen.','Je mêleetroepen lopen minder schade op. Vijandelijke troepen op middellange en lange afstand vallen minder sterk aan.','Tegen andere commandanten raakt de toren elke 2 seconden de grootste vijandelijke groep. De schade hangt af van je overlevende troepen.','Verhoogt HP en verdediging van je troepen. Tegen commandanten raakt de zwerm elke 10 seconden drie willekeurige vijandelijke groepen. De schade hangt af van je overlevende troepen. Doelen met een schild krijgen voorrang en lopen 20% extra schade op.','Verhoogt de aanval van beide titanen en het gevechtsvliegtuig tijdens de eerste 20 seconden.','Verhoogt aanval, verdediging en HP van biochemische zombies. De bonus is 20% sterker in gevechten tussen naties.','Verhoogt het maximale aantal troepen in de vloot.'],
ja:[
'各アーティファクトの星数','部隊の攻撃・防御・HP','近距離部隊の被ダメージ軽減','敵の中・遠距離部隊の攻撃低下','部隊のHP・防御','タイタンと戦闘機の攻撃','生化学ゾンビの攻撃・防御・HP','国家間戦闘での追加効果','艦隊の兵力上限',
'味方の全ての部隊の攻撃・防御・HPが上昇する。','味方の近距離部隊が受けるダメージを軽減し、敵の中・遠距離部隊の攻撃を低下させる。','他の指揮官との戦闘では、砲塔が2秒ごとに最も兵数の多い敵部隊を攻撃する。ダメージは味方の残存兵力に応じて変化する。','味方部隊のHPと防御が上昇する。指揮官との戦闘では10秒ごとに敵3部隊をランダムに攻撃し、味方の残存兵力に応じたダメージを与える。シールドを持つ敵を優先し、その敵には20%多くダメージを与える。','戦闘開始から20秒間、両タイタンと戦闘機の攻撃が上昇する。','生化学ゾンビの攻撃・防御・HPが上昇する。国家間戦闘では効果が20%増加する。','艦隊の兵力上限を引き上げる。'],
ko:[
'유물마다 필요한 별','부대 공격력·방어력·체력','근거리 부대가 받는 피해 감소','적 중거리·원거리 부대의 공격력 감소','부대 체력과 방어력','타이탄 및 전투기의 공격력','생화학 좀비 공격력·방어력·체력','국가 간 전투 추가 효과','함대 병력 한도',
'모든 아군 부대의 공격력, 방어력, 체력을 높입니다.','아군 근거리 부대가 받는 피해와 적 중거리·원거리 부대의 공격력을 줄입니다.','다른 지휘관과 전투할 때 포탑이 2초마다 가장 규모가 큰 적 부대를 공격합니다. 피해는 아군 생존 병력 수에 따라 달라집니다.','아군 부대의 체력과 방어력이 높아집니다. 지휘관과의 전투에서는 10초마다 무작위 적 부대 3개를 공격합니다. 피해는 아군 생존 병력 수에 따라 달라집니다. 보호막이 있는 적을 우선하며 해당 적에게 20% 추가 피해를 줍니다.','전투 시작 후 20초 동안 두 타이탄과 전투기의 공격력이 높아집니다.','생화학 좀비의 공격력, 방어력, 체력이 높아집니다. 국가 간 전투에서는 효과가 20% 더 강합니다.','함대의 최대 병력 수를 늘립니다.'],
th:[
'ดาวของอาร์ติแฟกต์แต่ละชิ้น','พลังโจมตี พลังป้องกัน และ HP ของทหาร','ลดความเสียหายที่ทหารระยะประชิดได้รับ','ลดพลังโจมตีของศัตรูระยะกลางและระยะไกล','HP และพลังป้องกันของทหาร','พลังโจมตีของไททันและเครื่องบินรบ','พลังโจมตี พลังป้องกัน และ HP ของซอมบี้ชีวเคมี','โบนัสเพิ่มเติมในการรบข้ามชาติ','ขีดจำกัดกำลังพลกองเรือ',
'เพิ่มพลังโจมตี พลังป้องกัน และ HP ของทหารฝ่ายเราทั้งหมด','ทหารระยะประชิดฝ่ายเราได้รับความเสียหายน้อยลง และทหารศัตรูระยะกลางและระยะไกลมีพลังโจมตีลดลง','เมื่อสู้กับผู้บัญชาการคนอื่น ป้อมจะโจมตีกลุ่มทหารศัตรูที่มีจำนวนมากที่สุดทุก 2 วินาที ความเสียหายขึ้นอยู่กับจำนวนทหารฝ่ายเราที่ยังรอด','เพิ่ม HP และพลังป้องกันของทหารฝ่ายเรา เมื่อต่อสู้กับผู้บัญชาการ ฝูงนาโนโจมตีกลุ่มศัตรูแบบสุ่ม 3 กลุ่มทุก 10 วินาที ความเสียหายขึ้นอยู่กับทหารฝ่ายเราที่ยังรอด เลือกเป้าหมายที่มีโล่ก่อนและสร้างความเสียหายแก่เป้าหมายเหล่านั้นเพิ่ม 20%','เพิ่มพลังโจมตีของไททันทั้งสองและเครื่องบินรบในช่วง 20 วินาทีแรก','เพิ่มพลังโจมตี พลังป้องกัน และ HP ของซอมบี้ชีวเคมี โบนัสแรงขึ้น 20% ในการรบข้ามชาติ','เพิ่มจำนวนทหารสูงสุดในกองเรือ'],
tr:[
'Her eser için yıldız','Birlik saldırısı, savunması ve canı','Yakın menzilli birliklerin aldığı hasarda azalma','Düşmanın orta ve uzun menzil saldırısında azalma','Birlik canı ve savunması','Titan ve savaş uçağı saldırısı','Biyokimyasal zombilerin saldırısı, savunması ve canı','Uluslar arası savaşta ek bonus','Filo birlik sınırı',
'Tüm birliklerinin saldırısını, savunmasını ve canını artırır.','Yakın menzilli birliklerin daha az hasar alır. Düşmanın orta ve uzun menzilli birliklerinin saldırısı azalır.','Diğer komutanlara karşı kule her 2 saniyede en kalabalık düşman grubunu vurur. Hasar, hayatta kalan birlik sayına bağlıdır.','Birliklerinin canını ve savunmasını artırır. Komutanlara karşı her 10 saniyede rastgele üç düşman grubuna hasar verir. Hasar, hayatta kalan birlik sayına bağlıdır. Kalkanlı hedeflere öncelik verir ve onlara %20 daha fazla hasar verir.','Savaşın ilk 20 saniyesinde iki titan ve savaş uçağının saldırısını artırır.','Biyokimyasal zombilerin saldırısını, savunmasını ve canını artırır. Uluslar arası savaşlarda bonus %20 daha güçlüdür.','Filonun en fazla taşıyabileceği birlik sayısını artırır.'],
pl:[
'Gwiazdki każdego artefaktu','Atak, obrona i zdrowie wojsk','Mniej obrażeń otrzymywanych przez jednostki walczące w zwarciu','Słabszy atak wroga na średnim i dalekim dystansie','Zdrowie i obrona wojsk','Atak tytanów i samolotu bojowego','Atak, obrona i zdrowie zombie biochemicznych','Dodatkowa premia w bitwach między nacjami','Limit wojsk floty',
'Zwiększa atak, obronę i zdrowie wszystkich twoich wojsk.','Twoje jednostki walczące w zwarciu otrzymują mniej obrażeń. Wrogie jednostki średniego i dalekiego zasięgu mają słabszy atak.','W walce z innymi dowódcami wieżyczka co 2 sekundy trafia najliczniejszą grupę wroga. Obrażenia zależą od liczby twoich ocalałych żołnierzy.','Zwiększa zdrowie i obronę twoich wojsk. W walce z dowódcami rój co 10 sekund trafia trzy losowe wrogie grupy. Obrażenia zależą od twoich ocalałych żołnierzy. Rój wybiera najpierw cele z tarczą i zadaje im o 20% więcej obrażeń.','Przez pierwsze 20 sekund bitwy zwiększa atak obu tytanów i samolotu bojowego.','Zwiększa atak, obronę i zdrowie zombie biochemicznych. Premia jest o 20% większa w bitwach między nacjami.','Zwiększa maksymalną liczbę wojsk we flocie.'],
ms:[
'Bintang bagi setiap artifak','Serangan, pertahanan dan HP askar','Pengurangan kerosakan pada askar jarak dekat','Pengurangan serangan musuh jarak sederhana dan jauh','HP dan pertahanan askar','Serangan Titan dan pesawat pejuang','Serangan, pertahanan dan HP zombi biokimia','Bonus tambahan dalam pertempuran antara negara','Had askar armada',
'Meningkatkan serangan, pertahanan dan HP semua askar anda.','Askar jarak dekat anda menerima kurang kerosakan. Serangan musuh jarak sederhana dan jauh berkurang.','Apabila melawan komander lain, menara menyerang kumpulan musuh terbesar setiap 2 saat. Kerosakan bergantung pada bilangan askar anda yang masih hidup.','Meningkatkan HP dan pertahanan askar anda. Apabila melawan komander, kawanan menyerang tiga kumpulan musuh secara rawak setiap 10 saat. Kerosakan bergantung pada bilangan askar yang masih hidup. Sasaran berperisai diutamakan dan menerima 20% lebih kerosakan.','Meningkatkan serangan kedua-dua Titan dan pesawat pejuang untuk 20 saat pertama pertempuran.','Meningkatkan serangan, pertahanan dan HP zombi biokimia. Bonus 20% lebih tinggi dalam pertempuran antara negara.','Meningkatkan bilangan maksimum askar dalam armada.'],
id:[
'Bintang pada setiap artefak','Serangan, pertahanan, dan HP pasukan','Pengurangan kerusakan yang diterima pasukan jarak dekat','Pengurangan serangan musuh jarak menengah dan jauh','HP dan pertahanan pasukan','Serangan Titan dan pesawat tempur','Serangan, pertahanan, dan HP zombi biokimia','Bonus tambahan dalam pertempuran antarnegara','Batas pasukan armada',
'Meningkatkan serangan, pertahanan, dan HP semua pasukanmu.','Pasukan jarak dekatmu menerima lebih sedikit kerusakan. Serangan pasukan musuh jarak menengah dan jauh berkurang.','Saat melawan komandan lain, turret menyerang kelompok musuh terbesar setiap 2 detik. Kerusakan bergantung pada jumlah pasukanmu yang masih hidup.','Meningkatkan HP dan pertahanan pasukanmu. Saat melawan komandan, kawanan menyerang tiga kelompok musuh secara acak setiap 10 detik. Kerusakan bergantung pada pasukanmu yang bertahan. Kawanan mengutamakan sasaran berperisai dan menimbulkan kerusakan 20% lebih besar pada mereka.','Meningkatkan serangan kedua Titan dan pesawat tempur selama 20 detik pertama pertempuran.','Meningkatkan serangan, pertahanan, dan HP zombi biokimia. Bonus 20% lebih besar dalam pertempuran antarnegara.','Meningkatkan jumlah maksimum pasukan dalam armada.'],
  ka: ["თითოეული არტეფაქტის ვარსკვლავები","ჯარის შეტევა, დაცვა და სიცოცხლის ქულები","ახლო მანძილის ჯარის მიღებული ზიანის შემცირება","მტრის საშუალო და შორი მანძილის ჯარის შეტევის შემცირება","ჯარის სიცოცხლის ქულები და დაცვა","ტიტანისა და თვითმფრინავის შეტევა","ბიოქიმიური ზომბების შეტევა, დაცვა და სიცოცხლის ქულები","დამატებითი ბონუსი ერებს შორის ბრძოლაში","ფლოტის ტევადობა","ზრდის მთელი თქვენი ჯარის შეტევას, დაცვასა და სიცოცხლის ქულებს.","თქვენი ახლო მანძილის ჯარი ნაკლებ ზიანს იღებს. მტრის საშუალო და შორი მანძილის ჯარის შეტევა მცირდება.","სხვა მეთაურებთან ბრძოლაში კოშკურა ყოველ 2 წამში ურტყამს მტრის უდიდეს ჯგუფს. ზიანი გადარჩენილი ჯარის რაოდენობაზეა დამოკიდებული.","ზრდის მთელი ჯარის სიცოცხლის ქულებსა და დაცვას. მეთაურებთან ბრძოლაში გუნდი ყოველ 10 წამში ურტყამს სამ შემთხვევით ჯგუფს. ზიანი გადარჩენილი ჯარის რაოდენობაზეა დამოკიდებული. ფარიან სამიზნეებს პირველ რიგში უტევს და 20%-ით მეტ ზიანს აყენებს.","ზრდის ორივე ტიტანისა და თვითმფრინავის შეტევას ბრძოლის პირველი 20 წამის განმავლობაში.","ზრდის ბიოქიმიური ზომბების შეტევას, დაცვასა და სიცოცხლის ქულებს. ერებს შორის ბრძოლაში ბონუსი 20%-ით ძლიერია.","ზრდის ფლოტში ჯარის მაქსიმალურ რაოდენობას."]
};
const damageFactorLabel={
 ru:'Множитель урона',
 en:'Damage multiplier',
 es:'Multiplicador de daño',
 vi:'Hệ số sát thương',
 ar:'معامل الضرر',
 zh:'傷害倍率',
 'zh-hans':'伤害倍率',
 hr:'Množitelj štete',
 it:'Moltiplicatore del danno',
 pt:'Multiplicador de dano',
 de:'Schadensmultiplikator',
 fr:'Multiplicateur de dégâts',
 nl:'Schadevermenigvuldiger',
 ja:'ダメージ倍率',
 ko:'피해 배율',
 th:'ตัวคูณความเสียหาย',
 tr:'Hasar çarpanı',
 pl:'Mnożnik obrażeń',
 ms:'Pengganda kerosakan',
 id:'Pengali kerusakan',
  ka: "ზიანის მამრავლი"
};
const definitions={
 101711874:[9,[[1,'ratio',[50397254,50397255,50397279]]]],
 101711875:[10,[[2,'ratio',[50397384]],[3,'ratio',[50397427,50397428]]]],
 101711876:[11,[[null,'multiplier',[50462950]]]],
 101711877:[12,[[4,'ratio',[50397255,50397279]],[null,'multiplier',[50462951]]]],
 101711878:[13,[[5,'ratio',[50397512]]]],
 101711879:[14,[[6,'ratio',[50397353,50397354,50397355]],[7,'ratio',[50397381,50397382,50397383]]]],
 101711881:[15,[[8,'count',[50462870]]]],
};
export function localizedSet(id,lang){
 const [description,groups]=definitions[id];
 const words=copy[lang]??copy.en;
 return {description:words[description],requirement:words[0],groups:groups.map(([label,unit,ids])=>({label:unit==='multiplier'?(damageFactorLabel[lang]??damageFactorLabel.en):words[label],unit,ids}))};
}

export function setRequirement(lang){return (copy[lang]??copy.en)[0]}
