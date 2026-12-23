const $ = s => document.querySelector(s);
const all = (root, s) => [...root.querySelectorAll(s)];
let unit = 'кг';
const factor = () => unit === 'кг' ? 1 : Lift.pound;
const fmt = (n, digits = 2) => n.toLocaleString('ru-RU', {maximumFractionDigits: digits, useGrouping: false});
const weight = n => fmt(n / factor(), 4) + ' ' + unit;
const values = new WeakMap();
const refresh = [];

$('#theme').onclick = () => {
  const light = document.body.classList.toggle('light');
  $('#theme').setAttribute('aria-pressed', light);
  $('#theme use').setAttribute('href', light ? '#moon' : '#sun');
};
$('#help').onclick = () => $('dialog').showModal();

function field(id, label, kind = 'mass', initial = '') {
  return `<label>${label}<span class="field"><input id="${id}" data-kind="${kind}"
    inputmode="${['count','reps'].includes(kind) ? 'numeric' : 'decimal'}"
    aria-describedby="${id}-error" value="${initial}">
    ${kind === 'mass' ? '<span class="unit">кг</span>' : ''}</span>
    <span role="alert" id="${id}-error"></span></label>`;
}

function select(id, label, options) {
  return `<label>${label}<select id="${id}">${options.map(x => '<option>' + x + '</option>').join('')}</select></label>`;
}

function error(input, message) {
  input.setAttribute('aria-invalid', Boolean(message));
  $('#' + input.id + '-error').textContent = message;
  return null;
}

function read(input) {
  error(input, '');
  const raw = input.value.trim().replace(',', '.');
  const kind = input.dataset.kind;
  if (!raw) return error(input, 'Заполните поле.');
  if (!/^-?(?:\d+|\d*\.\d+)$/.test(raw)) return error(input, 'Введите число, например 2,5.');
  const n = Number(raw);
  if (kind === 'mass') {
    const kg = values.get(input) ?? n * factor();
    if (kg < 0.001 || kg > 2000) return error(input, 'От 0,001 до 2000 кг или эквивалент в lb.');
    if (!values.has(input) && (raw.split('.')[1] || '').length > 8)
      return error(input, 'До 8 знаков после запятой.');
    values.set(input, kg);
    return kg;
  }
  if (kind === 'ratio') {
    if (n < 0.01 || n > 20) return error(input, 'Коэффициент от 0,01 до 20.');
  } else {
    const [min, max] = kind === 'count' ? [0, 20] : [1, 15];
    if (!Number.isInteger(n) || n < min || n > max)
      return error(input, 'Целое число от ' + min + ' до ' + max + '.');
  }
  return n;
}

function put(input, kg) {
  values.set(input, kg);
  input.value = fmt(kg / factor(), 8);
}

const exercises = ['Жим лёжа', 'Приседание', 'Становая тяга', 'Жим стоя'];
const tools = [
  {
    id: 'max', title: 'Максимум на раз', intro: 'Оценка по рабочему подходу на 1–15 повторений.',
    caption: 'Расчётный максимум', examples: [[60,5],[80,3],[90,8]],
    fields: field('load','Рабочий вес') + field('reps','Повторения','reps') +
      select('formula','Формула',Lift.formulas.map(f => f.name)) + field('trial','Вес для прогноза','mass',60),
    detail: 'Для веса W и числа повторений n Эпли даёт W × (1 + n / 30), Бжицки — 36W / (37 − n), Лэндер — 100W / (101,3 − 2,67123n). При одном повторении берём фактический вес. Оценка приблизительная, особенно после 10 повторений. Таблица получена делением максимума на множитель выбранной формулы.',
    render: renderMax
  },
  {
    id: 'plates', title: 'Подбор блинов', intro: 'Симметричная загрузка с учётом доступных пар.',
    caption: 'Общий вес штанги', examples: [[85,20],[70,20],[95,15]],
    fields: field('target','Общий вес') + field('bar','Вес грифа'),
    detail: 'Каждая пара добавляет два номинала. Непарный остаток не используется. Из точных вариантов выбираем минимум блинов. Если точной сборки нет, выбираем ближайший вес, при равном отклонении — меньший. Смена веса сравнивается с сохранённой сборкой.',
    render: renderPlates
  },
  {
    id: 'strength', title: 'Относительная сила', intro: 'Сравнение результатов в одном упражнении.',
    caption: 'Коэффициент силы', examples: [[90,75],[60,80],[120,80]],
    fields: field('lift','Поднятый вес') + field('body','Масса тела') +
      select('exercise','Упражнение',exercises) + field('ratio','Цель','ratio','1,5') +
      select('mode','Спортсмены',['Один','Двое']),
    detail: 'Коэффициент равен поднятому весу, делённому на массу тела. Для расчёта цели умножаем массу тела на нужный коэффициент. Выбранное упражнение и цель общие для обоих спортсменов.',
    render: renderStrength
  }
];

