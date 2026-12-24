import assert from 'node:assert/strict';
import test from 'node:test';
import {simulatePath, readGoal, magicUnits} from '../src/services/fireProjection.ts';

test('saldo nulo, aporte final e horizonte sem alcance',()=>{
  const path=simulatePath(0,100,0,4,30,4);
  assert.equal(path.fireMonthReached,12);
  assert.equal(path.yearly[1].balance,1200);
  assert.equal(simulatePath(100,0,0,4,30,4).fireMonthReached,null);
  assert.equal(simulatePath(1200,0,0,4,30,4).fireMonthReached,0);
  assert.ok(Math.abs(simulatePath(1000,0,10,4,1,4).yearly[1].balance-1100)<1e-8);
  assert.throws(()=>simulatePath(1,0,NaN,4,1,4));
});
test('meta versionada, cenário isolado e arredondamento',()=>{
  const goal=Object.freeze({revision:7,monthlyIncomeBrl:5000,swrPct:5});
  assert.equal(readGoal(goal),goal);
  assert.equal(readGoal({...goal,revision:0}),undefined);
  simulatePath(0,3000,6.5,4,30,8000);
  assert.equal(goal.monthlyIncomeBrl,5000);
  assert.equal(magicUnits(7),172);
  assert.equal(magicUnits(6),200);
  assert.equal(magicUnits(0),null);
});
