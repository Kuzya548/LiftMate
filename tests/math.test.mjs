import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createPlateSolver} from '../src/plate-solver.mjs';
import {Lift} from '../calculations.js';
import {totalKg as loadedWeight, pairChanges} from '../src/load.mjs';
import {inventory} from '../src/examples.mjs';

const {check,format,fromKg,parseNumber,strength,targetWeight,toKg} = Lift;
const bytes = await readFile(new URL('../src/plates.wasm',import.meta.url));
const platePlan = await createPlateSolver(bytes);
const formula = id => ['epley','brzycki','lander'].indexOf(id);
const oneRepMax = (weight,n,id) => Lift.maximum(weight,n,formula(id));
const repTable = (kg,id) => Lift.table(kg,formula(id));
const repsAt = (kg,target,id) => Lift.repetitions(repTable(kg,id),target);

const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-8, `${a} vs ${b}`);
const stock = (...rows) => rows.map(([kg,pieces]) => ({kg,pieces}));

test('loads in the three interface examples match the displayed totals', () => {
  for (const [kg,bar,side] of [[85,20,32.5],[70,20,25],[95,15,40]]) {
    const plan = platePlan(kg,bar,inventory);
    near(loadedWeight(bar,inventory,plan.counts),kg);
    near(loadedWeight(0,inventory,plan.counts)/2,side);
  }
  assert.equal(platePlan(83,20,inventory).kg,82.5);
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
  assert.equal(repsAt(70,71,'epley'),0);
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
  assert.equal(check(0,0,20,true),0);
  assert.equal(check(20,0,20,true),20);
  assert.equal(oneRepMax(0.01,1,'epley'),0.01);
  assert.throws(() => oneRepMax(2001,1,'epley'));
});

test('32 kg needs two pairs of 3, not the available 5', () => {
  const plan = platePlan(32,20,stock([5,2],[3,4]));
  assert.equal(plan.exact,true);
  assert.deepEqual(plan.counts,[0,2]);
  assert.deepEqual(pairChanges(new Map([[5,1]]),new Map([[3,2]])),[[5,-1],[3,2]]);

});

test('fewest pairs, fractional loads, odd and empty stock', () => {
  const weights = stock([2.5,3],[1.25,4]);
  assert.deepEqual(platePlan(25,20,weights).counts,[1,0]);
  assert.equal(platePlan(35,20,weights).kg,30);
  assert.equal(platePlan(17,20,[]).kg,20);
  assert.equal(platePlan(25,20,stock([5,2])).kg,20);
  assert.equal(platePlan(22.5,20,weights).exact,true);
  near(loadedWeight(20,weights,[1,1]),27.5);
  assert.throws(() => loadedWeight(20,weights,[2,0]));
  assert.throws(() => platePlan(30,20,stock([5,2.5])));
  assert.throws(() => platePlan(30,20,stock([5,21])));
});

test('optimality vs exhaustive search with independent ranking', () => {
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
    assert.equal(plan.exact,target === best.kg);
    assert.equal(plan.counts.reduce((a,b) => a+b,0),plan.pairs);
    assert.equal(plan.pairs,best.pairs);
    near(loadedWeight(20,weights,plan.counts),best.kg);
  }
});

test('four 2.5 lb plates and a 45 lb bar make exactly 55 lb', () => {
  const lb = n => toKg(n,'lb');
  const plan = platePlan(lb(55),lb(45),stock([lb(2.5),4]));
  assert.equal(plan.exact,true);
  assert.deepEqual(plan.counts,[2]);
  near(fromKg(plan.kg,'lb'),55);
});

test('WASM maximum inventory, reversed order, and independent results', () => {
  const full = Array.from({length:8},(_,i) => ({kg:i+1,pieces:20}));
  const first = platePlan(740,20,full);
  assert.equal(first.pairs,80);
  assert.equal(first.exact,true);
  assert.deepEqual(platePlan(32,20,stock([3,4],[5,2])).counts,[2,0]);
  assert.deepEqual(platePlan(20,20,[]).counts,[]);
  assert.deepEqual(first.counts,Array(8).fill(10));
  assert.throws(() => platePlan(80,20,[...full,{kg:9,pieces:2}]),RangeError);
  for (const n of [0,NaN,Infinity,-1,2001]) {
    assert.throws(() => platePlan(n,20,[]),RangeError);
    assert.throws(() => platePlan(80,n,[]),RangeError);
    assert.throws(() => platePlan(80,20,stock([n,2])),RangeError);
  }
  for (const pieces of [-1,0.5,NaN,21]) {
    assert.throws(() => platePlan(80,20,stock([5,pieces])),RangeError);
  }
  assert.deepEqual(platePlan(30,20,stock([5,2])).counts,[1]);
});

test('missing or invalid WASM cannot silently fall back to JavaScript', async () => {
  await assert.rejects(createPlateSolver(new Uint8Array([0,1])),WebAssembly.CompileError);
});
