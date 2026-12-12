// Entradas financeiras regionais em centavos. Percentuais em pontos inteiros.
export const templeDefaults = {
  audience:1200, seats:200, occupancy:80, sessions:3, zones:2, existing:5, reuse:2,
  area:300, sqm:200557, site:0, chair:18000, lectern:350000, sound:1200000,
  extras:3500000, retrofit:3000000, properties:null, art:null, goods:null, sell:100,
  discount:0, fees:5, debts:0, before:18000000, operating:3000000, lost:0
};
export const giftDefaults = {
  tithes:5000000, gifts:1000000, restricted:500000, commitments:3000000, share:10,
  source:'donations', fund:0, months:24, proceeds:false,
  distribution:'draw', yieldRate:0, current:null, mission:10, visit:25000, food:40, housing:25, clothes:10, health:15, night:6500, kit:9000, medicine:6000
};
export function fraction(n,num,den=100){
  const x=BigInt(n)*BigInt(num);
  return Number((x+BigInt(den)/2n)/BigInt(den));
}
export function temples(t){
  const places=Math.floor(t.seats*t.occupancy/100);
  if(!places||!t.sessions)throw new RangeError('Não há lugares disponíveis por celebração.');
  const perWeek=places*t.sessions;
  const demand=Math.ceil(t.audience/perWeek);
  const need=Math.max(t.zones,demand);
  const keep=Math.min(t.reuse,t.existing);
  const build=Math.max(0,need-keep);
  const network=keep+build;
  const works=t.area*t.sqm, setup=t.chair*t.seats+t.lectern+t.sound;
  const unit=works+setup+t.site+t.extras;
  const transition=unit*build+t.retrofit*keep;
  const assets=[t.properties,t.art,t.goods];
  const full=assets.every(x=>x!==null), any=assets.some(x=>x!==null);
  const value=assets.reduce((a,b)=>a+(b??0),0);
  const sale=fraction(fraction(value,t.sell),100-t.discount);
  const costs=fraction(sale,t.fees);
  const net=sale-costs-t.debts;
  const balance=net-transition;
  const newAnnual=t.operating*network+t.lost;
  const saving=t.before-newAnnual;
  for(const n of [transition,balance,newAnnual,saving])if(!Number.isSafeInteger(n))throw new RangeError('O cenário ultrapassa o limite de cálculo. Reduza a área, os custos ou o público.');
  return {places,perWeek,demand,need,keep,build,network,works,setup,unit,transition,full,any,value,sale,costs,net,balance,newAnnual,saving};
}
export const fronts=['Alimentação','Acolhimento','Vestuário','Medicamentos','Obra missionária'];
export function campaigns(d,t,region,quick){
  const linked=d.source==='region', fast=d.source==='quick';
  const income=d.tithes+d.gifts;
  const free=Math.max(0,income-d.restricted);
  const eligible=linked && region.full && region.balance>0;
  const requested=fraction(free,d.share);
  const savings=linked ? Math.max(0,Math.floor(region.saving/12)) : 0;
  const operating=linked?Math.ceil(region.newAnnual/12):0;
  const available=free-d.commitments-operating;
  const general=quick.annual/12n;
  if(fast && general>750000000000000n)
    throw new RangeError('Reduza o valor do cenário de refeições para calcular campanhas com precisão em centavos.');
  const recurring=fast?Number(general):Math.max(0,Math.min(available,requested+savings));
  const reserve=fast?0:d.fund+(eligible && d.proceeds?region.balance:0);
  const preserve=d.distribution==='preserve' && !fast;
  const draw=preserve?Number(BigInt(reserve)*BigInt(d.yieldRate)/120000n):Math.floor(reserve/d.months);
  const pool=recurring+draw;
  const weights=[d.food,d.housing,d.clothes,d.health,d.mission];
  const sum=weights.reduce((a,b)=>a+b,0);
  const valid=sum<=100;
  const unitCosts=[quick.price,d.night,d.kit,d.medicine,d.visit];
  const rows=fronts.map((name,i)=>{
    const portion=v=>Number(BigInt(v)*BigInt(weights[i])/100n);
    const money=valid?portion(pool):0;
    const base=valid?portion(recurring):0;
    const volume=Math.floor(money/unitCosts[i]);
    return {name,pct:weights[i],money,base,volume,unit:unitCosts[i]};
  });
  const assigned=rows.reduce((total,r)=>total+r.money,0);
  const daily=Number(BigInt(rows[0].money)*12n/(365n*BigInt(quick.servings)*BigInt(quick.price)));
  return {preserve,income,free,requested,eligible,savings,operating,available,recurring,reserve,draw,pool,rows,sum,valid,assigned,unspent:pool-assigned,daily};
}
