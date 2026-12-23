import {totalKg, changePair, pairChanges} from './load.mjs';

const shade = kg => kg >= 20 ? 'blue' : kg >= 10 ? 'gold' : kg >= 5 ? 'green' : kg >= 2 ? 'red' : 'grey';

export function mountPlates(root,{inventory, solver, initialBar = 20, examples = [],
  read, put, error, weight, currentUnit, invalidate}) {
  const find = name => root.querySelector('[data-part="'+name+'"]');
  root.classList.add('plate-ui');
  root.innerHTML = `
    <div class="equipment">
      <div class="row"><h2>Оборудование</h2>
        <button data-part="reset" type="button">Сбросить</button>
      </div>
      <form data-part="form" autocomplete="off">
        <div class="fields">
          <label>Цель, <span class="unit">кг</span><input data-part="target" inputmode="decimal" placeholder="Например, 70" required></label>
          <label>Гриф, <span class="unit">кг</span><input data-part="bar" inputmode="decimal" required></label>
        </div>
        <button type="submit" data-part="solve" class="primary" disabled>Подобрать блины</button>
        <p data-part="solver-status" role="status">Загружаем автоподбор…</p>
      </form>
      <p>Примеры со стандартным набором</p>
      <div class="presets" data-part="examples"></div>
      <details data-part="inventory">
        <summary>Доступные блины</summary>
        <div class="stock-row captions"><span>Вес, <span class="unit">кг</span></span><span>Всего, шт.</span></div>
        <div data-part="stock"></div>
        <button data-part="add" type="button">+ Добавить номинал</button>
        <p>Укажите общее число блинов. До 8 номиналов по 20 блинов. Для каждой пары нужны два одинаковых блина.</p>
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
      <h3>Смена блинов</h3>
      <div data-part="changes"></div>
      <button type="button" id="save" data-part="save">Запомнить эту сборку</button>
      <h3>Изменить вручную</h3>
      <div data-part="pairs"></div>
    </div>`;

  const barInput = find('bar');
  const targetInput = find('target');
  const rows = find('stock');
  find('inventory').open = matchMedia('(min-width: 761px)').matches;
  let counts = [];
  let platePlan;
  let pendingPlan = false;
  const solverStatus = find('solver-status');
  let targetKg = null;
  let saved = new Map();
  let serial = 0;
  const save = find('save');

  function prepare(input, kind) {
    input.id = 'equipment-' + serial++;
    input.dataset.kind = kind;
    input.setAttribute('aria-describedby',input.id+'-error');
    input.insertAdjacentHTML('afterend','<span role="alert" id="'+input.id+'-error"></span>');
    input.addEventListener('input', () => invalidate(input));
  }
  for (const label of root.querySelectorAll('.unit')) label.textContent = currentUnit();
  prepare(targetInput,'mass');
  prepare(barInput,'mass');

  function equipment() {
    const bar = read(barInput);
    const seen = new Set();
    const stock = [...rows.children].map(row => {
      const [mass,quantity] = row.querySelectorAll('input');
      let kg = read(mass);
      if (kg !== null && seen.has(kg)) kg = error(mass,'Номинал уже есть.');
      seen.add(kg);
      return {kg,pieces:read(quantity)};
    });
    if (bar === null || stock.some(s => s.kg === null || s.pieces === null)) return null;
    return {bar,stock};
  }

  function showChanges(stock) {
    const current = new Map(stock.map(({kg},i) => [kg,counts[i]]));
    const changes = pairChanges(saved,current);
    const describe = sign => changes.filter(([,n]) => sign*n > 0)
      .map(([mass,n]) => Math.abs(n) + ' × ' + weight(mass)).join(' + ') || 'ничего';
    find('changes').textContent = 'На каждой стороне снять — ' + describe(-1)
      + '. Добавить — ' + describe(1) + '.';
    save.onclick = () => { saved = current; showChanges(stock); };
  }

  function render(equipmentState = equipment()) {
    find('add').disabled = rows.childElementCount >= 8;
    save.disabled = !equipmentState;
    if (!equipmentState) {
      find('weight').textContent = '—';
      find('notice').textContent = 'Проверьте вес грифа, номиналы и количество блинов.';
      for (const id of ['left','right','pairs','list','subtotal','changes']) find(id).replaceChildren();
      return;
    }
    const {bar,stock} = equipmentState;
    const kg = totalKg(bar,stock,counts);
    showChanges(stock);
    find('subtotal').textContent = '· ' + weight((kg-bar)/2);
    find('weight').textContent = weight(kg);
    find('notice').textContent = (targetKg > 0 ?
      Math.abs(targetKg-kg) < 1e-8 ? 'Цель достигнута' :
      `Цель ${weight(targetKg)} · ${kg < targetKg ? 'не хватает' : 'сверх цели'} ${weight(Math.abs(targetKg-kg))}`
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
      `<span class="disc"><i class="${shade(kg)}"></i>${counts[i]} × ${weight(kg)}</span>`).join('')
      || '<span>Без блинов</span>';
    find('pairs').innerHTML = sorted.map(({kg,pieces,i}) => {
      const max = Math.floor(pieces/2);
      return `<div class="adjust">
        <span><i class="${shade(kg)}"></i>${weight(kg)}</span>
        <button type="button" data-index="${i}" data-step="-1" aria-label="Снять пару ${weight(kg)}"
          ${counts[i] === 0 ? 'disabled' : ''}>−</button>
        <span>${counts[i]} из ${max}</span>
        <button type="button" data-index="${i}" data-step="1" aria-label="Добавить пару ${weight(kg)}"
          ${counts[i] >= max ? 'disabled' : ''}>+</button>
      </div>`;
    }).join('');
  }

  function restart() {
    pendingPlan = false;
    counts = Array(rows.childElementCount).fill(0);
    render();
  }

  function addRow(kg = '',pieces = 2) {
    const row = document.createElement('div');
    row.className = 'stock-row';
    row.innerHTML = `<input inputmode="decimal" autocomplete="off" aria-label="Вес блина, кг">
      <input inputmode="numeric" autocomplete="off" aria-label="Количество блинов">
      <button type="button" aria-label="Убрать номинал">×</button>`;
    const [mass,quantity] = row.querySelectorAll('input');
    mass.setAttribute('aria-label','Вес блина, '+currentUnit());
    for (const input of [mass,quantity]) {
      const cell = document.createElement('div');
      input.replaceWith(cell);
      cell.append(input);
      prepare(input,input === mass ? 'mass' : 'count');
    }
    if (kg !== '') put(mass,kg);
    quantity.value = pieces;
    row.lastElementChild.onclick = () => {
      row.remove();
      restart();
      find('add').focus();
    };
    rows.append(row);
    return row;
  }

  function reset(clearSaved = true) {
    targetKg = null;
    if (clearSaved) saved.clear();
    invalidate(targetInput);
    targetInput.value = '';
    error(targetInput,'');
    put(barInput,initialBar);
    rows.replaceChildren();
    inventory.forEach(({kg,pieces}) => addRow(kg,pieces));
    restart();
  }

  function runPlan() {
    targetKg = read(targetInput);
    const state = equipment();
    if (!state || targetKg === null) return restart();
    if (!platePlan) {
      pendingPlan = true;
      return render(state);
    }
    counts = platePlan(targetKg,state.bar,state.stock).counts;
    render(state);
  }

  find('form').noValidate = true;
  find('form').onsubmit = event => {
    event.preventDefault();
    runPlan();
  };
  targetInput.oninput = () => {
    pendingPlan = false;
    targetKg = read(targetInput);
    render();
  };
  barInput.oninput = rows.oninput = restart;
  find('add').onclick = () => {
    const row = addRow();
    restart();
    row.querySelector('input').focus();
  };
  find('pairs').onclick = event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const {index,step} = button.dataset;
    pendingPlan = false;
    counts = changePair(equipment().stock,counts,Number(index),Number(step));
    render();
    const buttons = [...find('pairs').querySelectorAll('[data-index="'+index+'"]')];
    (buttons.find(b => b.dataset.step === step && !b.disabled) ??
      buttons.find(b => !b.disabled))?.focus();
  };
  find('reset').onclick = () => reset();
  for (const [kg,bar] of examples) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = weight(kg);
    button.onclick = () => {
      reset(false);
      put(barInput,bar);
      put(targetInput,kg);
      runPlan();
    };
    find('examples').append(button);
  }
  // Don't overwrite manual edits or a reset made while the binary was loading.
  solver.then(plan => {
    platePlan = plan;
    solverStatus.hidden = true;
    find('solve').disabled = false;
    if (pendingPlan) {
      pendingPlan = false;
      runPlan();
    }
  }, () => {
    solverStatus.textContent = 'Автоподбор недоступен. Соберите штангу вручную или обновите страницу.';
  });
  if (examples.length) find('examples').firstElementChild.click();
  else reset();
  return {
    reset,
    refresh() {
      find('examples').querySelectorAll('button').forEach((button,i) => {
        button.textContent = weight(examples[i][0]);
      });
      for (const el of rows.querySelectorAll('[data-kind=mass]'))
        el.setAttribute('aria-label','Вес блина, '+currentUnit());
      render();
    },
    setTargetKg(kg) {
      put(targetInput,kg);
      runPlan();
      targetInput.focus();
    }
  };
}