function renderMax(v) {
  const index = $('#formula').selectedIndex;
  const results = Lift.formulas.map((f,i) => Lift.maximum(v.load,v.reps,i));
  const max = results[index];
  const rows = Lift.table(max,index);
  const reps = Lift.repetitions(rows,v.trial);
  const estimate = !reps ? 'выше расчётного максимума' : reps === 15 ? '15 или более' : reps;
  return `<strong>${weight(max)}</strong>
    ${Lift.formulas.map((f,i) => `<div class="line"><span>${f.name}</span><b>${weight(results[i])}</b></div>`).join('')}
    <p>Прогноз повторений с весом ${weight(v.trial)} — <b>${estimate}</b>.</p>
    <p class="note">Берём наибольшее целое число повторений, при котором вес ещё доступен по формуле. Прогноз приблизительный, особенно после 10 повторений.</p>
    <table><thead><tr><th>Повторы</th><th>${Lift.formulas[index].name}</th><th>Вес, ${unit}</th></tr></thead>
    <tbody>${rows.map((n,i) => `<tr class="${i+1 === v.reps ? 'chosen' : ''}"><td>${i+1}</td><td><i style="width:${100*n/max}%"></i></td><td>${fmt(n/factor())}</td></tr>`).join('')}</tbody></table>`;
}

function renderStrength(v) {
  const people = [[v.lift,v.body]];
  if (v.body2) people.push([v.lift2,v.body2]);
  const ratios = people.map(([lift,mass]) => lift / mass);
  const top = Math.max(v.ratio,...ratios);
  let html = '<p>' + $('#exercise').value + '</p>';
  people.forEach(([lift,mass],i) => {
    html += `<div class="athlete">Спортсмен ${i+1}<strong>${fmt(ratios[i],4)} ×</strong>
      <div class="track"><i style="width:${100*ratios[i]/top}%"></i><em style="left:${100*v.ratio/top}%"></em></div>
      <p>${weight(lift)} / ${weight(mass)}</p>
      <p>Для цели ×${fmt(v.ratio,6)} нужно <b>${weight(mass*v.ratio)}</b></p></div>`;
  });
  if (people.length === 2) {
    const diff = ratios[0] - ratios[1];
    html += Math.abs(diff) < 1e-9 ? 'Коэффициенты равны.' :
      'Выше коэффициент у спортсмена ' + (diff > 0 ? 1 : 2) + '. Разница — ' + fmt(Math.abs(diff),6);
  }
  return html;
}

let saved = new Map();
let current;
function describe(parts) {
  return [...parts].filter(([,n]) => n > 0).sort((a,b) => b[0]-a[0])
    .map(([mass,n]) => n + ' × ' + weight(mass)).join(' + ') || 'ничего';
}
function difference(a,b) {
  return [...a].map(([mass,n]) => [mass,n - (b.get(mass) || 0)]);
}
function renderPlates(v) {
  const stock = all(document,'.stock').map(row => ({
    mass: v[row.querySelector('input').id], count: v[row.querySelectorAll('input')[1].id]
  }));
  const result = Lift.plates(v.target,v.bar,stock);
  current = new Map(stock.map((p,i) => [p.mass,result.pairs[i]]));
  return `<strong>${weight(result.weight)}</strong>
    <p>${result.exact ? 'Точная сборка' : 'Ближайшая сборка. Отклонение — ' + weight(Math.abs(result.weight-v.target))}</p>
    <h3>На каждую сторону</h3><p>${describe(current)}</p>
    <h3>Смена блинов</h3>
    <p>Сейчас на стороне — ${describe(saved)}</p>
    <p>Снять — ${describe(difference(saved,current))}</p>
    <p>Добавить — ${describe(difference(current,saved))}</p>
    <button type="button" id="save">Запомнить эту сборку</button>`;
}

let serial = 0;
function addRow(mass, count) {
  const i = serial++;
  const row = document.createElement('div');
  row.className = 'stock';
  row.innerHTML = field('disk'+i,'Номинал') + field('qty'+i,'Штук','count',count) +
    '<button type="button" aria-label="Удалить номинал">×</button>';
  if (mass) put(row.querySelector('input'), mass);
  row.querySelector('.unit').textContent = unit;
  $('#inventory').append(row);
}
function defaultStock() {
  $('#inventory').replaceChildren();
  for (const m of [20,15,10,5,2.5,1.25]) addRow(m, m === 20 ? 4 : 2);
}

