const CitySmartImport = (() => {
  'use strict';
  const digits = text => text.normalize('NFKC')
    .replace(/[٠-٩۰-۹]/g, c => String(c.charCodeAt(0) - (c <= '٩' ? 1632 : 1776)))
    .replace(/[−‐‑‒–—]/g, '-').replace(/٪/g, '%').replace(/٫/g, '.')
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
  function normalized(text) {
    return digits(text.toLowerCase()).replace(/ё/g, 'е').replace(/đ/g, 'd')
      .normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]/gu, '');
  }
  function decimal(input, lang, integer = false) {
    let text = input.trim().replace(/^([+-])\s+/, '$1');
    if (text.includes('٬')) {
      const grouped = text.match(/^([+-]?\d{1,3}(?:٬\d{3})+)(\.\d+)?$/u);
      if (!grouped) return null;
      text = grouped[1].replace(/٬/g, '') + (grouped[2] || '');
    }
    if (/\d[ '’]+\d/u.test(text)) {
      const grouped = text.match(/^([+-]?\d{1,3}(?:[ '’]+\d{3})+)([.,]\d+)?$/u);
      if (!grouped) return null;
      text = grouped[1].replace(/[ '’]/g, '') + (grouped[2] || '');
    }
    const sign = text.startsWith('-') ? '-' : '';
    text = text.replace(/^[+-]/, '');
    if (!/^\d[\d.,]*$/.test(text)) return null;
    if (integer) {
      if (/^\d{1,3}(?:,\d{3})+$/.test(text) || /^\d{1,3}(?:\.\d{3})+$/.test(text)) text = text.replace(/[.,]/g, '');
      if (!/^\d{1,15}$/.test(text)) return null;
    } else {
      const last = Math.max(text.lastIndexOf(','), text.lastIndexOf('.'));
      if (last !== -1) {
        const point = text[last], before = text.slice(0, last), after = text.slice(last + 1);
        if (!/^\d{1,8}$/.test(after)) return null;
        if (before.includes('.') || before.includes(',')) {
          const separator = point === '.' ? ',' : '\\.';
          if (!new RegExp('^\\d{1,3}(?:' + separator + '\\d{3})+$').test(before)) {
            if (CityImportDetails.profile(lang)?.commaGrouping) {
              if (/^\d{1,3}(?:,\d{3}){2,}$/.test(text)) text = text.replace(/,/g, '');
              else return null;
            } else return null;
          } else text = before.replace(/[.,]/g, '') + '.' + after;
        } else if (point === ',' && CityImportDetails.profile(lang)?.commaGrouping && after.length === 3 && before.length <= 3 && before !== '0') {
          // A comma with three decimals is ambiguous on these clients. Use the game convention.
          text = before + after;
        } else text = before + '.' + after;
      }
      if (!/^\d{1,15}(?:\.\d{1,8})?$/.test(text)) return null;
    }
    text = text.replace(/^0+(?=\d)/, '').replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
    return sign + text;
  }
  const numeric = "[+-]?\\s*\\d[\\d.,٬ '’]*";
  const hours = String.raw`(?:\/\s*(?:h(?:r|ora|our|od)?|ч(?:ас)?|g(?:iờ)?|س(?:اعة)?|小時|小时|sat|ora)|每小時|每小时)`;
  const seconds = String.raw`(?:s(?:ec(?:ond|ondo|undo)?)?|сек(?:унд[ыа]?)?|ث(?:انية)?|秒|giây)?\.?`;
  // OCR may return the visual, rather than logical, order of an RTL value.
  // Reorder only complete, explicit patterns; never invent a digit or a sign.
  function mirroredNumericText(text, unit, lang) {
    let m;
    if (unit === 'percent') {
      m = text.match(/^%\s*(\d[\d.,٬]*)\s*([+-])$/u);
      if (m) return m[2] + m[1] + '%';
    } else if (unit === 'integer' || unit === 'split') {
      if (unit === 'split') {
        m = text.match(/^(\d[\d.,٬]*)\s+(\d[\d.,٬]*)\s*([+-])$/u);
        if (m) {
          // Do not split an ambiguous thousands group into base and bonus.
          if (decimal(m[1] + ' ' + m[2], lang, true) !== null) return null;
          return m[1] + m[3] + m[2];
        }
      }
      m = text.match(/^(\d[\d.,٬]*)\s*([+-])$/u);
      if (m) return m[2] + m[1];
    } else if (unit === 'ratio') {
      m = text.match(/^(\d[\d.,٬]*)\s*\(\s*%\s*(\d[\d.,٬]*)\s*\)\s*([+-])$/u);
      if (m) return m[3] + m[1] + ' (' + m[2] + '%)';
    } else if (unit === 'interval') {
      // The RTL display may place the seconds suffix before the reversed fraction.
      m = text.match(/^([+-])\s*ث(?:انية)?\s*(\d{1,9})\s*\/\s*(\d{1,9})$/u);
      if (m) return m[1] + m[3] + '/' + m[2] + 'ث';
    } else if (unit === 'hourly') {
      m = text.match(/^(\d[\d.,٬]*)\s*\/\s*h\s+(\d[\d.,٬]*)\s*\/\s*h\s*([+-])$/iu);
      if (m) return m[1] + '/h' + m[3] + m[2] + '/h';
      m = text.match(/^(\d[\d.,٬]*)\s*\/\s*h\s*([+-])$/iu);
      if (m) return m[2] + m[1] + '/h';
    }
    return null;
  }
  function readValue(input, unit, lang, recognition = false) {
    if (typeof input !== 'string' || input.length > 100) return null;
    let text = digits(input).trim().replace(/\s+/g, ' ').replace(/\s+([%()])/g, '$1');
    let correction = false;
    if (recognition) {
      if (CityImportDetails.profile(lang)?.numericAdapter === 'arabic-mirrored') {
        const reordered = mirroredNumericText(text, unit, lang);
        if (reordered !== null) { text = reordered; correction = true; }
      }
      const clean = text.replace(/(?:\s*\([©®@]\)|[\s@®©|\[\]])+$/, '').trim();
      text = clean;
      if (unit === 'ratio') {
        const repaired = text.replace(/(\d\s*%\))\s*[©®@]\s*\)?\s*$/u, '$1');
        if (repaired !== text) { text = repaired; correction = true; }
      }
      // Chinese OCR can split the hourly unit into separate character boxes.
      if (lang === 'zh' && unit === 'hourly') {
        const repaired = text.replace(/(\d\s*(?:\/\s*|每\s*))小\s+([時时])/gu, '$1小$2');
        if (repaired !== text) { text = repaired; correction = true; }
      }
      // OCR can mix Latin and Cyrillic glyphs in the Russian seconds suffix.
      // Only normalize the exact suffix after a numeric interval; never edit digits.
      if (unit === 'interval' && CityImportDetails.profile(lang)?.repairSeconds) {
        const repaired = text.replace(/(\/\s*\d{1,9}\s*)[cс][eе][kк]\.?$/iu, '$1сек.');
        if (repaired !== text && !/сек\.?$/iu.test(text)) { text = repaired; correction = true; }
      }
      if (unit === 'ratio' && /\([^()]*%$/.test(text)) { text += ')'; correction = true; }
    }
    let match, entry;
    if (unit === 'ratio') {
      match = text.match(new RegExp('^(' + numeric + ')\\s*\\((' + numeric + ')%\\)$'));
      if (match) entry = {unit, value: decimal(match[1], lang), percent: decimal(match[2], lang)};
    } else if (unit === 'hourly' || unit === 'split') {
      const suffix = unit === 'hourly' ? '\\s*' + hours : '';
      match = text.match(new RegExp('^(' + numeric + ')' + suffix + '\\s*([+-]\\s*\\d[\\d.,٬ \'’]*)' + suffix + '$', 'iu'));
      if (match) entry = {unit, base: decimal(match[1], lang, unit === 'split'), bonus: decimal(match[2], lang, unit === 'split')};
      else {
        const single = text.match(new RegExp('^(' + numeric + ')' + suffix + '$', 'iu'));
        if (single) {
          const key = /^[+-]/.test(single[1].trim()) ? 'bonus' : 'base';
          entry = {unit, [key]: decimal(single[1], lang, unit === 'split')};
          correction = true;
        }
      }
      if (entry?.base?.startsWith('-')) return null;
    } else if (unit === 'interval') {
      match = text.match(new RegExp('^(' + numeric + ')\\s*\\/\\s*(\\d{1,9})\\s*' + seconds + '$', 'iu'));
      if (match && Number(match[2]) > 0) entry = {unit, value: decimal(match[1], lang), seconds: String(Number(match[2]))};
    } else if (unit === 'integer' || unit === 'percent') {
      const suffix = unit === 'percent' ? '%' : '';
      match = text.match(new RegExp('^(' + numeric + ')\\s*' + suffix + '$'));
      if (match) entry = {unit, value: decimal(match[1], lang, unit === 'integer')};
    }
    if (!entry || Object.values(entry).includes(null)) return null;
    if (recognition && ['percent', 'ratio'].includes(unit) && !/^[+-]/.test(text)) correction = true;
    if (recognition && /\d[.,]\d{3}(?:%|\/)/.test(text) && CityImportDetails.profile(lang)?.reviewComma && text.includes(',')) correction = true;
    return {entry, correction};
  }
  function format(entry, lang) {
    const [hour, second] = (CityImportDetails.profile(lang) || CityImportDetails.profile('en')).units;
    const signed = value => value.startsWith('-') ? value : '+' + value;
    if (entry.unit === 'hourly' || entry.unit === 'split') {
      const suffix = entry.unit === 'hourly' ? '/' + hour : '';
      return (entry.base === undefined ? '' : entry.base + suffix) + (entry.bonus === undefined ? '' : signed(entry.bonus) + suffix);
    }
    if (entry.unit === 'ratio') return signed(entry.value) + ' (' + entry.percent + '%)';
    if (entry.unit === 'interval') return signed(entry.value) + '/' + entry.seconds + ' ' + second;
    return signed(entry.value) + (entry.unit === 'percent' ? '%' : '');
  }
  function similarity(a, b) {
    if (a === b) return 1;
    const length = Math.max(a.length, b.length);
    if (length === 0 || Math.abs(a.length - b.length) > Math.ceil(length * .21)) return 0;
    let previous = Uint16Array.from({length: b.length + 1}, (_, i) => i);
    let row = new Uint16Array(b.length + 1);
    for (let i = 0; i < a.length; i++) {
      row[0] = i + 1;
      for (let j = 0; j < b.length; j++) row[j + 1] = Math.min(row[j] + 1, previous[j + 1] + 1, previous[j] + (a[i] !== b[j] ? 1 : 0));
      const swap = previous; previous = row; row = swap;
    }
    return 1 - previous[b.length] / length;
  }
  const screens = [CityImportDetails];
  function prepare(screen) {
    const titles = Object.fromEntries(screen.languages.map(lang => [lang, normalized(screen.title[lang])]));
    const dictionaries = Object.fromEntries(screen.languages.map(lang => {
      const labels = screen.stats.flatMap(stat =>
        [stat.labels[lang], ...(screen.aliases[stat.id]?.[lang] || [])].map(label => [normalized(label), stat]));
      const exact = new Map();
      for (const [label, stat] of labels) exact.set(label, exact.has(label) && exact.get(label) !== stat ? null : stat);
      return [lang, {labels, exact}];
    }));
    return {screen, titles, dictionaries};
  }
  const adapters = screens.map(prepare);
  function matchLabel(label, dictionary) {
    if (label.length < 2 || label.length > 130) return null;
    if (dictionary.exact.has(label)) {
      const stat = dictionary.exact.get(label);
      return stat ? {score: 1, stat} : null;
    }
    let best = null, next = 0;
    for (const [name, stat] of dictionary.labels) {
      const score = similarity(label, name);
      if (best?.stat === stat) {
        if (score > best.score) best.score = score;
      } else if (!best || score > best.score) {
        next = best?.score || 0; best = {score, stat};
      } else next = Math.max(next, score);
    }
    const minimum = label.length < 7 ? .83 : .82;
    return best && best.score >= minimum && (best.score === 1 ? next < 1 : best.score - next >= .035) ? best : null;
  }
  function observation(rows, preferred = 'en', hint, {mirrored = false} = {}) {
    const tokens = rows.slice(0, 160).map(row => ({...row, key: normalized(row.label.replace(/\b60[1l][0o]\b/giu, match =>
      /[а-я]/iu.test(row.label) ? 'бою' : match))}));
    const candidates = [];
    for (const {screen, titles, dictionaries} of adapters) {
      if (hint && screen.id !== hint.screen) continue;
      const voting = Object.entries(dictionaries).map(([lang, dictionary]) => {
        const title = tokens.some(row => row.key === titles[lang] || (row.header && row.key.includes(titles[lang])));
        const votes = new Set(tokens.filter(row => row.value && dictionary.exact.get(row.key)).map(row => dictionary.exact.get(row.key))).size;
        return {lang, dictionary, title, votes: votes + (title ? 2 : 0)};
      }).sort((a, b) => b.votes - a.votes);
      const strongest = voting[0].votes;
      for (const {lang, dictionary, title, votes} of voting) {
        if (hint && lang !== hint.lang) continue;
        if (mirrored && (screen.profile(lang)?.numericAdapter !== 'arabic-mirrored' || !title)) continue;
        if (!hint && !mirrored && strongest >= 3 && votes < strongest - 2) break;
        if (!votes && !tokens.some(row => row.value && row.key.length >= 5)) continue;
        const exact = new Map(), found = [];
        for (const row of tokens) {
          if (row.value === '' || (mirrored && !row.valueBox)) continue;
          const match = matchLabel(row.key, dictionary);
          if (!match) continue;
          const {stat, score} = match;
          const value = readValue(row.value, stat.unit, lang, true);
          const entry = value?.entry || null;
          if (entry) exact.set(stat.id, Math.max(exact.get(stat.id) || 0, score));
          found.push({stat, raw: row.value, entry, score, y: row.y, confidence: row.confidence, valueBox: row.valueBox,
            uncertain: !entry || value.correction || score < .9 || row.confidence < 55});
        }
        if (mirrored) {
          if (new Set(found.filter(row => row.score === 1).map(row => row.stat.id)).size < 3) continue;
        } else if (exact.size < (title || hint ? 1 : 3)) continue;
        const strength = [...exact.values()].reduce((a, b) => a + b, 0) + (title ? 1.5 : 0);
        candidates.push({screen: screen.id, lang, found, strength, title});
      }
    }
    candidates.sort((a, b) => b.strength - a.strength || Number(b.lang === preferred) - Number(a.lang === preferred));
    return candidates[0] || null;
  }
  const sameValue = (a, b) => JSON.stringify(a, ['unit', 'value', 'base', 'bonus', 'percent', 'seconds'], 0)
    ?.replace(/"-0"/g, '"0"') === JSON.stringify(b, ['unit', 'value', 'base', 'bonus', 'percent', 'seconds'], 0)?.replace(/"-0"/g, '"0"');
  // Equal evidence must not depend on screenshot upload order. This key is only a
  // display-order tie-breaker; conflicting readings still require explicit review.
  const readingKey = reading => reading.entry ? JSON.stringify(reading.entry,
    ['unit', 'value', 'base', 'bonus', 'percent', 'seconds']) : String(reading.raw ?? '');
  function compareReadingKeys(a, b) {
    const left = readingKey(a), right = readingKey(b);
    return left < right ? -1 : left > right ? 1 : 0;
  }
  function combine(observations) {
    const byId = new Map();
    observations.forEach((image, index) => {
      if (!image) return;
      const sourceIndex = image.sourceIndex ?? index;
      for (const row of image.found) {
        const {stat, entry, raw, score, uncertain} = row;
        if (!byId.has(stat.id)) byId.set(stat.id, {stat, readings: [], images: new Set()});
        const result = byId.get(stat.id);
        result.images.add(index);
        const identical = result.readings.find(r => entry ? sameValue(r.entry, entry) : !r.entry && r.raw === raw);
        if (identical) {
          identical.uncertain &&= uncertain;
          identical.score = Math.max(identical.score, score);
          identical.images.add(sourceIndex);
        } else result.readings.push({entry, raw, score, uncertain, lang: image.lang, images: new Set([sourceIndex])});
      }
    });
    return screens.flatMap(screen => screen.stats.filter(stat => byId.has(stat.id)).map(stat => {
      const result = byId.get(stat.id);
      result.readings.sort((a, b) => Number(Boolean(b.entry)) - Number(Boolean(a.entry)) || b.images.size - a.images.size || Number(a.uncertain) - Number(b.uncertain) || b.score - a.score || compareReadingKeys(a, b));
      const conflict = result.readings.filter(r => r.entry).length > 1;
      return {...result, conflict, review: conflict || result.readings[0].uncertain};
    }));
  }
  // Video readings from one recording are correlated. Distinct byte fingerprints
  // are corroboration, not independent votes or a guarantee of OCR correctness.
  function completeEntry(entry) {
    if (!entry) return false;
    const keys = {split:['base','bonus'],hourly:['base','bonus'],ratio:['value','percent'],
      interval:['value','seconds'],percent:['value'],integer:['value']}[entry.unit];
    return Boolean(keys && keys.every(key => typeof entry[key] === 'string' && entry[key].length));
  }
  function compatiblePartial(part, full) {
    if (!part || !full || part.unit !== full.unit || completeEntry(part)) return false;
    return ['value','base','bonus','percent','seconds'].every(key =>
      part[key] === undefined || part[key] === full[key] ||
      (part[key] === '-0' && full[key] === '0') || (part[key] === '0' && full[key] === '-0'));
  }
  function combineVideo(observations) {
    const rows = combine(observations);
    for (const row of rows) {
      // Full readings always outrank truncated readings, even when the latter
      // appear on more frames. Never manufacture a value by joining fragments.
      // Rank complete alternatives by distinct high-quality original-frame
      // corroboration. All alternatives remain visible; agreement is not proof.
      const evidence = new Map(row.readings.map(reading => [reading, new Set()]));
      const reviewEvidence = new Map(row.readings.map(reading => [reading, new Set()]));
      for (const image of observations) {
        if (!image?.frameFingerprint) continue;
        for (const reading of row.readings) {
          if (!completeEntry(reading.entry)) continue;
          // Secondary ranking only: exact, explicitly signed original readings
          // may guide manual review even below the automatic confidence threshold.
          // Recovery, contrast and repeated identical frames cannot inflate it.
          if (image.found.some(r => r.stat.id === row.stat.id && r.score === 1 &&
            r.confidence >= 65 && r.contrast !== true && !r.numericRetry && !r.bottomRetry &&
            !r.labelOnlyRetry && (!['percent','ratio'].includes(r.stat.unit) ||
              (typeof r.raw === 'string' && /^[+＋−–-]/u.test(r.raw.trim()))) &&
            sameValue(r.entry, reading.entry))) reviewEvidence.get(reading).add(image.frameFingerprint);
          if (image.found.some(r => r.stat.id === row.stat.id && r.score === 1 &&
            r.confidence >= 80 && !r.uncertain && r.videoEvidence === true &&
            sameValue(r.entry, reading.entry))) evidence.get(reading).add(image.frameFingerprint);
        }
      }
      const binaryReview=reading=>Number(observations.some(image=>image?.found.some(r=>r.stat.id===row.stat.id&&r.binaryReview===true&&r.uncertain&&sameValue(r.entry,reading.entry))));
      row.readings.sort((a,b) => Number(completeEntry(b.entry)) - Number(completeEntry(a.entry)) ||
        evidence.get(b).size - evidence.get(a).size ||
        binaryReview(b)-binaryReview(a) ||
        reviewEvidence.get(b).size - reviewEvidence.get(a).size);
      const first = row.readings[0], full = completeEntry(first.entry);
      const conflict = row.readings.slice(1).some(reading => reading.entry &&
        !sameValue(first.entry, reading.entry) && !(full && compatiblePartial(reading.entry, first.entry)));
      row.conflict = conflict;
      row.corroboratedFrames = evidence.get(first).size;
      row.incomplete = !full;
      row.review = !full || conflict || first.uncertain || row.corroboratedFrames < 2 || Boolean(binaryReview(first)&&!row.corroboratedFrames);
    }
    return rows;
  }
  return Object.freeze({observation, combine, combineVideo, completeEntry, readValue, format, sameValue, normalized});
})();
