import test from 'node:test';
import assert from 'node:assert/strict';
import {totalKg,changePair} from '../src/load.mjs';
import {connectCalculators} from '../src/transfer.mjs';

const stock = [{kg:5,pieces:3},{kg:3,pieces:4},{kg:1.25,pieces:2}];

test('symmetric manual changes, fractional mass and alternate bar', () => {
  const initial = [0,2,0];
  assert.equal(totalKg(20,stock,initial),32);
  const added = changePair(stock,initial,2,1);
  assert.equal(totalKg(15,stock,added),29.5);
  assert.deepEqual(changePair(stock,added,2,-1),initial);
  assert.deepEqual(initial,[0,2,0]);
  assert.equal(totalKg(15,[],[]),15);
});

test('reject excess pairs, unpaired discs and malformed plans', () => {
  assert.throws(() => changePair(stock,[1,0,0],0,1),RangeError);
  assert.throws(() => changePair(stock,[0,0,0],2,-1),RangeError);
  assert.throws(() => totalKg(20,stock,[0,1.5,0]),RangeError);
  assert.throws(() => totalKg(20,stock,[0,1]),RangeError);
});

function setup() {
  const sendToPlates = new EventTarget();
  const sendToStrength = new EventTarget();
  const reset = new EventTarget();
  const state = {max:null,target:null,lift:null};
  const dispose = connectCalculators({
    max:{getResultKg:() => state.max, reset:() => state.max = null},
    plates:{setTargetKg:kg => state.target = kg, reset:() => state.target = null},
    strength:{setLiftKg:kg => state.lift = kg, reset:() => state.lift = null},
    sendToPlates,sendToStrength,reset
  });
  const click = btn => () => btn.dispatchEvent(new Event('click'));
  return {state,dispose,plates:click(sendToPlates),strength:click(sendToStrength),reset:click(reset)};
}

test('explicit transfer only, preserves precision and latest value', () => {
  const c = setup();
  c.state.max = 68.22535060723405;
  assert.equal(c.state.target,null);
  c.plates();
  assert.equal(c.state.target,c.state.max);
  assert.equal(c.state.lift,null);
  c.state.max = 70;
  c.strength();
  assert.equal(c.state.lift,70);
  assert.equal(c.state.target,68.22535060723405);
  c.reset();
  assert.deepEqual(c.state,{max:null,target:null,lift:null});
});

test('invalid results and detached controls do not transfer', () => {
  const c = setup();
  for (const value of [0,null,NaN,-1,Infinity]) {
    c.state.max = value;
    c.plates();
    c.strength();
  }
  c.dispose();
  c.state.max = 32;
  c.plates();
  assert.equal(c.state.target,null);
  assert.equal(c.state.lift,null);
});
