import test from 'node:test';
import assert from 'node:assert/strict';
import {marketReading} from '../src/services/marketReading.ts';

test('zero, ausência, vencimento, exemplo e contrato antigo',()=>{
  const field={value:0,unit:'percent',nature:'observed',coverage:'complete',asOf:'2026-12-23T11:00:00Z',validUntil:'2026-12-23T13:00:00Z'};
  const read=patch=>marketReading({price:99,trace:{fields:{price:{...field,...patch}}}},'price',Date.parse('2026-12-23T12:00:00Z'));
  assert.deepEqual(read({}),{state:'observed',value:0});
  assert.deepEqual(read({value:null}),{state:'missing',value:null});
  assert.deepEqual(read({validUntil:'2026-12-23T12:00:00Z'}),{state:'stale',value:null});
  assert.deepEqual(read({nature:'illustrative'}),{state:'illustrative',value:null});
  assert.deepEqual(marketReading({price:0},'price'),{state:'legacy',value:0});
});
