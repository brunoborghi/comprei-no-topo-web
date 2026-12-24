import test from 'node:test';
import assert from 'node:assert/strict';
import {marketFeed} from '../src/services/marketFeed.ts';

for (const v2 of [true,false]) {
  test('feed preserves portfolio and paging, version 2 = '+v2, async()=>{
    const symbols=Array.from({length:36},(_,i)=>'TEST'+i);
    const controller=new AbortController();
    const calls=[];
    const fetchPage=async url=>{
      const query=new URL(url).searchParams;
      calls.push(query.get('page'));
      assert.equal(query.get('feedVersion'),v2?'2':null);
      assert.equal(query.get('tickers'),symbols.join(','));
      return Response.json({items:calls.length===1?[{id:'a'},{id:'b'}]:[{id:'a'}],total:3});
    };
    const feed=await marketFeed('news',symbols,controller.signal,fetchPage,()=>1,v2);
    assert.deepEqual(calls,['1','2']);
    assert.deepEqual(feed.items,[{id:'a'},{id:'b'}]);
    assert.equal(feed.partial,true);
  });
}
test('calendar failure differs from empty response',async()=>{
  const read=status=>marketFeed('calendar',[],new AbortController().signal,async()=>Response.json({items:[],total:0,coverage:{status}}),()=>1,true);
  await assert.rejects(read('unavailable'),/indisponíveis/);
  assert.deepEqual(await read('available'),{items:[],partial:false});
});
test('ignore results when the owner changes before JSON arrives', async()=>{
  let owner=1;
  const response=async()=>{owner=2;return Response.json({items:[{id:'old'}],total:1});};
  await assert.rejects(marketFeed('news',[],new AbortController().signal,response,()=>owner,true),{name:'AbortError'});
});
