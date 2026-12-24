const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {stripTypeScriptTypes} = require('node:module');
const vm = require('node:vm');

function client(auth, fetch) {
  const source = fs.readFileSync('src/services/apiClient.ts', 'utf8');
  const js = stripTypeScriptTypes(source)
    .replace("import { auth } from '../firebase';", '')
    .replaceAll('export ', '') + '\nexports.apiFetch = apiFetch;';
  const exports = {};
  vm.runInNewContext(js, {auth, exports, fetch, Headers, Response, DOMException});
  return exports.apiFetch;
}

test('troca de conta durante a geração não entrega o briefing anterior', async () => {
  const auth = {currentUser: {getIdToken: async () => 'fixture-A'}};
  const other = {getIdToken: async () => 'fixture-B'};
  const request = client(auth, async () => {
    auth.currentUser = other;
    return Response.json({briefing: {headline: 'PRIVATE_A'}});
  });
  await assert.rejects(request('/api/ai/market-briefing', {method:'POST'}), {name:'AbortError'});
});

test('renovação não reenvia um arquivo sob outra identidade', async () => {
  let calls = 0;
  const auth = {currentUser: {getIdToken: async refresh => {
    if (refresh) auth.currentUser = {getIdToken: async () => 'fixture-B'};
    return refresh ? 'new-fixture' : 'fixture-A';
  }}};
  const request = client(auth, async () => {
    calls++;
    return new Response('', {status:401});
  });
  await assert.rejects(request('/api/ai/analyze-import', {method:'POST'}), {name:'AbortError'});
  assert.equal(calls, 1);
});

test('dados de mercado continuam disponíveis sem consultar IA', async () => {
  const auth = {currentUser: {getIdToken: async () => 'fixture'}};
  const request = client(auth, async input => {
    assert.equal(input, '/api/market/quotes');
    return Response.json({price: 10});
  });
  const result = await request('/api/market/quotes');
  assert.equal((await result.json()).price, 10);
});
