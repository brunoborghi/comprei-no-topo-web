import {metricLabel, sample, readRisk} from '../src/services/observedRisk.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
test('zero observado, lacuna e denominador constante',()=>{
  assert.equal(metricLabel({value:0,n:12}), '0,00');
  assert.equal(metricLabel({value:1,n:11}), '—');
  assert.equal(metricLabel({value:null,n:12}), '—');
  assert.match(sample({reason:'constant_benchmark',n:12}), /IBOV sem variância/);
});
test('vínculo ao dono e à revisão de rentabilidade',()=>{
  const risk={revision:'a',portfolio:{},pairs:[],rows:[],rates:[]};
  const snapshot={risk,ownerId:'test',consolidatedSummary:{returns:{revision:'a'}}};
  assert.equal(readRisk(snapshot,'test'),risk);
  assert.equal(readRisk(snapshot,'other'),undefined);
  assert.equal(readRisk({...snapshot,risk:{...risk,revision:'b'}},'test'),undefined);
});
