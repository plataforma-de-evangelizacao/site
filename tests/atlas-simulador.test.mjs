import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compute,initial,parseField,money} from '../v49/assets/simulador/impacto.js';
import {templeDefaults as t, giftDefaults as d,temples,campaigns} from '../v49/assets/simulador/regiao.js';
const base=compute(initial);
const plan=temples(t);
const quick={...initial,...base};
const campaign=(patch,scenario=plan)=>campaigns({...d,...patch},t,scenario,quick);
test('Exemplo inicial e períodos',()=>{
 assert.equal(base.annual,6000000000n); assert.equal(base.people,13698n);assert.equal(base.meals,5000000n);
 assert.equal(base.rows[3].meals,13698n);assert.equal(base.rows[4].meals,95890n);assert.equal(base.rows[5].cash,500000000n);
 assert.equal(base.timeline.at(-1).meals,base.meals);assert.equal(compute({...initial,servings:2}).people,6849n);
});
test('Zeros, valor unitário mínimo e arredondamento',()=>{
 for(const patch of [{count:0},{rate:0},{equipment:0,works:0,upkeep:0}]) assert.equal(compute({...initial,...patch}).meals,0n);
 assert.throws(()=>compute({...initial,price:0}));
 assert.equal(compute({...initial,count:1,works:365,upkeep:0,equipment:0,price:100,rate:10000}).people,1n);
 assert.equal(compute({...initial,count:1,works:364,upkeep:0,equipment:0,price:100,rate:10000}).people,0n);
 for(let r=1;r<=10000;r+=97){
  const m=compute({...initial,works:113,equipment:23,upkeep:1,rate:r,count:7,price:1});
  assert.equal(m.amounts.reduce((a,b)=>a+b),m.annual);
  assert.equal(m.meals,BigInt(Math.round(137*7*r/100)));assert.equal(m.rows.at(-1).cash,m.annual);
 }
});
test('Formato brasileiro e valores extremos',()=>{
 assert.equal(parseField('R$ 1.000,00','price'),100000);assert.equal(parseField('1.500','count'),1500);
 assert.equal(parseField('14,89','price'),1489);assert.equal(parseField('0','price'),null);
 assert.equal(parseField('-1','count'),null);assert.equal(parseField('3,5','count'),null);
 assert.equal(parseField('101%','rate'),null);assert.equal(parseField('1,25%','rate'),125);
 const maximum=compute({count:1000000,works:100000000,upkeep:100000000,equipment:100000000,rate:10000,price:1,servings:1});
 assert.equal(maximum.meals,30000000000000000n);
 assert.equal(money(maximum.annual),'R$ 300.000.000.000.000');
});
test('Capacidade, acesso, ocupação e substituição',()=>{
 assert.equal(plan.need,3);assert.equal(plan.unit,68817100);assert.equal(plan.transition,74817100);
 assert.equal(plan.network,3);assert.equal(plan.saving,9000000);
 assert.equal(temples({...t,zones:6}).need,6);assert.equal(temples({...t,reuse:0}).build,3);
 assert.equal(temples({...t,audience:1441}).need,4);assert.equal(temples({...t,audience:1440}).need,3);
 assert.throws(()=>temples({...t,seats:1,occupancy:1}));
 assert.equal(temples({...t,existing:1}).keep,1);
});
test('Avaliação parcial, venda líquida e déficit',()=>{
 const sale={...t,properties:200000000,art:0,goods:0};
 assert.equal(plan.full,false);assert.equal(temples({...sale,art:null}).full,false);
 assert.equal(temples(sale).balance,115182900);
 assert.equal(temples({...sale,fees:0,sell:50,discount:10,debts:50000}).net,89950000);
 assert.equal(temples({...sale,properties:0}).balance,-74817100);
 assert.equal(campaign({source:'region',proceeds:true},temples({...sale,properties:0})).draw,0);
 assert.equal(campaign({source:'region',proceeds:true},temples({...sale,goods:null})).draw,0);
});
test('Protege vinculações e limita repasse ao saldo',()=>{
 assert.equal(campaign({}).pool,550000);
 assert.equal(campaign({restricted:6000001}).pool,0);
 assert.equal(campaign({commitments:6000000}).pool,0);
 assert.equal(campaign({share:100}).pool,2500000);
 assert.equal(campaign({source:'region',share:100}).pool,1750000);
 assert.equal(campaign({source:'quick',fund:5000000}).pool,500000000);
 assert.equal(campaign({source:'region',proceeds:true}).pool,1300000);
 assert.equal(campaign({source:'region'},temples({...t,operating:30000000})).pool,0);
});
test('Fundo temporário e rendimento sem dupla contagem',()=>{
 const sale=temples({...t,properties:200000000,art:0,goods:0});
 const state={source:'region',proceeds:true};
 assert.equal(campaign(state,sale).pool,6099287);
 assert.equal(campaign({...state,distribution:'preserve'},sale).pool,1300000);
 assert.equal(campaign({...state,distribution:'preserve',yieldRate:600},sale).pool,1875914);
 assert.equal(campaign({fund:120000,months:12}).draw,10000);
});
test('Distribuição social e missionária',()=>{
 assert.equal(campaign({food:41}).valid,false);assert.equal(campaign({food:41}).assigned,0);
 assert.equal(campaign({mission:0}).unspent,55000);
 for(let i=0;i<200;i++){
   const x=campaign({fund:1381*i,months:1});
   assert.ok(x.assigned<=x.pool);assert.equal(x.assigned+x.unspent,x.pool);assert.equal(x.rows.length,5);
   for(const line of x.rows)assert.ok(line.volume*line.unit<=line.money);
 }
});
test('Transferência hipotética das despesas publicadas',()=>{
 const x=compute({...initial,count:1,works:10256000,equipment:0,upkeep:19652000,rate:500});
 assert.equal(x.annual,149540000n);assert.equal(x.meals,124616n);assert.equal(x.people,341n);
});
import {globalPlan,defaults as w,samples,regions} from '../v49/assets/simulador/mundo.js';
test('Referência mundial e decomposição sem contagem dupla',()=>{
 assert.equal(regions.reduce((s,r)=>s+r[1],0),30610);
 assert.equal(regions.reduce((s,r)=>s+r[2],0),6003509966);
 assert.deepEqual(samples,[19583,36310,196129]);
 const a=globalPlan(w);
 assert.equal(a.inventory.reduce((s,v)=>s+v,0),921806300000);
 assert.equal(a.balance,427790851000);assert.equal(a.giving,10810000000);
 assert.equal(a.reach,22054481n);assert.equal(a.local,a.reach);
 assert.equal(a.pay+a.homes,35250000000);
});
test('Déficit e custo separado de salários e moradia',()=>{
 const a=globalPlan({...w,average:samples[0],donations:0});
 assert.ok(a.balance<0);assert.equal(a.fund,0);assert.equal(a.reach,0n);
 assert.equal(globalPlan({...w,salary:0,housing:0}).annual,globalPlan(w).annual);
 assert.equal(globalPlan({...w,coverage:0}).reach,0n);
 assert.equal(globalPlan({...w,destination:0}).local,0n);
 assert.equal(globalPlan({...w,art:91}).valid,false);
 assert.throws(()=>globalPlan({...w,meal:0}),RangeError);
});
import {compareLocal} from '../v49/assets/simulador/mundo.js';
test('Entidades, moedas e territórios separados',()=>{
 assert.equal(compareLocal(0,100,1200).people,401n);
 assert.equal(compareLocal(1,100,1200).people,189n);
 assert.equal(compareLocal(2,100,391).people,9988n);
});
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
test('Seção do Atlas em português, espanhol e inglês',()=>{
 const html=readFileSync(new URL('../v49/atlas-solidario.html',import.meta.url),'utf8');
 const script=readFileSync(new URL('../v49/assets/atlas-simulador.js',import.meta.url),'utf8');
 const labels=[...html.matchAll(/data-sim="([^"]+)">([^<]+)/g)].map(([,sim,textContent])=>({dataset:{sim},textContent}));
 const nodes=Object.fromEntries([...html.matchAll(/id="(sim-[a-z]+)" value="([0-9.]+)"/g)].map(([,id,v])=>['#'+id,{valueAsNumber:Number(v),validity:{valid:true}}]));
 const root={querySelector:key=>nodes[key]??(nodes[key]={}),addEventListener(){}};
 const document={documentElement:{lang:'pt-BR'},getElementById:()=>root,querySelectorAll:()=>labels};
 const env={document,URLSearchParams,compute,money,MutationObserver:class{observe(){}}};
 runInNewContext(script.slice(script.indexOf('const box=')),env);
 const label=k=>labels.find(l=>l.dataset.sim===k).textContent;
 assert.ok(label('intro').includes('hipotético'));
 for(const [lang,count,meal] of [['en','Institutions','Meal (R$)'],['es','Instituciones','Comida (R$)'],['pt-BR','Instituições','Refeição (R$)']]){
   document.documentElement.lang=lang;
   env.translateSimulator();
   assert.equal(label('count'),count);assert.equal(label('price'),meal);
   assert.ok(labels.every(l=>l.textContent));
   assert.equal(nodes['#sim-people'].textContent,(13698).toLocaleString(lang));
 }
});
