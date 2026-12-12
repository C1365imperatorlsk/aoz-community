/* A draft language is not selectable until every player-facing surface is ready. */
const HubLocales = (() => {
  'use strict';
  const all = Object.freeze([
    ['ru','ru','Русский','🇷🇺',true],
    ['en','en','English','🇺🇸',true],
    ['es','es','Español','🇪🇸',true],
    ['vi','vi','Tiếng Việt','🇻🇳',true],
    ['ar','ar','العربية','🇸🇦',true,'rtl'],
    ['zh','zh-Hant','繁體中文','🇹🇼',true],
    ['hr','hr','Hrvatski','🇭🇷',true],
    ['it','it','Italiano','🇮🇹',true],
    ['pt','pt-BR','Português (Brasil)','🇧🇷',true],
    ['de','de','Deutsch','🇩🇪',false],
    ['nl','nl','Nederlands','🇳🇱',false],
    ['fr','fr','Français','🇫🇷',false],
    ['zh-hans','zh-Hans','简体中文','🇨🇳',false],
    ['ja','ja','日本語','🇯🇵',false],
    ['ko','ko','한국어','🇰🇷',false],
    ['th','th','ภาษาไทย','🇹🇭',false],
    ['tr','tr','Türkçe','🇹🇷',false],
    ['pl','pl','Polski','🇵🇱',false],
    ['ms','ms','Bahasa Melayu','🇲🇾',false],
    ['id','id','Bahasa Indonesia','🇮🇩',false],
    ['ka','ka','ქართული','🇬🇪',true]
  ].map(([id,tag,label,flag,released,direction='ltr']) => Object.freeze({id,tag,label,flag,released:true,direction})));
  const available = Object.freeze(all.filter(x => x.released));
  const supported = Object.freeze(available.map(x => x.id));
  const known = new Set(all.map(x => x.id));
  const active = new Set(supported);
  function identify(value) {
    if (typeof value !== 'string') return '';
    const tag = value.trim().toLowerCase().replace(/_/g,'-');
    if (!/^[a-z]{2,3}(?:-[a-z0-9]{1,8})*$/.test(tag)) return '';
    // Existing stored "zh" always means Traditional. Explicit script beats region.
    if (tag === 'zh' || /^zh-hant(?:-|$)/.test(tag)) return 'zh';
    if (/^zh-hans(?:-|$)/.test(tag)) return 'zh-hans';
    if (/^zh-(tw|hk|mo)(?:-|$)/.test(tag)) return 'zh';
    if (/^zh-(cn|sg|my)(?:-|$)/.test(tag)) return 'zh-hans';
    const primary = tag.split('-')[0];
    if (primary === 'in') return 'id'; // Legacy Android tag for Indonesian.
    return primary !== 'zh' && known.has(primary) ? primary : '';
  }
  function normalize(value) {
    const id = identify(value);
    return active.has(id) ? id : '';
  }
  function pick(manual, legacy, telegram, browser) {
    const preferred = normalize(manual);
    if (preferred) return preferred;
    const previous = normalize(legacy);
    if (previous && previous !== 'ru') return previous;
    if (typeof telegram === 'string' && telegram.trim()) return normalize(telegram) || 'en';
    for (const value of browser || []) {
      const candidate = normalize(value);
      if (candidate) return candidate;
    }
    return 'en';
  }
  function languageTag(id) {
    return all.find(locale => locale.id === id)?.tag || 'en';
  }
  // The deployed sync contract accepts only its original language values.
  // Keep the new client preference in the existing device storage adapter.
  const devicePreferenceKey = 'aozHubDeviceLocale_v1';
  function preference(storage) {
    const device = storage.getItem(devicePreferenceKey);
    if (device === 'auto' || device === 'ka') return device;
    const manual = normalize(storage.getItem('aozHubManualLang'));
    const legacy = normalize(storage.getItem('aozHubLang'));
    return manual || (legacy !== 'ru' ? legacy : '') || 'auto';
  }
  function pickStored(storage, telegram, browser) {
    let chosen = 'auto';
    try { chosen = preference(storage); } catch {}
    return pick(chosen, '', telegram, browser);
  }
  function savePreference(storage, id) {
    if (id === 'auto' || id === 'ka') {
      storage.setItem(devicePreferenceKey, id);
      return;
    }
    if (!active.has(id)) return;
    storage.setItem('aozHubManualLang', id);
    storage.setItem('aozHubLang', id);
    storage.removeItem(devicePreferenceKey);
  }
  return Object.freeze({all, available, supported, identify, normalize, pick, languageTag, preference, pickStored, savePreference});
})();
