/* Public cloud review: select a source per visible section, never by default. */
'use strict';
const HubConflictUI=(()=>{
 const words={
 ka:'აირჩიეთ ასლი|ამ მოწყობილობის ასლის შენარჩუნება|ღრუბლოვანი ასლის გამოყენება|არჩევანის გამოყენება|ორივე ასლის ჩამოტვირთვა|მონაცემები შეიცვალა. განახლებული ასლები შეამოწმეთ.|აპი შეიძლება ხელახლა ჩაიტვირთოს. ჯერ დაასრულეთ შეუნახავი ცვლილებები.',
 'en':'Choose a copy|Keep this device|Use the cloud copy|Apply choices|Download both copies|The data changed. Review the updated copies.|Applying may reload the app. Finish any unsaved edits first.',
 'ru':'Выбери копию|Оставить на этом устройстве|Взять из облака|Применить выбор|Скачать обе копии|Данные изменились. Сверь обновлённые копии.|При применении приложение может перезагрузиться. Сначала закончи несохранённые правки.',
 'es':'Elige una copia|Conservar la de este dispositivo|Usar la copia en la nube|Aplicar selección|Descargar ambas copias|Los datos cambiaron. Revisa las copias actualizadas.|La aplicación podría recargarse. Termina primero los cambios sin guardar.',
 'vi':'Chọn bản sao|Giữ bản trên thiết bị này|Dùng bản đám mây|Áp dụng lựa chọn|Tải cả hai bản sao|Dữ liệu đã đổi. Kiểm tra các bản sao mới.|Ứng dụng có thể tải lại. Hãy hoàn tất các chỉnh sửa chưa lưu trước.',
 'ar':'اختر نسخة|الاحتفاظ بنسخة هذا الجهاز|استخدام نسخة السحابة|تطبيق الاختيارات|تنزيل النسختين|تغيرت البيانات. راجع النسخ المحدّثة.|قد يُعاد تحميل التطبيق. أنهِ التعديلات غير المحفوظة أولًا.',
 'zh':'選擇副本|保留此裝置的副本|使用雲端副本|套用選擇|下載兩個副本|資料已變更。請檢查更新後的副本。|應用程式可能會重新載入，請先完成未儲存的編輯。',
 'zh-hans':'选择副本|保留此设备的副本|使用云端副本|应用选择|下载两个副本|数据已更改。请检查更新后的副本。|应用可能会重新加载，请先完成未保存的编辑。',
 'hr':'Odaberi kopiju|Zadrži kopiju na ovom uređaju|Upotrijebi kopiju u oblaku|Primijeni odabir|Preuzmi obje kopije|Podaci su promijenjeni. Provjeri ažurirane kopije.|Aplikacija se može ponovno učitati. Prvo dovrši nespremljene izmjene.',
 'it':'Scegli una copia|Mantieni la copia sul dispositivo|Usa la copia nel cloud|Applica le scelte|Scarica entrambe le copie|I dati sono cambiati. Controlla le copie aggiornate.|L’app potrebbe ricaricarsi. Completa prima le modifiche non salvate.',
 'pt':'Escolha uma cópia|Manter a cópia deste dispositivo|Usar a cópia na nuvem|Aplicar escolhas|Baixar as duas cópias|Os dados mudaram. Revise as cópias atualizadas.|O aplicativo pode recarregar. Termine primeiro as alterações não salvas.',
 'de':'Kopie auswählen|Kopie auf diesem Gerät behalten|Cloud-Kopie verwenden|Auswahl anwenden|Beide Kopien herunterladen|Die Daten wurden geändert. Prüfe die neuen Kopien.|Die App wird eventuell neu geladen. Schließe ungespeicherte Änderungen zuerst ab.',
 'nl':'Kies een kopie|Kopie op dit apparaat behouden|Cloudkopie gebruiken|Keuzes toepassen|Beide kopieën downloaden|De gegevens zijn gewijzigd. Controleer de nieuwe kopieën.|De app kan opnieuw laden. Rond niet-opgeslagen wijzigingen eerst af.',
 'fr':'Choisir une copie|Garder la copie de cet appareil|Utiliser la copie du cloud|Appliquer les choix|Télécharger les deux copies|Les données ont changé. Vérifie les copies mises à jour.|L’application peut se recharger. Termine d’abord les modifications non enregistrées.',
 'ja':'コピーを選択|この端末のコピーを保持|クラウドのコピーを使用|選択を適用|両方のコピーをダウンロード|データが変わりました。更新されたコピーを確認してください。|アプリが再読み込みされることがあります。先に未保存の編集を終えてください。',
 'ko':'사본 선택|이 기기의 사본 유지|클라우드 사본 사용|선택 적용|두 사본 다운로드|데이터가 변경되었습니다. 업데이트된 사본을 확인하세요.|앱이 다시 로드될 수 있습니다. 저장하지 않은 편집을 먼저 끝내세요.',
 'th':'เลือกสำเนา|เก็บสำเนาบนอุปกรณ์นี้|ใช้สำเนาบนคลาวด์|ใช้ตัวเลือก|ดาวน์โหลดทั้งสองสำเนา|ข้อมูลเปลี่ยนไปแล้ว โปรดตรวจสอบสำเนาล่าสุด|แอปอาจโหลดใหม่ โปรดทำการแก้ไขที่ยังไม่ได้บันทึกให้เสร็จก่อน',
 'tr':'Bir kopya seç|Bu cihazdaki kopyayı tut|Bulut kopyasını kullan|Seçimleri uygula|İki kopyayı indir|Veriler değişti. Güncellenen kopyaları incele.|Uygulama yeniden yüklenebilir. Önce kaydedilmemiş düzenlemeleri tamamla.',
 'pl':'Wybierz kopię|Zachowaj kopię na tym urządzeniu|Użyj kopii z chmury|Zastosuj wybory|Pobierz obie kopie|Dane się zmieniły. Sprawdź aktualne kopie.|Aplikacja może się przeładować. Najpierw zakończ niezapisane zmiany.',
 'ms':'Pilih salinan|Kekalkan salinan peranti ini|Gunakan salinan awan|Gunakan pilihan|Muat turun kedua-dua salinan|Data telah berubah. Semak salinan terkini.|Aplikasi boleh dimuatkan semula. Selesaikan suntingan yang belum disimpan dahulu.',
 'id':'Pilih salinan|Simpan salinan di perangkat ini|Gunakan salinan cloud|Terapkan pilihan|Unduh kedua salinan|Data berubah. Periksa salinan terbaru.|Aplikasi mungkin dimuat ulang. Selesaikan perubahan yang belum disimpan terlebih dahulu.'
 };
 const groups={
  aozHubManualLang:'language',aozHubLang:'language',aozHubWinterDisabled_v1:'home','aoz.tactical.home.v1':'home',
  aozHubBuildSpeedBonus:'build',aozCityCenter_v1:'build',aozTitanLastCalculation_v1:'titan',aozPlanePlannerV1:'plane',
  aozPlaneDevelopmentV2:'plane',aozTechnologyPlannerV1:'tech',aozOfficerHubV2:'officer',aozOfficerPlannerV1:'officer',
  aozIslandPreviewV1:'island',aozEmpressPlanner_v1:'titan',aozEmpressDevelopmentV1:'titan',aozSpiritDevelopmentV1:'titan',
  'aoz-biolab-plan-v1':'biolab',aozMessageEditor_v1:'editor',aozMyCity_v1:'city','aozInventory_v1:global':'city','aozInventory_v1:v3':'city'
 };
 const en={language:'Language',home:'Home screen',build:'Construction',titan:'Titans',plane:'Aircraft',tech:'Technology',officer:'Officers',island:'Island',biolab:'Biolab',editor:'Message editor',city:'My City'};
 function mount(host,{review,locale,title,disabled=false,apply,download,draft}){
  const t=(words[locale]||words.en).split('|'), node=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el};
  const byGroup=new Map();
  for(const key of review.conflicts){
    const group=groups[key];
    if(!group)throw Error('unlabelled-conflict');
    if(!byGroup.has(group))byGroup.set(group,[]);
    byGroup.get(group).push(key);
  }
  const picks=draft??Object.create(null);
  const form=node('form');
  form.append(node('p',review.stale?t[5]:t[6]));
  const save=node('button',t[3]);save.type='submit';
  function state(){save.disabled=disabled||[...byGroup.keys()].some(g=>!picks[g]);}
  for(const [group] of byGroup){
    const field=node('label',title(group)||en[group]), select=node('select');
    select.dataset.syncGroup=group;
    for(const [id,i] of [['',0],['local',1],['cloud',2]]){
      const o=node('option',t[i]);o.value=id;select.append(o);
    }
    select.value=picks[group]||'';select.disabled=disabled;
    select.onchange=()=>{picks[group]=select.value;state();};field.append(select);form.append(field);
  }
  const backup=node('button',t[4]);backup.type='button';backup.disabled=disabled;backup.onclick=download;
  form.append(backup,save);state();
  form.onsubmit=e=>{
    e.preventDefault();if(save.disabled)return;
    const selected=Object.fromEntries([...byGroup].flatMap(([group,keys])=>keys.map(key=>[key,picks[group]])));
    apply(selected);
  };
  host.replaceChildren(form);host.hidden=false;
 }
 return Object.freeze({mount});
})();
