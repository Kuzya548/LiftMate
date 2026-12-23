import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const scope = 'https://example.test/LiftMate/';
const script = readFileSync(new URL('../sw.js',import.meta.url),'utf8');

function worker() {
  const handlers = {};
  const removed = [];
  let active;
  let files;
  const self = {
    registration:{scope},
    clients:{claim(){}},
    skipWaiting(){},
    addEventListener(event,handler) { handlers[event]=handler; }
  };
  const caches = {
    open(name) { active = name; return {addAll(requests) { files = requests.map(r => r.url); }}; },
    keys() { return [active,'liftmate:'+scope+':previous','unrelated','liftmate:https://example.test/other/:1']; },
    delete(name) { removed.push(name); }
  };
  runInNewContext(script,{self,caches,URL,Request});
  return {
    run(name) { return new Promise((resolve,reject) => handlers[name]({waitUntil:p => p.then(resolve,reject)})); },
    get files(){return Array.from(files);},
    removed,
    intercepts(request) {
      let answered = false;
      handlers.fetch({request,respondWith(){ answered = true; }});
      return answered;
    }
  };
}

test('cache includes only existing local files, scoped to the app',async () => {
  const sw = worker();
  await sw.run('install');
  for (const file of ['calculations.js','calculators.css','src/plate-ui.mjs','src/transfer.mjs','src/plate-solver.mjs','src/plates.wasm']) {
    assert.ok(sw.files.includes(scope+file),file);
  }
  for (const url of sw.files) {
    assert.ok(url.startsWith(scope));
    assert.equal(new URL(url).search,'');
    assert.ok(existsSync(new URL('../'+url.slice(scope.length),import.meta.url)));
  }
  await sw.run('activate');
  assert.deepEqual(sw.removed,['liftmate:'+scope+':previous']);
});

test('worker ignores queries, foreign paths and POST requests',() => {
  const sw = worker();
  for (const url of [scope+'index.html?weight=75',scope+'unknown','https://other.test/']) {
    assert.equal(sw.intercepts({method:'GET',url}),false);
  }
  assert.equal(sw.intercepts({method:'POST',url:scope+'index.html'}),false);
});
