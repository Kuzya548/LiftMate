import {loadPlateSolver} from './src/plate-solver.mjs';
import {Lift} from './calculations.js';
import {inventory} from './src/examples.mjs';
import {mountPlates} from './src/plate-ui.mjs';
import {connectCalculators} from './src/transfer.mjs';

const $ = s => document.querySelector(s);
const all = (root, s) => [...root.querySelectorAll(s)];
let unit = 'кг';
const fmt = Lift.format;
const display = kg => Lift.fromKg(kg,unit);
const weight = kg => fmt(display(kg),4) + ' ' + unit;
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
  let n;
  try { n = Lift.parseNumber(raw); }
  catch (err) { return error(input,err.message); }
  if (kind === 'mass') {
    const kg = values.get(input) ?? Lift.toKg(n,unit);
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
  input.value = fmt(display(kg), 8);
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
    detail: 'Каждая пара добавляет два номинала. Непарный остаток не используется. Из точных вариантов выбираем минимум блинов. Если точной сборки нет, выбираем ближайший вес, при равном отклонении — меньший. Смена веса сравнивается с сохранённой сборкой.'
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

function renderMax(v, max) {
  const index = $('#formula').selectedIndex;
  const results = Lift.formulas.map((f,i) => Lift.maximum(v.load,v.reps,i));
  const rows = Lift.table(max,index);
  const reps = Lift.repetitions(rows,v.trial);
  const estimate = !reps ? 'выше расчётного максимума' : reps === 15 ? '15 или более' : reps;
  return `<strong>${weight(max)}</strong>
    ${Lift.formulas.map((f,i) => `<div class="line"><span>${f.name}</span><b>${weight(results[i])}</b></div>`).join('')}
    <p>Прогноз повторений с весом ${weight(v.trial)} — <b>${estimate}</b>.</p>
    <p class="note">Берём наибольшее целое число повторений, при котором вес ещё доступен по формуле. Прогноз приблизительный, особенно после 10 повторений.</p>
    <table><thead><tr><th>Повторы</th><th>${Lift.formulas[index].name}</th><th>Вес, ${unit}</th></tr></thead>
    <tbody>${rows.map((n,i) => `<tr class="${i+1 === v.reps ? 'chosen' : ''}"><td>${i+1}</td><td><i style="width:${100*n/max}%"></i></td><td>${fmt(display(n))}</td></tr>`).join('')}</tbody></table>`;
}

function renderStrength(v) {
  const people = [[v.lift,v.body]];
  if (v.body2) people.push([v.lift2,v.body2]);
  const ratios = people.map(([lift,mass]) => Lift.strength(lift,mass));
  const top = Math.max(v.ratio,...ratios);
  let html = '<p>' + $('#exercise').value + '</p>';
  people.forEach(([lift,mass],i) => {
    html += `<div class="athlete">Спортсмен ${i+1}<strong>${fmt(ratios[i],4)} ×</strong>
      <div class="track"><i style="width:${100*ratios[i]/top}%"></i><em style="left:${100*v.ratio/top}%"></em></div>
      <p>${weight(lift)} / ${weight(mass)}</p>
      <p>Для цели ×${fmt(v.ratio,6)} нужно <b>${weight(Lift.targetWeight(mass,v.ratio))}</b></p></div>`;
  });
  if (people.length === 2) {
    const diff = ratios[0] - ratios[1];
    html += Math.abs(diff) < 1e-9 ? 'Коэффициенты равны.' :
      'Выше коэффициент у спортсмена ' + (diff > 0 ? 1 : 2) + '. Разница — ' + fmt(Math.abs(diff),6);
  }
  return html;
}

function setup(tool) {
  const section = document.createElement('section');
  section.id = 'tool-' + tool.id;
  section.innerHTML = `<h1>${tool.title}</h1><p class="lead">${tool.intro}</p>
    <div class="bench"></div>
    <details><summary>Как считается результат</summary><p>${tool.detail}</p></details>`;
  $('#panels').append(section);
  const bench = section.querySelector('.bench');
  if (tool.id === 'plates') {
    const widget = mountPlates(bench, {
      inventory, examples:tool.examples, solver:loadPlateSolver(),
      read, put, error, weight, currentUnit:() => unit, invalidate:input => values.delete(input)
    });
    refresh.push(widget.refresh);
    return widget;
  }
  const maximum = tool.id === 'max';
  let resultKg = null;
  bench.innerHTML = `<form novalidate autocomplete="off">
    <div class="row"><h2>Исходные данные</h2><button type="reset"><svg aria-hidden="true"><use href="#reset"/></svg>Сбросить</button></div>
    <div class="fields">${tool.fields}</div>
    ${maximum ? '' : '<div class="fields" id="second" hidden>'+field('lift2','Вес второго','mass',100)+field('body2','Масса тела второго','mass',80)+'</div>'}
    <fieldset><legend>Готовые примеры</legend><div class="presets"></div></fieldset></form>
    <div class="result"><h2>${tool.caption}</h2><div role="status" aria-atomic="true"></div>
      ${maximum ? `<div class="handoff">
        <button id="send-plates" type="button">В подбор блинов</button>
        <button id="send-strength" type="button">В относительную силу</button>
      </div>` : ''}
    </div>`;
  const form = section.querySelector('form');
  const status = section.querySelector('[role=status]');
  const inputs = all(form,'input');
  for (const input of inputs) if (input.dataset.kind === 'mass' && input.value) put(input,Number(input.value));
  function update() {
    if (!maximum) $('#second').hidden = !$('#mode').selectedIndex;
    const data = {};
    for (const input of inputs) {
      if (input.closest('[hidden].fields')) { error(input,''); continue; }
      data[input.id] = read(input);
    }
    const invalid = Object.values(data).includes(null);
    if (maximum) {
      resultKg = invalid ? null : Lift.maximum(data.load,data.reps,$('#formula').selectedIndex);
      $('#send-plates').disabled = $('#send-strength').disabled = invalid;
    }
    status.innerHTML = invalid ? '<p>Исправьте отмеченные поля.</p>' : tool.render(data,resultKg);
    all(form,'.presets button').forEach((btn,i) => {
      const [a,b] = tool.examples[i];
      btn.textContent = fmt(display(a)) + (tool.id === 'max' ? ' × ' + b : ' / ' + fmt(display(b)));
      btn.setAttribute('aria-pressed', !invalid && data[inputs[0].id] === a && data[inputs[1].id] === b);
    });
  }
  for (const [a,b] of tool.examples) {
    const button = document.createElement('button');
    button.type = 'button';
    button.onclick = () => {
      put(inputs[0],a);
      if (maximum) {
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
  return {
    getResultKg:() => resultKg,
    setLiftKg(kg) {
      put(inputs[0],kg);
      update();
      inputs[0].focus();
    },
    reset:() => form.reset()
  };
}

const widgets = Object.fromEntries(tools.map(tool => [tool.id,setup(tool)]));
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
connectCalculators({
  max:widgets.max,
  plates:{
    setTargetKg(kg) { location.hash = 'plates'; route(); widgets.plates.setTargetKg(kg); },
    reset:widgets.plates.reset
  },
  strength:{
    setLiftKg(kg) {
      location.hash = 'strength';
      route();
      widgets.strength.setLiftKg(kg);
    },
    reset:widgets.strength.reset
  },
  sendToPlates:$('#send-plates'), sendToStrength:$('#send-strength'), reset:$('#reset-all')
});
window.addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    $('footer').insertAdjacentHTML('beforeend','<span role="alert">Офлайн-режим недоступен.</span>');
  });
}
