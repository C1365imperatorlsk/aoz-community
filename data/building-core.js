'use strict';

const BuildingCore = (() => {
  const firstLevel = key => key === 'workshop' ? 13 : 1;

  function calculate(table, from, to, building) {
    const missing = [], review = [], known = [], total = [0, 0, 0, 0, 0];
    const requirements = {};
    let badges = 0;
    for (let level = Math.max(from + 1, firstLevel(building)); level <= to; level++) {
      const row = table[level];
      if (!row) {
        missing.push(level);
        continue;
      }
      known.push(level);
      if (row.status === 'review') review.push(level);
      row.cost.forEach((amount, index) => total[index] += amount);
      badges += row.badges || 0;
      for (const [key, required] of row.req) {
        requirements[key] = Math.max(requirements[key] || 0, required);
      }
    }
    return {missing, review, known, total, requirements, badges};
  }

  function floors(table, mainLevel) {
    const levels = {main: mainLevel};
    for (let level = 1; level <= mainLevel; level++) {
      for (const [key, required] of table.main[level]?.req || []) {
        levels[key] = Math.max(levels[key] || 0, required);
      }
    }

    let changed = true;
    while (changed) {
      changed = false;
      for (const [key, target] of Object.entries(levels)) {
        for (let level = 1; level <= target; level++) {
          for (const [dependency, required] of table[key]?.[level]?.req || []) {
            if (required > (levels[dependency] || 0)) {
              levels[dependency] = required;
              changed = true;
            }
          }
        }
      }
    }
    return levels;
  }

  function cityPlan(table, from, to, current, rootBuilding = 'main') {
    const levels = {...current, main: from};
    const targets = {}, steps = [], missing = [], review = [], cycles = [];
    const visiting = new Set(), total = [0, 0, 0, 0, 0];
    let badges = 0;

    function need(building, target) {
      targets[building] = Math.max(targets[building] || 0, target);
      if ((levels[building] || 0) >= target) return;
      const key = building + ':' + target;
      if (visiting.has(key)) {
        cycles.push(key);
        return;
      }
      visiting.add(key);
      for (let level = Math.max((levels[building] || 0) + 1, firstLevel(building)); level <= target; level++) {
        const row = table[building]?.[level];
        for (const [dependency, required] of row?.req || []) need(dependency, required);
        if ((levels[building] || 0) >= level) continue;
        const valid = Array.isArray(row?.cost) && row.cost.length === total.length &&
          row.cost.every(amount => Number.isFinite(amount) && amount >= 0);
        const needsReview = row?.status === 'review';
        if (!valid) {
          missing.push(building + ':' + level);
        } else {
          row.cost.forEach((amount, index) => total[index] += amount);
          badges += row.badges || 0;
          if (needsReview) review.push(building + ':' + level);
        }
        steps.push({
          k: building, l: level, cost: valid ? row.cost : null,
          badges: valid ? (row.badges || 0) : 0, review: needsReview
        });
        levels[building] = level;
      }
      visiting.delete(key);
    }

    need(rootBuilding, to);
    return {targets, steps, missing, review, cycles, total, badges};
  }

  return Object.freeze({calculate, floors, cityPlan});
})();

if (typeof module !== 'undefined') module.exports = BuildingCore;
