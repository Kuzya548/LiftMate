import nodeTest from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {totalKg as loadedWeight} from '../src/load.mjs';
import {inventory,examplePlan} from '../src/examples.mjs';

// Until the team's modules land, report the corresponding tests as skipped.
const dir = process.env.LIFTMATE_MODULES || 'src';
async function optional(name) {
  const file = resolve(dir,name);
  return existsSync(file) ? import(pathToFileURL(file)) : null;
}
const math = await optional('math.mjs');
const plates = await optional('plates.mjs');
const {check,format,fromKg,oneRepMax,parseNumber,repsAt,repTable,
  strength,targetWeight,toKg} = math ?? {};
const {changes,platePlan} = plates ?? {};
const suite = (api,name) => (title,fn) => nodeTest(title,
  {skip:api ? false : 'Ожидается ' + name},fn);
const test = suite(math,'math.mjs');
const plateTest = suite(plates,'plates.mjs');

const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-8, `${a} vs ${b}`);
const stock = (...rows) => rows.map(([kg,pieces]) => ({kg,pieces}));

nodeTest('loads in the three interface examples match the displayed totals', () => {
  for (const [kg,bar,side] of [[85,20,32.5],[70,20,25],[95,15,40]]) {
    const plan = examplePlan(kg,bar,inventory);
    near(loadedWeight(bar,inventory,plan.counts),kg);
    near(loadedWeight(0,inventory,plan.counts)/2,side);
  }
  assert.equal(examplePlan(83,20,inventory),null);
});

test('60 × 5: independent reference results', () => {
  near(oneRepMax(60,5,'epley'),70);
  near(oneRepMax(60,5,'brzycki'),67.5);
  near(oneRepMax(60,5,'lander'),68.22535060723405);
});

test('inverse and table for all supported repetitions', () => {
  for (const id of ['epley','brzycki','lander']) {
    const rows = repTable(120,id);
    assert.equal(rows.length,15);
    assert.equal(rows[0],120);
    rows.forEach((value,i) => {
      if (i) assert.ok(value < rows[i-1]);
      near(oneRepMax(value,i+1,id),120);
      assert.equal(repsAt(120,value,id),i+1);
    });
  }
  assert.equal(repsAt(70,61,'epley'),4);
  assert.equal(repsAt(70,1,'epley'),15);
  assert.throws(() => repsAt(70,71,'epley'), RangeError);
});

test('relative strength and goal', () => {
  near(strength(90,75),1.2);
  near(targetWeight(75,1.5),112.5);
  assert.throws(() => strength(100,0),RangeError);
  assert.throws(() => targetWeight(100,-1),RangeError);
});

test('units preserve full values and ratio', () => {
  near(toKg(10,'lb'),4.5359237);
  near(fromKg(1,'lb'),2.2046226218487757);
  near(strength(fromKg(90,'lb'),fromKg(75,'lb')),1.2);
  near(toKg(fromKg(68.22535060723405,'lb'),'lb'),68.22535060723405);
  assert.equal(format(68.22535060723405),'68,23');
});

test('decimal separators, input bounds and invalid values', () => {
  for (const s of [' 2,5 ','2.5']) assert.equal(parseNumber(s),2.5);
  for (const s of ['', ' ', '1e2', '1,2.3', 'NaN', '5 кг', '∞']) {
    assert.throws(() => parseNumber(s),RangeError);
  }
  for (const n of [0,-1,1.5,16,NaN,Infinity]) assert.throws(() => oneRepMax(10,n,'epley'));
  assert.equal(check(0,0,30,true),0);
  assert.equal(check(30,0,30,true),30);
  assert.equal(oneRepMax(0.01,1,'epley'),0.01);
  assert.throws(() => oneRepMax(2001,1,'epley'));
});

plateTest('32 kg needs two pairs of 3, not the available 5', () => {
  const plan = platePlan(32,20,stock([5,2],[3,4]));
  assert.equal(plan.exact,true);
  assert.deepEqual(plan.counts,[0,2]);
  assert.deepEqual(changes([1,0],plan.counts),[-1,2]);
});

plateTest('fewest pairs, fractional loads, odd and empty stock', () => {
  const weights = stock([2.5,3],[1.25,4]);
  assert.deepEqual(platePlan(25,20,weights).counts,[1,0]);
  assert.equal(platePlan(35,20,weights).kg,30);
  assert.equal(platePlan(17,20,[]).kg,20);
  assert.equal(platePlan(25,20,stock([5,2])).kg,20);
  assert.equal(platePlan(22.5,20,weights).exact,true);
  near(loadedWeight(20,weights,[1,1]),27.5);
  assert.throws(() => loadedWeight(20,weights,[2,0]));
  assert.throws(() => platePlan(30,20,stock([5,2.5])));
  assert.throws(() => platePlan(30,20,stock([5,31])));
});

plateTest('optimality vs exhaustive search with independent ranking', () => {
  const weights = stock([5,4],[4,6],[3,5],[1.25,2],[0.5,3]);
  const all = [];
  for (let a=0;a<=2;a++) for (let b=0;b<=3;b++) for (let c=0;c<=2;c++)
    for (let d=0;d<=1;d++) for (let e=0;e<=1;e++) {
      all.push({kg:20+10*a+8*b+6*c+2.5*d+e, pairs:a+b+c+d+e});
    }
  for (let target=15;target<90;target+=0.25) {
    const best = all.toSorted((a,b) => Math.abs(a.kg-target)-Math.abs(b.kg-target)
      || a.kg-b.kg || a.pairs-b.pairs)[0];
    const plan = platePlan(target,20,weights);
    assert.equal(plan.kg,best.kg);
    assert.equal(plan.pairs,best.pairs);
    near(loadedWeight(20,weights,plan.counts),best.kg);
  }
});
