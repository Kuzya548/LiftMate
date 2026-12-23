export const Lift = (() => {
  const pound = 0.45359237;
  const formulas = [
    {name: 'Эпли', factor: n => 1 + n / 30},
    {name: 'Бжицки', factor: n => 36 / (37 - n)},
    {name: 'Лэндер', factor: n => 100 / (101.3 - 2.67123 * n)}
  ];

  function maximum(weight, reps, index) {
    check(reps,1,15,true);
    check(weight,0.001,2000);
    return reps === 1 ? weight : weight * formulas[index].factor(reps);
  }

  function table(max, index) {
    return Array.from({length: 15}, (_, i) => max / maximum(1, i + 1, index));
  }

  function repetitions(weights, target) {
    return weights.filter(w => w + 1e-9 >= target).length;
  }

  function combinations(stock) {
    let choices = new Map([[0, {count: 0, pairs: []}]]);
    for (const {mass, count} of stock) {
      const next = new Map();
      for (const [sum, choice] of choices) {
        for (let n = 0; n <= Math.floor(count / 2); n++) {
          const weight = sum + mass * n;
          const total = choice.count + n;
          if (!next.has(weight) || next.get(weight).count > total) {
            next.set(weight, {count: total, pairs: [...choice.pairs, n]});
          }
        }
      }
      choices = next;
    }
    return choices;
  }

  function plates(target, bar, inventory) {
    // Keep pair weights integral without rounding fractional pounds to 8 places.
    // 8 denominations × 20 discs × 2000 kg × 10^10 stays below 2^53.
    const scale = 1e10;
    const stock = inventory.map(p => ({mass: Math.round(p.mass * scale), count: p.count}));
    const split = Math.floor(stock.length / 2);
    const left = combinations(stock.slice(0, split));
    const right = combinations(stock.slice(split));
    const sums = [...right.keys()].sort((a, b) => a - b);
    const goal = Math.round((target - bar) * scale);
    let best;
    for (const [sum, a] of left) {
      let lo = 0, hi = sums.length;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (2 * (sum + sums[mid]) < goal) lo = mid + 1;
        else hi = mid;
      }
      for (const j of [lo - 1, lo]) {
        if (j < 0 || j >= sums.length) continue;
        const b = right.get(sums[j]);
        const added = 2 * (sum + sums[j]);
        const distance = Math.abs(goal - added);
        const count = a.count + b.count;
        if (!best || distance < best.distance ||
            (distance === best.distance && (added < best.added ||
             (added === best.added && count < best.count)))) {
          best = {distance, added, count, pairs: [...a.pairs, ...b.pairs]};
        }
      }
    }
    return {weight: bar + best.added / scale, pairs: best.pairs, exact: best.distance <= 100};
  }

  function platePlan(target,bar,stock) {
    check(stock.length,0,8,true);
    const plan = plates(target,bar,stock.map(({kg,pieces}) => ({
      mass:check(kg,0.001,2000), count:check(pieces,0,20,true)
    })));
    return {kg:plan.weight, counts:plan.pairs, exact:plan.exact,
      pairs:plan.pairs.reduce((n,value) => n + value,0)};
  }

  function check(n,min,max,integer = false) {
    if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n)))
      throw new RangeError('Число вне допустимого диапазона.');
    return n;
  }

  function parseNumber(text) {
    const raw = text.trim().replace(',','.');
    if (!raw) throw new RangeError('Заполните поле.');
    if (!/^-?(?:\d+|\d*\.\d+)$/.test(raw) || !Number.isFinite(Number(raw)))
      throw new RangeError('Введите число, например 2,5.');
    return Number(raw);
  }

  function strength(lift,mass) {
    return lift / check(mass,0.001,2000);
  }

  function targetWeight(mass,ratio) {
    return mass * check(ratio,0.01,20);
  }

  const format = (n,digits=2) => n.toLocaleString('ru-RU',{maximumFractionDigits:digits,useGrouping:false});
  const toKg = (n,unit) => unit === 'lb' ? n*pound : n;
  const fromKg = (kg,unit) => unit === 'lb' ? kg/pound : kg;
  return {pound, formulas, maximum, table, repetitions, plates, platePlan,
    check, parseNumber, strength, targetWeight, format, toKg, fromKg};
})();
