// Gastos em reais inteiros, taxa em centésimos de ponto percentual e refeição em centavos.
export const initial = Object.freeze({count:1000, works:200000, equipment:75000, upkeep:25000, rate:2000, price:1200, servings:1});
export const limits = Object.freeze({
  count:[0,4700000], works:[0,100000000], equipment:[0,100000000], upkeep:[0,100000000],
  rate:[0,10000], price:[1,100000], servings:[1,3]
});
export const periods = [
  ['Segundo',1,31536000],['Minuto',1,525600],['Hora',1,8760],['Dia',1,365],
  ['Semana',7,365],['Mês médio',1,12],['Ano',1,1]
];
export const names=['Construções','Equipamentos','Manutenção'];
export function compute(state){
  for (const [key,[lo,hi]] of Object.entries(limits)) {
    if (!Number.isSafeInteger(state[key]) || state[key]<lo || state[key]>hi) throw new RangeError(key);
  }
  const {count,works,equipment,upkeep,rate,price,servings} = state;
  const expenses=[works,equipment,upkeep];
  const unit=works+equipment+upkeep;
  // Arredonda a economia total uma vez. Distribui centavos residuais pelos maiores restos.
  const raw=expenses.map(value=>BigInt(value)*BigInt(count)*BigInt(rate));
  const annual=(raw.reduce((a,b)=>a+b,0n)+50n)/100n;
  const amounts=raw.map(v=>v/100n);
  const balance=Number(annual-amounts.reduce((a,b)=>a+b,0n));
  const order=[0,1,2].sort((a,b)=>Number(raw[b]%100n-raw[a]%100n));
  for(let i=0;i<balance;i++) amounts[order[i]]++;
  const slice=(num,den)=>{
    const c=annual*BigInt(num), d=BigInt(den);
    return {cash:(c+d/2n)/d, meals:c/(d*BigInt(price)), positive:c>0n};
  };
  const timeline=Array.from({length:12},(_,i)=>slice(i+1,12));
  const rows=periods.map(([name,a,b])=>({name,...slice(a,b)}));
  const meals=annual/BigInt(price);
  const people=meals/(365n*BigInt(servings));
  return {unit, budget:BigInt(unit)*BigInt(count)*100n, amounts, annual, meals, people, timeline, rows};
}
export const int=v=>v.toLocaleString('pt-BR');
export function money(cents,force=false){
  const c=BigInt(cents);
  return 'R$ '+int(c/100n)+(force || c%100n ? ','+String(c%100n).padStart(2,'0'):'');
}
export function parseField(raw,key){
  const moneyOrRate=key==='price'||key==='rate';
  let value=raw.trim().replace(/^R\$\s*/i,'').replace(/%$/,'').trim();
  if(/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(value)) value=value.replaceAll('.','');
  if(!/^\d+(?:[,.]\d{0,2})?$/.test(value)) return null;
  const [whole,part='']=value.split(/[,.]/);
  if(!moneyOrRate && Number(part)!==0) return null;
  const result=Number(whole)*(moneyOrRate?100:1)+Number(part.padEnd(2,'0'));
  const [min,max]=limits[key];
  return Number.isSafeInteger(result) && result>=min && result<=max ? result : null;
}
export function readable(key,value){
  if(key==='price'||key==='rate')return (value/100).toLocaleString('pt-BR',{minimumFractionDigits:key==='price'?2:0,maximumFractionDigits:2});
  return int(value);
}
