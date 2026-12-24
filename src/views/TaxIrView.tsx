import React, { useEffect, useState } from 'react';
import { apiFetch } from '../services/apiClient';

type Line = {title:string, detail:string, copy:string};
type Report = {reconciliationTemplate?:string,year:number, exercise:number, years:number[], version:string, notice:string,
  sections:{title:string,empty:string,rows:Line[],csv:string}[]};

export function TaxIrView({masked}:{masked:boolean}) {
  const [year,select] = useState<number>();
  const [attempt,retry] = useState(0);
  const [data,set] = useState<Report>();
  const [error,fail] = useState(false);
  const [tab,show] = useState(0);
  const [message,notify] = useState('');
  const upload=React.useRef<File|undefined>(undefined);
  useEffect(()=>{
    const file=upload.current;
    upload.current=undefined;
    show(0);
    const controller = new AbortController();
    const {signal} = controller;
    fail(false);
    notify('');
    const base = 'https://comprei-no-topo-api-dotnet10-213953763714.us-west2.run.app';
    apiFetch(file ? base + '/api/v1/portfolio/tax-report/reconcile' : base + '/api/v1/portfolio/tax-report' + (year ? '?year='+year : ''),{signal,cache:'no-store',...(file?{method:'POST',headers:{'Content-Type':'application/json'},body:file}:{})})
      .then(async response=>{
        if(!response.ok) throw Error();
        const report:Report=await response.json();
        if(!signal.aborted) set(report);
      }).catch(()=>{if(!signal.aborted)fail(true)});
    return ()=>controller.abort();
  },[year,attempt]);
  if(error) return <div role="alert">Falha na conferência. Verifique o arquivo e a versão da carteira. <button onClick={()=>retry(n=>n+1)}>Reabrir relatório</button></div>;
  if(!data) return <div role="status">Carregando Imposto de Renda…</div>;
  const section=data.sections[tab];
  function download(template=false){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([template?data!.reconciliationTemplate!:section.csv],{type:template?'application/json':'text/csv;charset=utf-8'}));
    a.download=template?'IRPF-'+data!.year+'.json':'IRPF-'+data!.year+'-'+tab+'.csv';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  return <section className="space-y-4 p-4">
    <h2 className="text-xl font-semibold">Imposto de Renda</h2>
    <label>Ano-calendário <select value={data.year} onChange={ev=>{set(undefined);select(Number(ev.target.value))}}>
      {data.years.map(y=><option key={y}>{y}</option>)}</select></label>
    <p>Exercício {data.exercise} · {data.version}</p>
    <p>{data.notice}</p>
    <div className="flex flex-wrap gap-3">{data.sections.map((s,i)=>
      <button className="px-3 py-2 border-b-2 aria-pressed:font-bold" key={s.title}
        aria-pressed={tab===i} onClick={()=>show(i)}>{s.title}</button>)}</div>
    {masked ? <p>Dados ocultos · •••</p> : <>
      {data.reconciliationTemplate && <div className="flex flex-wrap gap-4">
        <button onClick={()=>download(true)}>Baixar modelo JSON</button>
        <label>Conferir JSON preenchido <input type="file" accept=".json" onChange={ev=>{
          const file=ev.target.files?.[0];
          if(file){upload.current=file;set(undefined);retry(n=>n+1)}
        }}/></label>
      </div>}
      <button disabled={!section.rows.length} onClick={()=>download()}>Exportar CSV</button>
      <p role="status">{message}</p>
      {!section.rows.length && <p>{section.empty}</p>}
      {section.rows.map((row,i)=><article className="space-y-2 border rounded-lg p-4" key={i}>
        <h3 className="font-semibold">{row.title}</h3><p>{row.detail}</p>
        <button onClick={()=>navigator.clipboard.writeText(row.copy).then(()=>notify('Referência copiada.'),()=>notify('Falha ao copiar.'))}>Copiar referência</button>
      </article>)}
    </>}
  </section>;
}
