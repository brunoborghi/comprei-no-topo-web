
type Page<T> = {items:T[];total:number;coverage?:{status:string}};
const origin='https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app';

export async function marketFeed<T extends {id:string;ticker?:string|null}>(
  resource:'calendar'|'news', symbols:string[], signal:AbortSignal,
  apiFetch:(input:string,init:RequestInit)=>Promise<Response>,
  currentUser:()=>unknown, version2:boolean,
) {
  const owner=currentUser();
  const rows=new Map<string,T>();
  const params=new URLSearchParams({tickers:[...new Set(symbols)].join(','),limit:'100'});
  if(version2) params.set('feedVersion','2');
  let partial=false;
  let total=0;
  let received=0;
  for(let page=1;page<=100;page++){
    if(signal.aborted || currentUser()!==owner) throw new DOMException('Sessão alterada','AbortError');
    params.set('page',String(page));
    const res=await apiFetch(origin+(resource==='calendar'?'/api/market/calendar':'/api/market/news')+'?'+params,{signal});
    if(!res.ok) throw new Error('Erro de consulta');
    const data=await res.json() as Page<T>;
    if(signal.aborted || currentUser()!==owner) throw new DOMException('Sessão alterada','AbortError');
    if(data.coverage?.status==='unavailable'||!Array.isArray(data.items)) throw new Error('Fontes indisponíveis');
    partial ||= data.coverage?.status==='partial';
    total=data.total??data.items.length;
    for(const item of data.items)rows.set([item.ticker??'',item.id].join('|'),item);
    received+=data.items.length;
    if(!data.items.length||received>=total)break;
  }
  return {items:[...rows.values()],partial:partial||rows.size<total};
}
