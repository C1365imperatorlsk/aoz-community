/* A verified preview host supplies account-scoped storage before app initialization. */
'use strict';
const HubPreferenceStorage = (() => {
  let host=globalThis;
  try {
    for(let i=0;i<4;i++){
      if(host.AOZ_HUB_GUEST_SESSION===true){
        // Guest edits never enter shared or account-specific browser storage.
        if(!host.AOZ_HUB_GUEST_STORAGE){
          const values=new Map();
          host.AOZ_HUB_GUEST_STORAGE=Object.freeze({
            sessionOnly:true,
            getItem:key=>values.get(key)??null,
            setItem:(key,value)=>values.set(key,String(value)),
            removeItem:key=>values.delete(key)
          });
        }
        return host.AOZ_HUB_GUEST_STORAGE;
      }
      if(host.AOZ_HUB_SYNC_PREVIEW===true && host.AOZ_HUB_SYNC_STORAGE)return host.AOZ_HUB_SYNC_STORAGE;
      if(!host.parent||host.parent===host||host.parent.location.origin!==globalThis.location.origin)break;
      host=host.parent;
    }
  } catch {}
  return {
    getItem:key=>globalThis.localStorage.getItem(key),
    setItem:(key,value)=>globalThis.localStorage.setItem(key,value),
    removeItem:key=>globalThis.localStorage.removeItem(key)
  };
})();

// The guest adapter belongs to the page lifetime, including when shared with a child frame.
const HubGuestNotice = (() => {
  const messages = {
    ru: 'В гостевом режиме изменения действуют только до закрытия приложения.',
    en: 'Guest edits last only until you close the app.',
    es: 'Los cambios de invitado solo duran hasta que cierres la aplicación.',
    vi: 'Thay đổi của khách chỉ có hiệu lực cho đến khi đóng ứng dụng.',
    ar: 'تبقى تعديلات الضيف حتى إغلاق التطبيق فقط.',
    zh: '訪客的變更只會保留到關閉應用程式為止。',
    'zh-hans': '访客的更改只会保留到关闭应用时。',
    hr: 'Promjene u gostujućem načinu traju samo dok ne zatvorite aplikaciju.',
    it: 'Le modifiche come ospite durano solo fino alla chiusura dell’app.',
    pt: 'As alterações de convidado duram apenas até fechar o aplicativo.',
    de: 'Änderungen als Gast bleiben nur bis zum Schließen der App erhalten.',
    nl: 'Wijzigingen als gast blijven bewaard totdat je de app sluit.',
    fr: 'En mode invité, les modifications durent seulement jusqu’à la fermeture de l’application.',
    ja: 'ゲストの変更はアプリを閉じるまでの間だけ保持されます。',
    ko: '게스트로 변경한 내용은 앱을 닫을 때까지만 유지됩니다.',
    th: 'การแก้ไขในโหมดผู้เยี่ยมชมจะอยู่จนกว่าจะปิดแอปเท่านั้น',
    tr: 'Misafir olarak yaptığın değişiklikler yalnızca uygulamayı kapatana kadar kalır.',
    pl: 'Zmiany gościa są przechowywane tylko do zamknięcia aplikacji.',
    ms: 'Perubahan tetamu hanya kekal sehingga anda menutup aplikasi.',
    id: 'Perubahan sebagai tamu hanya bertahan sampai aplikasi ditutup.',
  ka: "სტუმრის ცვლილებები მხოლოდ ამ სესიაში ინახება. გამოსვლამდე შეინახეთ სარეზერვო ასლი."
  };
  function describe(group, text, id) {
    const hint = document.createElement('p');
    hint.className = 'hubGuestHint'; hint.id = id; hint.textContent = text;
    group.prepend(hint);
    group.setAttribute('role', 'group');
    group.setAttribute('aria-describedby', id);
    for (const control of group.querySelectorAll('select,input')) {
      const previous = control.getAttribute('aria-describedby');
      control.setAttribute('aria-describedby', previous ? previous + ' ' + id : id);
    }
  }
  return {text: locale => messages[locale] || messages.en, describe};
})();
