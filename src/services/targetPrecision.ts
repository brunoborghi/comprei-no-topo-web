import type {AssetClass} from '../types';
const classes:AssetClass[]=['Ações BR','FIIs','ETFs','BDRs','Stocks EUA','Cripto','Tesouro','Renda Fixa','Previdência / Outros'];
export function normalizeTargets(input:Partial<Record<AssetClass,number>>){
  if(Object.keys(input).some(key=>!classes.includes(key as AssetClass)))return null;
  const units={} as Record<AssetClass,number>;
  let total=0;
  let largest=classes[0];
  for(const key of classes){
    const value=key in input?input[key]:0;
    if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>100)return null;
    const [whole,part='']=String(value).split('.');
    const digits=part.padEnd(3,'0');
    units[key]=value<0.005?0:Number(whole)*100+Number(digits.slice(0,2))+(Number(digits[2])>=5?1:0);
    if(units[key]>units[largest])largest=key;
    total+=units[key];
  }
  if(Math.abs(10000-total)>5)return null;
  units[largest]+=10000-total;
  for(const key of classes)units[key]/=100;
  return units;
}
