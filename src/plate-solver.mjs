// The buffer is owned by this WASM instance. No malloc or borrowed result
// views: each synchronous call copies the selected counts before returning.
export async function createPlateSolver(bytes) {
  const {instance} = await WebAssembly.instantiate(bytes);
  const {memory, plate_buffer, plate_solve} = instance.exports;
  if (typeof plate_solve !== 'function') throw new Error('Несовместимый модуль подбора');
  const data = new Float64Array(memory.buffer, plate_buffer(), 16);
  return function platePlan(targetKg, barKg, stock) {
    if (!Array.isArray(stock) || stock.length > 8 ||
        !Number.isFinite(targetKg) || !Number.isFinite(barKg)) {
      throw new RangeError('Проверьте вес и количество номиналов.');
    }
    for (let i = 0; i < stock.length; i++) {
      const row = stock[i];
      if (!Number.isFinite(row?.kg) || !Number.isInteger(row?.pieces))
        throw new RangeError('Некорректный номинал или количество блинов.');
      data[2*i] = row.kg;
      data[2*i+1] = row.pieces;
    }
    if (!plate_solve(targetKg,barKg,stock.length))
      throw new RangeError('Параметры штанги вне допустимого диапазона.');
    return {kg:data[0], exact:Boolean(data[1]), pairs:data[2],
      counts:Array.from(data.subarray(3,3+stock.length))};
  };
}

let pending;
export function loadPlateSolver() {
  pending ??= fetch(new URL('./plates.wasm',import.meta.url)).then(async response => {
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return createPlateSolver(await response.arrayBuffer());
  });
  return pending;
}
