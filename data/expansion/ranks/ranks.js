import { ranks, canonicalRankNames } from './data.js';
import { rankCopy, rankLocalNames } from './locales.js';

export { ranks, rankCopy, canonicalRankNames };

export function rankLocale(value) {
  const tag = String(value ?? '').trim().toLowerCase().replace(/_/g, '-');
  if (/^zh-(hans|cn|sg|my)(-|$)/.test(tag)) return 'zh-hans';
  const base = tag.split('-')[0];
  return Object.hasOwn(rankCopy, base) ? base : 'en';
}

export function rankAt(level) {
  return Number.isInteger(level) && level >= 1 && level <= ranks.length
    ? ranks[level - 1] : null;
}

export function rankName(level, lang) {
  if (!rankAt(level)) return '';
  const code = rankLocale(lang);
  return (rankLocalNames[code] ?? canonicalRankNames[code] ?? canonicalRankNames.en)[level - 1];
}

export function rankStats(level, lang) {
  const row = rankAt(level);
  if (!row) return null;
  const tag = ({ zh: 'zh-Hant', 'zh-hans': 'zh-Hans', pt: 'pt-BR' })[rankLocale(lang)] || rankLocale(lang);
  const count = new Intl.NumberFormat(tag);
  const pct = new Intl.NumberFormat(tag, { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' });
  return [count.format(row.merit), pct.format(row.attackPermille / 1000), pct.format(row.hpPermille / 1000), (row.fleetUnits ? '+' : '') + count.format(row.fleetUnits)];
}

const cssLink = 'aoz-ranks-css';
export function mount(root, opts = {}) {
  if (!root || typeof root.replaceChildren !== 'function') throw new TypeError('Ranks root required');
  const doc = root.ownerDocument;
  if (!doc.getElementById(cssLink)) {
    const link = doc.createElement('link');
    link.id = cssLink;
    link.rel = 'stylesheet';
    link.href = new URL('./ranks.css?v=2', import.meta.url).href;
    doc.head.append(link);
  }

  let level = 1;
  let localeOverride;
  let panelOpen = false;
  const node = (tag, cls = '', text = '') => {
    const el = doc.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  };
  const outer = node('section', 'aoz-ranks');
  const title = node('h2', 'ranks-title');
  const intro = node('p', 'ranks-intro');
  const detail = node('div', 'ranks-detail');
  const head = node('div', 'ranks-head');
  const controls = node('div', 'ranks-controls');
  const left = node('button', 'ranks-nav');
  const right = node('button', 'ranks-nav');
  const choose = node('button', 'ranks-choose');
  const grid = node('div', 'ranks-grid');
  const summary = node('dl', 'ranks-summary');
  [left, choose, right].forEach(button => { button.type = 'button'; });
  choose.setAttribute('aria-expanded', 'false');
  head.setAttribute('aria-live', 'polite');
  summary.setAttribute('aria-live', 'polite');
  grid.hidden = true;

  const format = locale => new Intl.NumberFormat(({ zh: 'zh-Hant', 'zh-hans': 'zh-Hans', pt: 'pt-BR' })[locale] || locale);
  const custom={ru:'Иллюстрация Hub',en:'Hub illustration',es:'Ilustración de Hub',vi:'Minh họa Hub',ar:'رسم من Hub',zh:'Hub 插畫','zh-hans':'Hub 插画',hr:'Ilustracija Huba',it:'Illustrazione di Hub',pt:'Ilustração do Hub',de:'Hub-Illustration',nl:'Hub-illustratie',fr:'Illustration du Hub',ja:'Hubイラスト',ko:'Hub 일러스트',th:'ภาพประกอบจาก Hub',tr:'Hub çizimi',pl:'Ilustracja Hub',ms:'Ilustrasi Hub',id:'Ilustrasi Hub'};
  function art(row) {
    if (row.icon || row.level>=16) {
      const img = node('img', 'ranks-symbol');
      img.src = new URL(row.icon || './icons/hub-rank-'+row.level+'.svg', import.meta.url).href;
      img.alt = '';
      img.width = 120;
      img.height = 120;
      if(!row.icon)img.dataset.hubArt='';
      img.loading = 'lazy';
      return img;
    }
    const mark = node('span', 'ranks-symbol ranks-numeric', String(row.level));
    mark.setAttribute('aria-hidden', 'true');
    return mark;
  }

  function render() {
    const proposed = localeOverride ?? (typeof opts.lang === 'function' ? opts.lang() : opts.lang) ?? doc.documentElement.lang;
    const locale = rankLocale(proposed);
    const labels = rankCopy[locale];
    const row = rankAt(level);
    const number = format(locale);
    outer.lang = ({zh:'zh-Hant','zh-hans':'zh-Hans',pt:'pt-BR'})[locale] || locale;
    outer.dir = locale === 'ar' ? 'rtl' : 'ltr';
    title.textContent = labels[0];
    intro.textContent = labels[1];
    left.textContent = locale === 'ar' ? '›' : '‹';
    right.textContent = locale === 'ar' ? '‹' : '›';
    left.title = labels[8];
    right.title = labels[9];
    left.setAttribute('aria-label', labels[8]);
    right.setAttribute('aria-label', labels[9]);
    left.disabled = level === 1;
    right.disabled = level === ranks.length;
    choose.textContent = labels[7];
    choose.setAttribute('aria-expanded', String(panelOpen));
    const detailText = node('div', 'ranks-head-text');
    detailText.append(node('small', '', labels[2] + ' ' + number.format(level) + ' / ' + number.format(ranks.length)), node('h3', '', rankName(level, locale)));
    if(!row.icon&&row.level>=16)detailText.append(node('small','ranks-illustration',custom[locale]||custom.en));
    head.replaceChildren(art(row), detailText);
    const vals = rankStats(level, locale);
    summary.replaceChildren(...vals.map((value, j) => {
      const card = node('div', j ? 'ranks-stat' : 'ranks-stat ranks-merit');
      card.append(node('dt', '', labels[j + 3]), node('dd', '', value));
      return card;
    }));
    grid.hidden = !panelOpen;
    if (panelOpen) {
      grid.replaceChildren(...ranks.map(candidate => {
        const name = rankName(candidate.level, locale);
        const button = node('button', 'ranks-level');
        button.type = 'button';
        button.setAttribute('aria-pressed', String(candidate.level === level));
        button.setAttribute('aria-label', number.format(candidate.level) + ' · ' + name);
        button.title = name;
        button.append(art(candidate), node('span', '', number.format(candidate.level)));
        button.onclick = () => {
          level = candidate.level;
          panelOpen = false;
          render();
          choose.focus({ preventScroll:true });
        };
        return button;
      }));
    } else {
      grid.replaceChildren();
    }
  }

  function closePicker(restoreFocus) {
    if (!panelOpen) return;
    panelOpen = false;
    grid.hidden = true;
    grid.replaceChildren();
    choose.setAttribute('aria-expanded', 'false');
    if (restoreFocus) choose.focus({preventScroll:true});
  }

  left.onclick = () => { if (level > 1) { level -= 1; render(); } };
  right.onclick = () => { if (level < ranks.length) { level += 1; render(); } };
  choose.onclick = event => {
    panelOpen = !panelOpen;
    render();
    if (panelOpen) doc.defaultView?.HubReveal?.opened(event, choose, grid, reason => closePicker(reason === 'escape'));
  };
  grid.onkeydown = e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closePicker(true);
    }
  };
  controls.append(left, choose, right);
  detail.append(head, summary, controls, grid);
  outer.append(title, intro, detail);
  root.replaceChildren(outer);
  render();
  return {
    setLanguage(lang) { localeOverride = lang; render(); },
    destroy() { outer.remove(); }
  };
}
