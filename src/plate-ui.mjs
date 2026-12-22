import {totalKg, changePair} from './load.mjs';

const fmt = value => value.toLocaleString('ru-RU',{maximumFractionDigits:6,useGrouping:false});
const number = el => Number(el.value.trim().replace(',','.'));
const shade = kg => kg >= 20 ? 'blue' : kg >= 10 ? 'gold' : kg >= 5 ? 'green' : kg >= 2 ? 'red' : 'grey';

// platePlan(targetKg, barKg, [{kg,pieces}]) -> {counts: number[]} | null
export function mountPlates(root,{inventory, platePlan, initialBar = 20, examples = []}) {
  const find = name => root.querySelector('[data-part="'+name+'"]');
  root.classList.add('plate-ui');
  root.innerHTML = `
    <div class="equipment">
      <div class="row"><h2>Оборудование</h2>
        <button data-part="reset" type="button">Сбросить</button>
      </div>
      <form data-part="form" autocomplete="off">
        <div class="fields">
          <label>Цель, кг<input data-part="target" inputmode="decimal" placeholder="Например, 70" required></label>
          <label>Гриф, кг<input data-part="bar" inputmode="decimal" required></label>
        </div>
        <button type="submit" class="primary">Подобрать блины</button>
      </form>
      <p>Примеры со стандартным набором</p>
      <div class="presets" data-part="examples"></div>
      <details data-part="inventory">
        <summary>Доступные блины</summary>
        <div class="stock-row captions"><span>Вес, кг</span><span>Всего, шт.</span></div>
        <div data-part="stock"></div>
        <button data-part="add" type="button">+ Добавить номинал</button>
        <p>Укажите общее число блинов. Для каждой пары нужны два одинаковых блина.</p>
      </details>
    </div>
    <div class="assembly">
      <div class="readout" aria-live="polite">
        <span>Вес штанги</span>
        <strong data-part="weight"></strong>
        <div data-part="notice"></div>
      </div>
      <div class="barbell" role="img" aria-label="Симметричная загрузка штанги">
        <div data-part="left" class="sleeve"></div><div class="shaft"></div>
        <div data-part="right" class="sleeve"></div>
      </div>
      <h3>На одну сторону <span data-part="subtotal"></span></h3>
      <div data-part="list" aria-live="polite"></div>
      <h3>Изменить вручную</h3>
      <div data-part="pairs"></div>
    </div>`;

  const barInput = find('bar');
  const targetInput = find('target');
  const rows = find('stock');
  find('inventory').open = matchMedia('(min-width: 761px)').matches;
  let counts = [];
  let targetKg = null;
  let message = '';

  function equipment() {
    const bar = number(barInput);
    const stock = [...rows.children].map(row => {
      const [mass,quantity] = row.querySelectorAll('input');
      return {kg:number(mass),pieces:quantity.value.trim() ? number(quantity) : NaN};
    });
    if (!Number.isFinite(bar) || bar <= 0 ||
      stock.some(s => !Number.isFinite(s.kg) || s.kg <= 0 ||
        !Number.isSafeInteger(s.pieces) || s.pieces < 0)) return null;
    return {bar,stock};
  }

  function render() {
    const equipmentState = equipment();
    find('add').disabled = rows.childElementCount >= 8;
    if (!equipmentState) {
      find('weight').textContent = '—';
      find('notice').textContent = 'Проверьте вес грифа, номиналы и количество блинов.';
      for (const id of ['left','right','pairs','list','subtotal']) find(id).replaceChildren();
      return;
    }
    const {bar,stock} = equipmentState;
    const kg = totalKg(bar,stock,counts);
    find('subtotal').textContent = '· ' + fmt((kg-bar)/2) + ' кг';
    find('weight').innerHTML = `${fmt(kg)} <span>кг</span>`;
    find('notice').textContent = message || (targetKg > 0 ?
      Math.abs(targetKg-kg) < 1e-8 ? 'Цель достигнута' :
      `Цель ${fmt(targetKg)} кг · ${kg < targetKg ? 'не хватает' : 'сверх цели'} ${fmt(Math.abs(targetKg-kg))} кг`
      : 'Ручная сборка');
    const sorted = stock.map((s,i) => ({...s,i})).sort((a,b) => b.kg-a.kg);
    const loaded = sorted.filter(s => counts[s.i]);
    const discs = loaded.map(({kg,i}) => {
      // Group very large inventories visually. Exact counts remain in the list.
      const size = Math.min(100,30 + Math.sqrt(kg)*15);
      return `<i class="${shade(kg)}" style="height:${size}%"></i>`.repeat(Math.min(30,counts[i]));
    }).join('');
    find('left').innerHTML = find('right').innerHTML = discs;
    find('list').innerHTML = loaded.map(({kg,i}) =>
      `<span class="disc"><i class="${shade(kg)}"></i>${counts[i]} × ${fmt(kg)} кг</span>`).join('')
      || '<span>Без блинов</span>';
    find('pairs').innerHTML = sorted.map(({kg,pieces,i}) => {
      const max = Math.floor(pieces/2);
      return `<div class="adjust">
        <span><i class="${shade(kg)}"></i>${fmt(kg)} кг</span>
        <button type="button" data-index="${i}" data-step="-1" aria-label="Снять пару ${fmt(kg)} кг"
          ${counts[i] === 0 ? 'disabled' : ''}>−</button>
        <span>${counts[i]} из ${max}</span>
        <button type="button" data-index="${i}" data-step="1" aria-label="Добавить пару ${fmt(kg)} кг"
          ${counts[i] >= max ? 'disabled' : ''}>+</button>
      </div>`;
    }).join('');
  }

  function restart() {
    counts = Array(rows.childElementCount).fill(0);
    message = '';
    render();
  }

  function addRow(kg = '',pieces = 2) {
    const row = document.createElement('div');
    row.className = 'stock-row';
    row.innerHTML = `<input inputmode="decimal" autocomplete="off" aria-label="Вес блина, кг">
      <input inputmode="numeric" autocomplete="off" aria-label="Количество блинов">
      <button type="button" aria-label="Убрать номинал">×</button>`;
    row.children[0].value = kg === '' ? '' : fmt(kg);
    row.children[1].value = pieces;
    row.lastElementChild.onclick = () => {
      row.remove();
      restart();
      find('add').focus();
    };
    rows.append(row);
    return row;
  }

  function reset() {
    targetKg = null;
    targetInput.value = '';
    barInput.value = fmt(initialBar);
    rows.replaceChildren();
    inventory.forEach(({kg,pieces}) => addRow(kg,pieces));
    restart();
  }

  function runPlan() {
    const state = equipment();
    if (!state) return render();
    const {bar,stock} = state;
    if (!Number.isFinite(targetKg) || targetKg <= 0) {
      message = 'Укажите положительный целевой вес.';
      return render();
    }
    try {
      const plan = platePlan?.(targetKg,bar,stock);
      if (!plan) {
        message = 'Для этих данных нет автоподбора. Соберите вес вручную.';
      } else {
        totalKg(bar,stock,plan.counts);
        counts = [...plan.counts];
        message = '';
      }
    } catch (e) {
      message = 'Не удалось подобрать блины. Проверьте данные оборудования.';
    }
    render();
  }

  find('form').onsubmit = event => {
    event.preventDefault();
    runPlan();
  };
  targetInput.oninput = () => {
    targetKg = targetInput.value.trim() ? number(targetInput) : null;
    message = '';
    render();
  };
  barInput.oninput = rows.oninput = restart;
  find('add').onclick = () => {
    const row = addRow();
    restart();
    row.firstElementChild.focus();
  };
  find('pairs').onclick = event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const {index,step} = button.dataset;
    counts = changePair(equipment().stock,counts,Number(index),Number(step));
    message = '';
    render();
    const buttons = [...find('pairs').querySelectorAll('[data-index="'+index+'"]')];
    (buttons.find(b => b.dataset.step === step && !b.disabled) ??
      buttons.find(b => !b.disabled))?.focus();
  };
  find('reset').onclick = reset;
  for (const {values:[kg,bar]} of examples) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = fmt(kg) + ' кг';
    button.onclick = () => {
      reset();
      barInput.value = fmt(bar);
      targetInput.value = fmt(kg);
      targetKg = kg;
      runPlan();
    };
    find('examples').append(button);
  }
  reset();
  find('examples').firstElementChild?.click();
  return {
    reset,
    setTargetKg(kg) {
      targetKg = kg;
      targetInput.value = fmt(kg);
      runPlan();
      targetInput.focus();
    }
  };
}