function setup(tool) {
  const section = document.createElement('section');
  section.id = 'tool-' + tool.id;
  section.innerHTML = `<h1>${tool.title}</h1><p class="lead">${tool.intro}</p>
    <div class="bench"><form novalidate autocomplete="off">
    <div class="row"><h2>Исходные данные</h2><button type="reset"><svg aria-hidden="true"><use href="#reset"/></svg>Сбросить</button></div>
    <div class="fields">${tool.fields}</div>
    ${tool.id === 'strength' ? '<div class="fields" id="second" hidden>'+field('lift2','Вес второго','mass',100)+field('body2','Масса тела второго','mass',80)+'</div>' : ''}
    ${tool.id === 'plates' ? '<h3>Запас блинов</h3><p class="note">Укажите количество отдельных блинов, до 20 каждого номинала. Можно задать до 8 номиналов.</p><div id="inventory"></div><button id="add" type="button">+ Номинал</button>' : ''}
    <fieldset><legend>Готовые примеры</legend><div class="presets"></div></fieldset></form>
    <div class="result"><h2>${tool.caption}</h2><div role="status" aria-atomic="true"></div></div></div>
    <details><summary>Как считается результат</summary><p>${tool.detail}</p></details>`;
  $('#panels').append(section);
  const form = section.querySelector('form');
  const status = section.querySelector('[role=status]');
  const inputs = all(form,'input');
  for (const input of inputs) if (input.dataset.kind === 'mass' && input.value) put(input,Number(input.value));
  const plates = tool.id === 'plates';
  if (plates) {
    $('#add').onclick = () => {
      addRow('',2);
      update();
      $('#inventory').lastElementChild.querySelector('input').focus();
    };
    $('#inventory').onclick = e => {
      if (!e.target.closest('button')) return;
      e.target.closest('.stock').remove();
      update();
    };
  }
  function update() {
    if (tool.id === 'strength') $('#second').hidden = !$('#mode').selectedIndex;
    if (plates) $('#add').disabled = all(form,'.stock').length >= 8;
    const data = {};
    const masses = new Set();
    for (const input of all(form,'input')) {
      if (input.closest('[hidden].fields')) { error(input,''); continue; }
      let value = read(input);
      if (input.id.startsWith('disk') && value !== null) {
        if (masses.has(value)) value = error(input,'Номинал уже есть.');
        masses.add(value);
      }
      data[input.id] = value;
    }
    const invalid = Object.values(data).includes(null);
    status.innerHTML = invalid ? '<p>Исправьте отмеченные поля.</p>' : tool.render(data);
    if (plates && !invalid) $('#save').onclick = () => { saved = current; update(); };
    all(form,'.presets button').forEach((btn,i) => {
      const [a,b] = tool.examples[i];
      btn.textContent = plates ? weight(a) : fmt(a/factor()) + (tool.id === 'max' ? ' × ' + b : ' / ' + fmt(b/factor()));
      btn.setAttribute('aria-pressed', !invalid && data[inputs[0].id] === a && data[inputs[1].id] === b);
    });
  }
  for (const [a,b] of tool.examples) {
    const button = document.createElement('button');
    button.type = 'button';
    button.onclick = () => {
      put(inputs[0],a);
      if (plates) {
        put(inputs[1],b);
        if (!$('#inventory').children.length) defaultStock();
      } else if (tool.id === 'max') {
        inputs[1].value = String(b);
        put($('#trial'),a);
      } else {
        put(inputs[1],b);
        $('#ratio').value = '1,5';
      }
      update();
    };
    form.querySelector('.presets').append(button);
  }
  form.oninput = e => { values.delete(e.target); update(); };
  form.onsubmit = e => { e.preventDefault(); update(); };
  form.onreset = e => {
    e.preventDefault();
    if (plates) { saved.clear(); $('#inventory').replaceChildren(); }
    for (const input of inputs) {
      values.delete(input);
      input.value = '';
      error(input,'');
    }
    for (const select of all(form,'select')) select.selectedIndex = 0;
    update();
    for (const input of inputs) error(input,'');
    status.textContent = 'Заполните поля или выберите пример.';
    inputs[0].focus();
  };
  refresh.push(update);
  form.querySelector('.presets button').click();
}

tools.forEach(setup);
for (const button of all(document,'.units button')) {
  button.onclick = () => {
    if (unit === button.textContent) return;
    unit = button.textContent;
    for (const b of all(document,'.units button')) b.setAttribute('aria-pressed', b === button);
    for (const label of all(document,'.unit')) label.textContent = unit;
    for (const input of all(document,'input[data-kind=mass]')) {
      if (values.has(input)) put(input,values.get(input));
      else if (input.value.trim()) input.value = '';
    }
    refresh.forEach(update => update());
  };
}
function route() {
  const active = tools.find(t => '#' + t.id === location.hash) || tools[0];
  for (const t of tools) {
    $('#tool-' + t.id).hidden = t !== active;
    $('nav a[href="#' + t.id + '"]').setAttribute('aria-current', t === active ? 'page' : 'false');
  }
  document.title = 'LiftMate — ' + active.title;
}
window.addEventListener('hashchange', route);
route();
