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
  return {pound, formulas, maximum, table, repetitions,
    check, parseNumber, strength, targetWeight, format, toKg, fromKg};
})();
