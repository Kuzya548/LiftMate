import {mountPlates} from './src/plate-ui.mjs';
import {inventory, examplePlan} from './src/examples.mjs';
import {connectCalculators} from './src/transfer.mjs';

// Демонстрационные данные для макета. Бизнес-логику подключаем в #4–7.
const tools = [
  {
    id: 'max', title: 'Максимум на раз', art: 'loaded',
    intro: 'Оценка веса на одно повторение по результату рабочего подхода.',
    fields: [['Рабочий вес', 'кг'], ['Повторения', 'раз']],
    caption: 'Расчётный максимум', hint: 'Как оценить максимум',
    detail: 'В примерах использована формула Эпли. Умножьте рабочий вес на количество повторений, разделите на 30 и прибавьте рабочий вес. Результат приблизительный.',
    examples: [
      {values: [60,5], answer:'70', note:'60 кг + (60 кг × 5 / 30) = 70 кг'},
      {values: [80,3], answer:'88', note:'80 кг + (80 кг × 3 / 30) = 88 кг'},
      {values: [90,8], answer:'114', note:'90 кг + (90 кг × 8 / 30) = 114 кг'}
    ]
  },
  {
    id: 'plates', title: 'Подбор блинов', art: 'set',
    intro: 'Одинаковый набор блинов на каждую сторону грифа.',
    fields: [['Общий вес', 'кг'], ['Вес грифа', 'кг']],
    caption: 'На одну сторону', hint: 'Как собрать штангу',
    detail: 'Из общего веса вычитают вес грифа, а остаток делят поровну между двумя сторонами. В примерах масса замков не учитывается.',
    examples: [
      {values:[85,20], answer:'32,5', note:'20 кг + 10 кг + 2,5 кг с каждой стороны'},
      {values:[70,20], answer:'25', note:'20 кг + 5 кг с каждой стороны', art:'loaded'},
      {values:[95,15], answer:'40', note:'20 кг + 15 кг + 5 кг с каждой стороны'}
    ]
  },
  {
    id:'strength', title:'Относительная сила', art:'strength',
    intro:'Отношение поднятого веса к массе тела.',
    fields:[['Поднятый вес','кг'],['Масса тела','кг']],
    caption:'Коэффициент силы', hint:'Что значит коэффициент',
    detail:'Поднятый вес делят на массу тела. Коэффициент 1 означает, что поднятый вес равен массе спортсмена. Сравнивайте результаты одного упражнения.',
    examples:[
      {values:[90,75], answer:'1,20', note:'90 кг / 75 кг = 1,20'},
      {values:[60,80], answer:'0,75', note:'60 кг / 80 кг = 0,75'},
      {values:[120,80], answer:'1,50', note:'120 кг / 80 кг = 1,50'}
    ]
  }
];

const $ = selector => document.querySelector(selector);
const theme = $('#theme');
theme.onclick = () => {
  const light = document.body.classList.toggle('light');
  theme.setAttribute('aria-pressed', String(light));
  $('#theme use').setAttribute('href', light ? '#moon' : '#sun');
};
$('#help').onclick = () => $('dialog').showModal();

