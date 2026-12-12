const uiRows = {
 en:'Military ranks|Choose a rank to see troop bonuses and Merit requirements.|Rank|Merit requirement|Troop attack|Troop HP|Fleet capacity|Select rank|Previous rank|Next rank',
 ru:'Воинские звания|Выберите звание, чтобы посмотреть бонусы войск и требования по очкам заслуг.|Звание|Требование по заслугам|Атака войск|Здоровье войск|Лимит войск в походе|Выбрать звание|Предыдущее звание|Следующее звание',
 es:'Rangos militares|Elige un rango para ver las bonificaciones de tropas y el mérito necesario.|Rango|Mérito necesario|Ataque de tropas|Vida de tropas|Capacidad de marcha|Elegir rango|Rango anterior|Rango siguiente',
 vi:'Quân hàm|Chọn quân hàm để xem chỉ số thưởng của quân đội và công trạng cần có.|Quân hàm|Công trạng cần có|Tấn công quân đội|Máu quân đội|Sức chứa đội hành quân|Chọn quân hàm|Quân hàm trước|Quân hàm sau',
 ar:'الرتب العسكرية|اختر رتبة لعرض مكافآت القوات ونقاط الجدارة المطلوبة.|الرتبة|الجدارة المطلوبة|هجوم القوات|صحة القوات|سعة المسيرة|اختيار الرتبة|الرتبة السابقة|الرتبة التالية',
 zh:'軍銜|選擇軍銜以檢視部隊加成和所需軍功。|軍銜|所需軍功|部隊攻擊|部隊生命|出征部隊上限|選擇軍銜|上一軍銜|下一軍銜',
 hr:'Vojni činovi|Odaberite čin da vidite bonuse trupa i potrebne zasluge.|Čin|Potrebne zasluge|Napad trupa|Zdravlje trupa|Kapacitet pohoda|Odaberi čin|Prethodni čin|Sljedeći čin',
 it:'Gradi militari|Scegli un grado per vedere i bonus delle truppe e il merito richiesto.|Grado|Merito richiesto|Attacco delle truppe|Salute delle truppe|Capacità di marcia|Scegli grado|Grado precedente|Grado successivo',
 pt:'Patentes militares|Escolha uma patente para ver os bônus das tropas e o mérito necessário.|Patente|Mérito necessário|Ataque das tropas|Vida das tropas|Capacidade de marcha|Escolher patente|Patente anterior|Próxima patente',
 de:'Militärränge|Wähle einen Rang, um Truppenboni und den benötigten Verdienst zu sehen.|Rang|Benötigter Verdienst|Truppenangriff|Truppen-TP|Marschkapazität|Rang auswählen|Vorheriger Rang|Nächster Rang',
 nl:'Militaire rangen|Kies een rang om troepenbonussen en de vereiste verdienste te zien.|Rang|Vereiste verdienste|Troepenaanval|Troepengezondheid|Marscapaciteit|Rang kiezen|Vorige rang|Volgende rang',
 fr:'Grades militaires|Choisissez un grade pour voir les bonus des troupes et le mérite requis.|Grade|Mérite requis|Attaque des troupes|PV des troupes|Capacité de marche|Choisir un grade|Grade précédent|Grade suivant',
 'zh-hans':'军衔|选择军衔以查看部队加成和所需军功。|军衔|所需军功|部队攻击|部队生命|出征部队上限|选择军衔|上一军衔|下一军衔',
 ja:'軍階級|階級を選ぶと部隊ボーナスと必要な武勲を確認できます。|階級|必要な武勲|部隊の攻撃力|部隊のHP|行軍部隊上限|階級を選択|前の階級|次の階級',
 ko:'군 계급|계급을 선택하면 부대 보너스와 필요한 전공을 볼 수 있습니다.|계급|필요 전공|부대 공격력|부대 체력|행군 부대 한도|계급 선택|이전 계급|다음 계급',
 th:'ยศทหาร|เลือกยศเพื่อดูโบนัสกองทัพและคะแนนผลงานที่ต้องใช้|ยศ|คะแนนผลงานที่ต้องใช้|พลังโจมตีกองทัพ|พลังชีวิตกองทัพ|จำนวนทหารสูงสุดในการเดินทัพ|เลือกยศ|ยศก่อนหน้า|ยศถัดไป',
 tr:'Askerî rütbeler|Birlik bonuslarını ve gereken liyakati görmek için bir rütbe seç.|Rütbe|Gereken liyakat|Birlik saldırısı|Birlik sağlığı|Sefer kapasitesi|Rütbe seç|Önceki rütbe|Sonraki rütbe',
 pl:'Stopnie wojskowe|Wybierz stopień, aby sprawdzić premie oddziałów i wymagane zasługi.|Stopień|Wymagane zasługi|Atak oddziałów|Zdrowie oddziałów|Limit wojsk w marszu|Wybierz stopień|Poprzedni stopień|Następny stopień',
 ms:'Kedudukan Ketenteraan|Pilih kedudukan untuk melihat bonus pasukan dan merit yang diperlukan.|Kedudukan|Merit diperlukan|Serangan pasukan|Nyawa pasukan|Had unit armada|Pilih kedudukan|Kedudukan sebelumnya|Kedudukan seterusnya',
 id:'Pangkat militer|Pilih pangkat untuk melihat bonus pasukan dan poin jasa yang diperlukan.|Pangkat|Poin jasa diperlukan|Serangan pasukan|Kesehatan pasukan|Kapasitas pengerahan|Pilih pangkat|Pangkat sebelumnya|Pangkat berikutnya',
  ka: "სამხედრო წოდებები|აირჩიეთ წოდება ჯარის ბონუსებისა და Merit-ის მოთხოვნების სანახავად.|წოდება|საჭირო Merit|ჯარის შეტევა|ჯარის სიცოცხლის ქულები|ფლოტის ტევადობა|აირჩიეთ წოდება|წინა წოდება|შემდეგი წოდება"
};
const nameRows = {
 ru:'Новобранец|Рядовой|Рядовой первого класса|Сержант|Мастер-сержант|Прапорщик|Младший лейтенант|Лейтенант|Капитан|Майор|Подполковник|Полковник|Бригадный генерал|Генерал|Генерал армии|Маршал|Главный маршал|Фельдмаршал',
 es:'Recluta|Soldado|Soldado de primera|Sargento|Sargento mayor|Suboficial|Alférez|Teniente|Capitán|Mayor|Teniente coronel|Coronel|Brigadier|General|General del Ejército|Mariscal|Gran mariscal|Mariscal de campo',
 vi:'Tân binh|Binh nhì|Binh nhất|Trung sĩ|Thượng sĩ|Chuẩn úy|Thiếu úy|Trung úy|Đại úy|Thiếu tá|Trung tá|Đại tá|Chuẩn tướng|Tướng|Đại tướng|Nguyên soái|Đại nguyên soái|Thống chế',
 ar:'مجند|جندي|جندي أول|رقيب|رقيب أول|ضابط صف|ملازم ثانٍ|ملازم أول|نقيب|رائد|مقدم|عقيد|عميد|لواء|فريق أول|مارشال|المارشال الأكبر|مشير',
 zh:'新兵|列兵|一等兵|中士|軍士長|准尉|少尉|中尉|上尉|少校|中校|上校|准將|將軍|陸軍上將|元帥|大元帥|陸軍元帥',
 hr:'Novak|Vojnik|Vojnik prve klase|Narednik|Viši narednik|Zastavnik|Potporučnik|Poručnik|Satnik|Bojnik|Potpukovnik|Pukovnik|Brigadir|General|General vojske|Maršal|Veliki maršal|Feldmaršal',
 it:'Recluta|Soldato|Soldato di prima classe|Sergente|Sergente maggiore|Maresciallo ordinario|Sottotenente|Tenente|Capitano|Maggiore|Tenente colonnello|Colonnello|Brigadiere|Generale|Generale d’armata|Maresciallo|Gran maresciallo|Maresciallo di campo',
 pt:'Recruta|Soldado|Soldado de primeira classe|Sargento|Sargento-mor|Subtenente|Segundo-tenente|Primeiro-tenente|Capitão|Major|Tenente-coronel|Coronel|Brigadeiro|General|General de exército|Marechal|Grão-marechal|Marechal de campo',
 de:'Rekrut|Soldat|Gefreiter|Unteroffizier|Hauptfeldwebel|Fähnrich|Unterleutnant|Leutnant|Hauptmann|Major|Oberstleutnant|Oberst|Brigadegeneral|General|Armeegeneral|Marschall|Großmarschall|Feldmarschall',
 nl:'Rekruut|Soldaat|Soldaat eerste klasse|Sergeant|Sergeant-majoor|Adjudant|Tweede luitenant|Eerste luitenant|Kapitein|Majoor|Luitenant-kolonel|Kolonel|Brigadegeneraal|Generaal|Legergeneraal|Maarschalk|Grootmaarschalk|Veldmaarschalk',
 fr:'Recrue|Soldat|Soldat de première classe|Sergent|Sergent-chef|Adjudant|Sous-lieutenant|Lieutenant|Capitaine|Commandant|Lieutenant-colonel|Colonel|Brigadier|Général|Général d’armée|Maréchal|Grand maréchal|Maréchal de camp',
 'zh-hans':'新兵|列兵|一等兵|中士|军士长|准尉|少尉|中尉|上尉|少校|中校|上校|准将|将军|陆军上将|元帅|大元帅|陆军元帅',
 ja:'新兵|二等兵|一等兵|軍曹|曹長|准尉|少尉|中尉|大尉|少佐|中佐|大佐|准将|将軍|陸軍大将|元帥|大元帥|陸軍元帥',
 ko:'신병|이등병|일등병|하사|상사|준위|소위|중위|대위|소령|중령|대령|준장|장군|육군 대장|원수|대원수|육군 원수',
 th:'ทหารใหม่|พลทหาร|พลทหารชั้นหนึ่ง|จ่าสิบตรี|จ่าสิบเอก|นายทหารประทวนชั้นสูง|ร้อยตรี|ร้อยโท|ร้อยเอก|พันตรี|พันโท|พันเอก|พลจัตวา|นายพล|พลเอกกองทัพบก|จอมพล|มหาจอมพล|จอมพลภาคสนาม',
 tr:'Acemi er|Er|Birinci sınıf er|Çavuş|Kıdemli çavuş|Astsubay|Asteğmen|Teğmen|Yüzbaşı|Binbaşı|Yarbay|Albay|Tuğgeneral|General|Ordu generali|Mareşal|Büyük mareşal|Saha mareşali',
 pl:'Rekrut|Szeregowy|Starszy szeregowy|Sierżant|Starszy sierżant|Chorąży|Podporucznik|Porucznik|Kapitan|Major|Podpułkownik|Pułkownik|Brygadier|Generał|Generał armii|Marszałek|Wielki marszałek|Feldmarszałek',
 id:'Rekrut|Prajurit dua|Prajurit satu|Sersan|Sersan kepala|Pembantu letnan|Letnan dua|Letnan satu|Kapten|Mayor|Letnan kolonel|Kolonel|Brigadir|Jenderal|Jenderal Angkatan Darat|Marsekal|Marsekal Besar|Marsekal Lapangan'
};
const split = rows => Object.freeze(Object.fromEntries(Object.entries(rows).map(([code, row]) => [code, Object.freeze(row.split('|'))])));
export const rankCopy = split(uiRows);
export const rankLocalNames = split(nameRows);
