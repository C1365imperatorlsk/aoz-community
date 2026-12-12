(() => {
 const words={
 ru:'Очередь целей|Распредели запасы между целями. Инвентарь не изменится.|Добавить стройку|Добавить вербовку|В план|Вверх|Вниз|Убрать|Учитывать универсальные ускорения|Нужно|Не хватает|Расчёт неполный|Укажи уровни в «Моём городе»|Проверь требования в игре|Нет целей|Не удалось сохранить план|Ускорения|Выполнено|Зависимости|Запасы приблизительные|Ранее есть незакрытые цели|Нужен профиль Global|Подтвердить удаление|Отмена|Удалить цель|На все цели',
 en:'Goal queue|Share your stock between goals. Inventory will not change.|Add construction|Add recruitment|Add to plan|Move up|Move down|Remove|Include universal speedups|Needed|Shortfall|Incomplete calculation|Enter levels in My City|Check requirements in game|No goals|Could not save your plan|Speedups|Complete|Prerequisites|Approximate stock|Earlier goals are not covered|Global profile required|Confirm removal|Cancel|Remove goal|All goals',
 es:'Cola de objetivos|Reparte las reservas sin modificar el inventario.|Añadir construcción|Añadir reclutamiento|Añadir al plan|Subir|Bajar|Quitar|Incluir aceleradores universales|Necesario|Falta|Cálculo incompleto|Introduce los niveles en Mi ciudad|Comprueba los requisitos en el juego|Sin objetivos|No se pudo guardar el plan|Aceleradores|Completado|Requisitos|Reservas aproximadas|Hay objetivos anteriores pendientes|Se requiere perfil Global|Confirmar eliminación|Cancelar|Eliminar objetivo|Todos los objetivos',
 vi:'Hàng đợi mục tiêu|Phân bổ kho cho từng mục tiêu. Kho không thay đổi.|Thêm xây dựng|Thêm tuyển quân|Thêm vào kế hoạch|Lên|Xuống|Bỏ|Tính tăng tốc chung|Cần|Còn thiếu|Tính toán chưa đủ|Nhập cấp trong Thành phố của tôi|Kiểm tra yêu cầu trong game|Chưa có mục tiêu|Không lưu được kế hoạch|Tăng tốc|Đã xong|Điều kiện|Kho ước tính|Mục tiêu trước chưa đủ|Cần hồ sơ Global|Xác nhận xóa|Hủy|Xóa mục tiêu|Tất cả mục tiêu',
 ar:'قائمة الأهداف|وزّع الموارد بين الأهداف دون تغيير المخزون.|إضافة بناء|إضافة تجنيد|إضافة إلى الخطة|أعلى|أسفل|إزالة|احتساب التسريعات العامة|المطلوب|الناقص|حساب غير مكتمل|أدخل المستويات في مدينتي|تحقق من الشروط في اللعبة|لا أهداف|تعذّر حفظ الخطة|التسريعات|مكتمل|المتطلبات|مخزون تقريبي|الأهداف السابقة غير مغطاة|يلزم ملف Global|تأكيد الإزالة|إلغاء|إزالة الهدف|كل الأهداف',
 zh:'目標佇列|分配庫存，不會修改你的背包。|加入建造|加入招募|加入計畫|上移|下移|移除|計入通用加速|需要|缺少|計算不完整|請在我的城市輸入等級|請在遊戲內確認要求|沒有目標|無法儲存計畫|加速|已完成|前置條件|庫存為估計值|前面的目標尚未滿足|需要 Global 城市|確認移除|取消|移除目標|所有目標',
 'zh-hans':'目标队列|分配库存，不会修改你的背包。|加入建造|加入招募|加入计划|上移|下移|移除|计入通用加速|需要|缺少|计算不完整|请在我的城市输入等级|请在游戏内确认要求|没有目标|无法保存计划|加速|已完成|前置条件|库存为估计值|前面的目标尚未满足|需要 Global 城市|确认移除|取消|移除目标|所有目标',
 hr:'Red ciljeva|Raspodijelite zalihe bez promjene inventara.|Dodaj gradnju|Dodaj regrutiranje|Dodaj u plan|Gore|Dolje|Ukloni|Uključi univerzalna ubrzanja|Potrebno|Nedostaje|Nepotpun izračun|Unesite razine u Mojem gradu|Provjerite uvjete u igri|Nema ciljeva|Plan nije spremljen|Ubrzanja|Završeno|Preduvjeti|Približne zalihe|Raniji ciljevi nisu pokriveni|Potreban je Global profil|Potvrdi uklanjanje|Odustani|Ukloni cilj|Svi ciljevi',
 it:'Coda degli obiettivi|Ripartisci le scorte senza modificare l’inventario.|Aggiungi costruzione|Aggiungi reclutamento|Aggiungi al piano|Sposta su|Sposta giù|Rimuovi|Includi acceleratori universali|Necessari|Mancano|Calcolo incompleto|Inserisci i livelli in La mia città|Verifica i requisiti in gioco|Nessun obiettivo|Impossibile salvare il piano|Acceleratori|Completato|Requisiti|Scorte approssimative|Obiettivi precedenti non coperti|Serve un profilo Global|Conferma rimozione|Annulla|Rimuovi obiettivo|Tutti gli obiettivi',
 pt:'Fila de objetivos|Distribua os recursos sem alterar o inventário.|Adicionar construção|Adicionar recrutamento|Adicionar ao plano|Subir|Descer|Remover|Incluir aceleradores universais|Necessário|Em falta|Cálculo incompleto|Insira os níveis em Minha cidade|Confira os requisitos no jogo|Sem objetivos|Não foi possível salvar o plano|Aceleradores|Concluído|Dependências|Estoque aproximado|Objetivos anteriores não cobertos|Perfil Global necessário|Confirmar remoção|Cancelar|Remover objetivo|Todos os objetivos',
 de:'Zielwarteschlange|Verteile Vorräte, ohne dein Inventar zu ändern.|Bau hinzufügen|Rekrutierung hinzufügen|Zum Plan|Nach oben|Nach unten|Entfernen|Universelle Beschleuniger mitzählen|Benötigt|Fehlt|Berechnung unvollständig|Stufen in Meine Stadt eintragen|Voraussetzungen im Spiel prüfen|Keine Ziele|Plan konnte nicht gespeichert werden|Beschleuniger|Abgeschlossen|Voraussetzungen|Ungefähre Vorräte|Frühere Ziele nicht gedeckt|Global-Profil erforderlich|Entfernung bestätigen|Abbrechen|Ziel entfernen|Alle Ziele',
 nl:'Doelenwachtrij|Verdeel de voorraad zonder je inventaris te wijzigen.|Bouw toevoegen|Rekrutering toevoegen|Aan plan toevoegen|Omhoog|Omlaag|Verwijderen|Universele versnellers meetellen|Nodig|Tekort|Onvolledige berekening|Vul niveaus in bij Mijn stad|Controleer de vereisten in het spel|Geen doelen|Plan niet opgeslagen|Versnellers|Voltooid|Vereisten|Geschatte voorraad|Eerdere doelen niet gedekt|Global-profiel vereist|Verwijdering bevestigen|Annuleren|Doel verwijderen|Alle doelen',
 fr:'File d’objectifs|Répartissez le stock sans modifier l’inventaire.|Ajouter construction|Ajouter recrutement|Ajouter au plan|Monter|Descendre|Retirer|Inclure les accélérateurs universels|Nécessaire|Manquant|Calcul incomplet|Saisissez les niveaux dans Ma ville|Vérifiez les conditions en jeu|Aucun objectif|Plan non enregistré|Accélérateurs|Terminé|Prérequis|Stock approximatif|Objectifs précédents non couverts|Profil Global requis|Confirmer le retrait|Annuler|Retirer l’objectif|Tous les objectifs',
 ja:'目標キュー|在庫を配分します。実際の所持品は変わりません。|建設を追加|募集を追加|計画に追加|上へ|下へ|削除|汎用加速を含める|必要|不足|計算が不完全|マイシティでレベルを入力|ゲーム内で条件を確認|目標なし|計画を保存できません|加速|完了|前提条件|概算の在庫|前の目標が未達|Globalプロフィールが必要|削除を確認|キャンセル|目標を削除|すべての目標',
 ko:'목표 대기열|자원을 배분해도 실제 보유량은 바뀌지 않습니다.|건설 추가|모집 추가|계획에 추가|위로|아래로|삭제|범용 가속 포함|필요|부족|계산 미완료|내 도시에서 레벨 입력|게임에서 조건 확인|목표 없음|계획을 저장하지 못했습니다|가속|완료|선행 조건|대략적인 보유량|이전 목표의 자원이 부족함|Global 프로필 필요|삭제 확인|취소|목표 삭제|모든 목표',
 th:'คิวเป้าหมาย|แบ่งทรัพยากรโดยไม่เปลี่ยนคลังจริง|เพิ่มการก่อสร้าง|เพิ่มการเกณฑ์ทหาร|เพิ่มในแผน|ขึ้น|ลง|ลบ|รวมตัวเร่งทั่วไป|ต้องใช้|ขาด|คำนวณไม่ครบ|ใส่ระดับในเมืองของฉัน|ตรวจเงื่อนไขในเกม|ไม่มีเป้าหมาย|บันทึกแผนไม่สำเร็จ|ตัวเร่ง|เสร็จแล้ว|เงื่อนไข|คลังโดยประมาณ|เป้าหมายก่อนหน้ายังไม่ครบ|ต้องมีโปรไฟล์ Global|ยืนยันการลบ|ยกเลิก|ลบเป้าหมาย|ทุกเป้าหมาย',
 tr:'Hedef sırası|Stokları dağıt; envanter değişmez.|İnşaat ekle|Asker alımı ekle|Plana ekle|Yukarı|Aşağı|Kaldır|Genel hızlandırmaları dahil et|Gerekli|Eksik|Eksik hesap|Şehrim’de seviyeleri gir|Koşulları oyunda kontrol et|Hedef yok|Plan kaydedilemedi|Hızlandırmalar|Tamamlandı|Ön koşullar|Yaklaşık stok|Önceki hedefler karşılanmadı|Global profil gerekli|Kaldırmayı onayla|İptal|Hedefi kaldır|Tüm hedefler',
 pl:'Kolejka celów|Rozdziel zapasy bez zmiany ekwipunku.|Dodaj budowę|Dodaj rekrutację|Dodaj do planu|W górę|W dół|Usuń|Uwzględnij uniwersalne przyspieszenia|Potrzeba|Brakuje|Niepełne obliczenie|Wpisz poziomy w Moim mieście|Sprawdź wymagania w grze|Brak celów|Nie zapisano planu|Przyspieszenia|Zakończone|Wymagania|Przybliżone zapasy|Wcześniejsze cele niepokryte|Wymagany profil Global|Potwierdź usunięcie|Anuluj|Usuń cel|Wszystkie cele',
 ms:'Giliran sasaran|Bahagikan bekalan tanpa mengubah inventori.|Tambah binaan|Tambah pengambilan|Tambah pada pelan|Naik|Turun|Buang|Sertakan pecutan universal|Diperlukan|Kekurangan|Kiraan tidak lengkap|Masukkan tahap di Bandar Saya|Semak syarat dalam permainan|Tiada sasaran|Pelan tidak dapat disimpan|Pecutan|Selesai|Prasyarat|Anggaran stok|Sasaran terdahulu belum diliputi|Perlu profil Global|Sahkan pembuangan|Batal|Buang sasaran|Semua sasaran',
 id:'Antrean target|Bagikan persediaan tanpa mengubah inventaris.|Tambah pembangunan|Tambah perekrutan|Tambah ke rencana|Naik|Turun|Hapus|Sertakan percepatan universal|Diperlukan|Kekurangan|Perhitungan belum lengkap|Isi level di Kota Saya|Periksa syarat dalam gim|Belum ada target|Rencana tidak dapat disimpan|Percepatan|Selesai|Prasyarat|Perkiraan stok|Target sebelumnya belum terpenuhi|Perlu profil Global|Konfirmasi penghapusan|Batal|Hapus target|Semua target',
  ka: "მიზნების რიგი|გაანაწილეთ მარაგი მიზნებს შორის. ინვენტარი უცვლელი დარჩება.|მშენებლობის დამატება|გაწვევის დამატება|გეგმაში დამატება|ზემოთ|ქვემოთ|მოშორება|უნივერსალური აჩქარების გათვალისწინება|საჭიროა|აკლია|არასრული გამოთვლა|შეიყვანეთ დონეები „ჩემს ქალაქში“|მოთხოვნები გადაამოწმეთ თამაშში|მიზნები არ არის|გეგმა ვერ შეინახა|აჩქარება|დასრულებულია|წინაპირობები|მარაგი შეფასებულია|წინა მიზნები რესურსებით დაფარული არ არის|საჭიროა Global-ის პროფილი|წაშლის დადასტურება|გაუქმება|მიზნის წაშლა|ყველა მიზანი"
 };
 function copy(lang){return (words[lang]||words.en).split('|');}
 function mount(host,opts) {
   const L=()=>copy(opts.lang()), doc=host.ownerDocument;
   const node=(tag,cl,text)=>{const e=doc.createElement(tag);if(cl)e.className=cl;if(text!=null)e.textContent=text;return e;};
   const control=(label,fn,disabled=false)=>{const b=node('button','gc-button',label);b.type='button';b.onclick=fn;b.disabled=disabled;return b;};
   const fmt=v=>new Intl.NumberFormat(opts.lang()==='zh'?'zh-Hant':opts.lang()).format(v);
   const time=v=>{const l=opts.lang()==='zh'?'zh-Hant':opts.lang(),out=[];for(const [scale,unit] of [[86400,'day'],[3600,'hour'],[60,'minute'],[1,'second']]){const n=Math.floor(v/scale);if(n||!out.length&&scale===1)out.push(new Intl.NumberFormat(l,{style:'unit',unit,unitDisplay:'short'}).format(n));v%=scale;}return out.join(' ');};
   let warning='', pending=null, expanded=null;
   function apply(cmd){warning=opts.change(cmd)?'':L()[15];pending=null;render();}
   function valuePairs(parent, rows, words, isTotal=false){
     const dl=node('dl','gc-matrix');
     for(const [key,r] of Object.entries(rows)){
       const row=node('div','gc-metric');const marker=(r.approximate?'≈ ':'')+(r.lowerBound&&r.missing>0?'≥ ':'');
       row.append(node('dt','',opts.resource(key)),node('dd','',words[9]+': '+(r.lowerBound&&isTotal?'≥ ':'')+fmt(r.needed)),node('dd','',words[10]+': '+(r.missing===null||r.lowerBound&&r.missing===0?'—':marker+fmt(r.missing))));
       dl.append(row);
     }
     if(dl.children.length)parent.append(dl);
   }
   function render(){
     const t=L(),snap=opts.snapshot(),value=globalThis.AOZCityGoals.parse(opts.get());
     const header=node('div','gc-header');header.append(node('h3','',t[0]),node('p','',t[1]));host.className='gc-panel';host.replaceChildren(header);
     if(opts.guestNotice)header.append(node('p','gc-note',opts.guestNotice));
     const status=node('p','gc-note');status.setAttribute('role','status');
     if(!snap||!value){status.textContent=t[15];host.append(status);return;}
     const buttons=node('div','gc-actions');buttons.append(control(t[2],opts.openBuild),control(t[3],opts.openRecruit));host.append(buttons);
     if(warning){status.textContent=warning;host.append(status)}
     if(!value.items.length){host.append(node('p','gc-note',t[14]));return;}
     const check=node('label','gc-switch');const cb=node('input');cb.type='checkbox';cb.checked=value.universal;cb.onchange=()=>apply({type:'universal',value:cb.checked});check.append(cb,node('span','',t[8]));host.append(check);
     let plan;
     try{plan=globalThis.AOZCityGoals.calculate(value,snap,opts.adapter());}
     catch{host.append(node('p','gc-note',t[11]));return;}
     const queue=node('ol','gc-list');
     if(!expanded)expanded=new Set(plan.slots.length?[plan.slots[0].item.id]:[]);
     for(const [i,row] of plan.slots.entries()){
       const g=row.item, card=node('li','gc-card'), cap=node('div','gc-card-head');
       const title=g.kind==='build'?opts.building(g.building)+' · '+fmt(g.target):opts.unit(g.unit)+' × '+fmt(g.quantity);
       cap.append(node('span','gc-order',fmt(i+1)),node('h4','',title));card.append(cap);
       if(row.blockedPrior)card.append(node('p','gc-note',t[20]));
       if(row.unavailable)card.append(node('p','gc-warn',t[12]));
       else if(row.incomplete||row.assumptions.length||row.times.some(x=>x.partial))card.append(node('p','gc-warn',t[11]));
       if(row.verification||row.assumptions.length)card.append(node('p','gc-note',t[13]));
       if(row.requirements.length)card.append(node('p','gc-note',t[18]+': '+row.requirements.map(r=>opts.requirement(r)+' '+fmt(r.level)).join(' · ')));
       const details=node('details','gc-goal-detail');
       details.open=expanded.has(g.id);
       details.ontoggle=()=>{if(details.open)expanded.add(g.id);else expanded.delete(g.id)};
       details.append(node('summary','',t[9]+' · '+t[10]));
       const content=node('div','gc-goal-content');details.append(content);
       const dependencies=row.tasks.filter(s=>g.kind!=='build'||s.key!==g.building);
       if(dependencies.length){const d=node('details','gc-detail');d.append(node('summary','',t[18]),node('p','',dependencies.map(s=>opts.building(s.key)+' '+fmt(s.level)).join(' · ')));content.append(d);}
       valuePairs(content,row.rows,t);
       for(const rt of row.times){
         if(!rt.needed)continue;const short=rt.missing===null||rt.lowerBound&&rt.missing===0?'—':(rt.estimated?'≈ ':'')+(rt.lowerBound&&rt.missing>0?'≥ ':'')+time(rt.missing);
         content.append(node('p','gc-note',t[16]+' · '+t[9]+': '+(rt.estimated?'≈ ':'')+time(rt.needed)+' · '+t[10]+': '+short));
       }
       if(!row.incomplete&&!row.unavailable&&!row.tasks.length&&!Object.keys(row.rows).length)content.append(node('p','gc-note',t[17]));
       if(content.children.length)card.append(details);
       const moves=node('div','gc-actions gc-moves');
       moves.append(control(t[5],()=>apply({type:'move',by:-1,id:g.id}),i===0),control(t[6],()=>apply({type:'move',by:1,id:g.id}),i===plan.slots.length-1));
       if(pending===g.id)moves.append(control(t[24],()=>apply({type:'remove',id:g.id})),control(t[23],()=>{pending=null;render()}));
       else moves.append(control(t[7],()=>{pending=g.id;render()}));
       card.append(moves);queue.append(card);
     }
     host.append(queue);
     if(Object.keys(plan.totals).length){const total=node('section','gc-total');total.append(node('h4','',t[25]));valuePairs(total,plan.totals,t,true);host.append(total);}
   }
   render();return Object.freeze({render});
 }
 globalThis.AOZCityGoalsUI=Object.freeze({mount,copy,locales:Object.freeze(Object.keys(words))});
})();
