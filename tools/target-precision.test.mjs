import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeTargets} from '../src/services/targetPrecision.ts';
test('effective precision and tie-breaking',()=>{
 for(const n of [49.94,49.95,50,50.05,50.06]){
 const result=normalizeTargets({FIIs:50,Cripto:n});
 assert.equal(!!result,n>=49.95&&n<=50.05);
 if(result)assert.equal(Object.values(result).reduce((s,v)=>s+Math.round(v*100),0),10000);
 }
 assert.equal(normalizeTargets({FIIs:49.975,'Ações BR':49.975})['Ações BR'],50.02);
 assert.equal(normalizeTargets({FIIs:33.314,Cripto:33.314,Tesouro:33.324}),null);
 assert.equal(normalizeTargets({ETFs:40,'Ações BR':60}).ETFs,40);
 for(const v of [NaN,Infinity,-1,101])assert.equal(normalizeTargets({FIIs:v}),null);
 assert.equal(normalizeTargets({unknown:100}),null);
});
