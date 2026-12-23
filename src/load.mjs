// A count is the number of discs on ONE side, pieces is total inventory.
export function totalKg(bar, stock, counts) {
  if (counts.length !== stock.length) throw new RangeError('Размер сборки не совпадает с инвентарём.');
  return stock.reduce((total, {kg,pieces}, i) => {
    const n = counts[i];
    if (!Number.isInteger(n) || n < 0 || 2*n > pieces) {
      throw new RangeError('Недостаточно блинов для симметричной сборки.');
    }
    return total + 2*n*kg;
  },bar);
}

export function changePair(stock, counts, index, step) {
  if (!stock[index] || ![1,-1].includes(step)) throw new RangeError('Некорректная пара.');
  const result = counts.slice();
  result[index] += step;
  totalKg(0,stock,result);
  return result;
}

// Compare by mass, even when rows were reordered or removed.
export function pairChanges(previous,current) {
  const masses = new Set([...previous.keys(),...current.keys()]);
  return [...masses].sort((a,b) => b-a).map(mass =>
    [mass,(current.get(mass) || 0) - (previous.get(mass) || 0)]);
}