function setup(tool) {
  const section = document.createElement('section');
  section.id = 'tool-' + tool.id;
  section.hidden = true;
  const presetLabel = ([a,b]) => tool.id === 'plates' ? a + ' кг' :
    a + ' ' + (tool.id === 'max' ? '×' : '/') + ' ' + b;
  section.innerHTML = `
    <h1>${tool.title}</h1>
    <p class="lead">${tool.intro}</p>
    <div class="bench">
      <form novalidate autocomplete="off">
        <div class="row"><h2>Исходные данные</h2>
          <button type="reset"><svg aria-hidden="true"><use href="#reset"/></svg>Сбросить</button>
        </div>
        <div class="fields">
          ${tool.fields.map(([label,unit], i) => `
            <label>${label}
              <span class="field"><input aria-describedby="error-${tool.id}"
                inputmode="${unit === 'раз' ? 'numeric' : 'decimal'}"
                placeholder="${tool.examples[0].values[i]}" type="text">${unit}</span>
            </label>`).join('')}
        </div>
        <div role="alert" id="error-${tool.id}"></div>
        <fieldset><legend>Готовые примеры</legend>
          <div class="presets">${tool.examples.map(item =>
            `<button type="button">${presetLabel(item.values)}</button>`).join('')}</div>
        </fieldset>
        <p class="demo">В демоверсии результат доступен только для готовых примеров.</p>
      </form>
      <div class="result">
        <h2>${tool.caption}</h2>
        <div role="status" aria-atomic="true"></div>
        <img src="assets/${tool.art}.svg" alt="">
      </div>
    </div>
    <details><summary>${tool.hint}</summary><p>${tool.detail}</p></details>`;
  $('#panels').append(section);
  if (tool.id === 'plates') {
    return mountPlates(section.querySelector('.bench'), {
      inventory, platePlan:examplePlan, examples:tool.examples
    });
  }
  const form = section.querySelector('form');
  const inputs = [...form.querySelectorAll('input')];
  const buttons = [...form.querySelectorAll('.presets button')];
  const error = form.querySelector('[role=alert]');
  const status = section.querySelector('[role=status]');
  const art = section.querySelector('img');
  let resultKg = null;
  if (tool.id === 'max') {
    status.insertAdjacentHTML('afterend', `<div class="handoff">
      <button id="send-plates" type="button">В подбор блинов</button>
      <button id="send-strength" type="button">В относительную силу</button>
    </div>`);
  }

  function update(checkEmpty = false) {
    const values = inputs.map(el => el.value.trim().replace(',', '.'));
    const issue = values.findIndex((v,i) => {
      if (!v) return checkEmpty;
      return !/^\d+(?:\.\d+)?$/.test(v) || !Number.isFinite(+v) || +v <= 0 ||
        (tool.fields[i][1] === 'раз' && !Number.isInteger(+v));
    });
    inputs.forEach((el,i) => el.setAttribute('aria-invalid', String(issue === i)));
    error.textContent = issue < 0 ? '' : tool.fields[issue][1] === 'раз'
      ? 'Введите целое число повторений больше нуля.' : 'Введите вес больше нуля.';
    const match = issue < 0 && tool.examples.find(item =>
      item.values.every((v,i) => v === Number(values[i])));
    buttons.forEach((btn,i) => btn.setAttribute('aria-pressed', String(tool.examples[i] === match)));
    const unit = tool.id === 'strength' ? '' : 'кг';
    status.innerHTML = match
      ? `<strong>${match.answer} <small>${unit}</small></strong><p>${match.note}</p>`
      : '<strong>—</strong><p>Выберите готовый пример.</p>';
    art.src = 'assets/' + (match?.art || tool.art) + '.svg';
    art.hidden = !match;
    if (tool.id === 'max') {
      resultKg = match ? Number(match.answer.replace(',', '.')) : null;
      $('#send-plates').disabled = $('#send-strength').disabled = !resultKg;
    }
  }
  buttons.forEach((button,index) => {
    button.onclick = () => {
      inputs.forEach((el,i) => { el.value = String(tool.examples[index].values[i]); });
      update();
    };
  });
  form.oninput = () => update();
  form.onsubmit = event => { event.preventDefault(); update(true); };
  form.onreset = event => {
    event.preventDefault();
    inputs.forEach(el => { el.value = ''; });
    update();
    inputs[0].focus();
  };
  buttons[0].click();
  return {
    getResultKg:() => resultKg,
    setLiftKg(kg) {
      inputs[0].value = String(kg).replace('.', ',');
      update();
    },
    reset() { form.reset(); }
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
const widgets = Object.fromEntries(tools.map(tool => [tool.id,setup(tool)]));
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
      $('#tool-strength input').focus();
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
