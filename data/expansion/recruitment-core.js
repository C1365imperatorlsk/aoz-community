(function(root, make) {
  'use strict';
  const api = make();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AozRecruitmentCore = api;
})(typeof globalThis === 'object' ? globalThis : this, () => {
  'use strict';
  const MAX_QUANTITY = 100000000;
  const resourceKeys = ['food', 'oil', 'steel', 'minerals', 'biochemical'];
  const own = (o, k) => o !== null && typeof o === 'object' && Object.hasOwn(o, k);
  function asNumber(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value === 'string') {
      const normalized = value.normalize('NFKC').trim()
        .replace(/[٠-٩۰-۹๐-๙]/gu, c => String(c.charCodeAt(0) & 15))
        .replace(/[.,٫]/gu, '.').replace(/^−/u, '-');
      if (!/^-?\d+(?:[.]\d+)?$/.test(normalized)) return null;
      const n = Number(normalized);
      return Number.isFinite(n) ? n : null;
    }
    return null;
  }
  function integer(value) {
    const n = asNumber(value);
    return Number.isSafeInteger(n) && n >= 0 ? n : null;
  }
  function reading(value) {
    if (own(value, 'n')) return { n: integer(value.n), approx: value.approx === true };
    return { n: integer(value), approx: false };
  }
  // Conservative planning convention, not a reproduction of the game's live rounding.
  function speedEstimate(baseSeconds, speedPercent) {
    return Math.ceil(baseSeconds * 100 / (100 + speedPercent));
  }
  function quote(unit, options = {}) {
    const { quantity: rawQuantity, displayedCapacity, speedPercent, observedTotalSeconds,
      stock, speedups, includeUniversal = true } = options;
    const quantity = integer(rawQuantity);
    if (quantity === null || quantity === 0 || quantity > MAX_QUANTITY) throw new RangeError('quantity');
    const basePerUnit = integer(unit?.baseSeconds);
    if (basePerUnit === null || !basePerUnit || !Number.isSafeInteger(basePerUnit * quantity) || !unit?.cost || typeof unit.cost !== 'object') {
      throw new TypeError('unit');
    }
    const baseSeconds = basePerUnit * quantity;
    const capacity = displayedCapacity == null || displayedCapacity === '' ? null : integer(displayedCapacity);
    if ((displayedCapacity != null && displayedCapacity !== '' && capacity === null) || capacity === 0) throw new RangeError('displayedCapacity');
    let batches = null, fullBatches = null, remainder = null;
    if (capacity !== null) {
      fullBatches = Math.floor(quantity / capacity);
      remainder = quantity % capacity;
      batches = fullBatches + Number(remainder !== 0);
    }
    const cost = {}, resourceDeficit = {}, resourceApproximate = {};
    for (const key of resourceKeys) {
      if (!own(unit.cost, key)) continue;
      const perUnit = integer(unit.cost[key]);
      if (perUnit === null || !Number.isSafeInteger(perUnit * quantity)) throw new TypeError('unit.cost');
      if (!perUnit) continue;
      const balance = reading(own(stock, key) ? stock[key] : null);
      cost[key] = quantity * perUnit;
      resourceDeficit[key] = balance.n === null ? null : Math.max(0, cost[key] - balance.n);
      resourceApproximate[key] = balance.n !== null && balance.approx;
    }
    const speed = asNumber(speedPercent);
    if (speed !== null && (speed <= -100 || speed > 100000)) throw new RangeError('speedPercent');
    if (speed === null && speedPercent != null && speedPercent !== '') throw new RangeError('speedPercent');
    const observed = integer(observedTotalSeconds);
    if ((observedTotalSeconds != null && observedTotalSeconds !== '' && observed === null) || observed === 0) throw new RangeError('observedTotalSeconds');
    const estimated = speed === null ? null : capacity === null
      ? speedEstimate(baseSeconds, speed)
      : (fullBatches > 0 ? fullBatches * speedEstimate(basePerUnit * capacity, speed) : 0) + speedEstimate(basePerUnit * remainder, speed);
    if (estimated !== null && !Number.isSafeInteger(estimated)) throw new RangeError('estimatedSeconds');
    const durationSeconds = observed ?? estimated;
    const durationMode = observed !== null ? 'observed' : estimated !== null ? 'estimated' : 'base-only';
    const recruitment = reading(own(speedups, 'recruitment') ? speedups.recruitment : null);
    const universal = includeUniversal ? reading(own(speedups, 'universal') ? speedups.universal : null) : { n: 0, approx: false };
    const available = recruitment.n === null || universal.n === null ? null : recruitment.n + universal.n;
    if (available !== null && !Number.isSafeInteger(available)) throw new RangeError('speedups');
    return {
      quantity, cost, resourceDeficit, resourceApproximate,
      baseSeconds, estimatedSeconds: estimated, durationSeconds, durationMode,
      capacity, batches, fullBatches, remainder,
      speedupAvailableSeconds: available, speedupDeficitSeconds: available !== null && durationSeconds !== null
        ? Math.max(0, durationSeconds - available) : null,
      speedupApproximate: recruitment.approx || universal.approx || (estimated !== null && observed === null)
    };
  }
  return Object.freeze({ quote, MAX_QUANTITY, resourceKeys: Object.freeze(resourceKeys) });
});
