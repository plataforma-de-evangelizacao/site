import {setupWorld,worldMethod,worldData} from './mundo-ui.js';
import {initial,limits,compute,readable,parseField,names,int,money} from './impacto.js';
import {templeDefaults,giftDefaults,temples,campaigns,fraction} from './regiao.js';
import {panels,config} from './panels.js';
import {icons,icon} from './icons.js';
const $=q=>document.querySelector(q), all=q=>[...document.querySelectorAll(q)];
const put=(q,v)=>$(q).textContent=v;
const hide=(q,v=true)=>$(q).hidden=v;
let state={...initial}, t={...templeDefaults}, d={...giftDefaults};
let model, region, charity, mode='meals', expanded=false, page='refeicoes';
const fields=[
  ['count','Instituições participantes','participation',5000],
  ['works','Construções','costs',500000,'building'],
  ['equipment','Equipamentos','costs',200000,'equipment'],
  ['upkeep','Manutenção','costs',100000,'wrench'],
  ['rate','Percentual de economia','conversion',10000],
  ['price','Custo por refeição','conversion',4000]
];
const help={
  expenses:['Gastos anuais por instituição','Use a média dos pagamentos previstos para um ano por instituição. Para uma obra em várias etapas, conte só a parcela deste ano. Inclua equipamentos e manutenção em linhas separadas. Você pode excluir categorias informando zero.'],
  rate:['Percentual de economia','Essa parcela do orçamento anual das três categorias seria destinada à alimentação. Escolha uma redução viável que preserve manutenção essencial, segurança e acessibilidade.'],
  price:['Custo por refeição','Inclua no valor de cada prato o preparo, a equipe, a entrega e os demais custos locais. O exemplo inicial de R$ 12,00 é hipotético. Veja dois valores publicados em Fontes e método.']
};
const months='Jan Fev Mar Abr Mai Jun Jul Ago Set Out Nov Dez'.split(' ');
const colors=['#00856b','#eda33a','#6cb6ad','#7266ae','#bf6346'];
const signed=v=>v<0?'−'+money(-v):money(v);
const rateText=n=>readable('rate',n)+'%';
let noticeTimer, liveTimer;
function notify(msg){
  put('#notice',msg);hide('#notice',false);clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>hide('#notice'),3300);
}
function dialog(which){$(which).showModal();document.body.classList.add('locked');}
function switchTab(tab){
  all('#tabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===tab));
  hide('#method',tab!=='method');hide('#sources',tab!=='sources');
  $('#details .dialog-body').scrollTop=0;
}
function openDetails(tab){
  put('#modal-title','Fontes e metodologia');
  switchTab(tab);dialog('#details');
}
function build(){
  panels();setupWorld();
  for(const [k,target] of [['t','temple'],['d','campaign']]){
    $('#'+k+'-live').onclick=()=>$('#'+target+'-summary').scrollIntoView({block:'start'});
  }
  $('#whatif').oninput=showCase;
  const programs=[['Missão',4890307777],['Educação',2688253476],['Forças de integração',529471255],['Assistência social',162066628]];
  const programSum=programs.reduce((s,[,v])=>s+v,0);
  $('#programs').innerHTML=programs.map(([name,v],i)=>{
    const pct=100*v/programSum;
    return '<div class="prog"><div class="lined"><h3>'+name+'</h3><b>'+pct.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%</b></div><div class="track"><span style="width:'+pct+'%;background:'+colors[i]+'"></span></div><span>'+money(v)+'</span></div>';
  }).join('');
  fields.forEach(([k,label,target,,sym])=>{
    const moneyField=k!=='rate'&&k!=='count';
    $('#'+target).insertAdjacentHTML('beforeend',`<div class="field"><div class="lined"><div class="field-title">${sym?icon(sym):''}<label for="val-${k}">${label}</label>${help[k]?'<button class="info" data-help="'+k+'" aria-label="Entenda '+label+'">'+icon('info')+'</button>':''}</div>
      <div class="inputbox">${moneyField?'<span>R$</span>':''}<input type="text" autocomplete="off" inputmode="${k==='price'||k==='rate'?'decimal':'numeric'}" id="val-${k}" aria-describedby="err-${k}">${k==='rate'?'<span>%</span>':''}</div></div>
      <input type="range" step="1" min="${limits[k][0]}" id="slider-${k}" aria-label="${label} (controle deslizante)">
      <small class="error" id="err-${k}" hidden></small></div>`);
  });
  $('#bars').innerHTML=months.map((m,i)=>'<button class="bar" data-month="'+i+'"><span></span><small>'+m+'</small></button>').join('');
  icons();
}
function sync(k,edit=false,drag=false){
  const slider=$('#slider-'+k),input=$('#val-'+k),v=state[k];
  if(!edit){input.value=readable(k,v);input.style.width=input.value.length>8?Math.ceil(input.value.length*.98)+'ch':'';hide('#err-'+k);input.removeAttribute('aria-invalid');}
  if(!drag){
    const normal=fields.find(x=>x[0]===k)[3];
    slider.max=v>normal?Math.min(limits[k][1],Math.ceil(v/normal)*normal):normal;
  }
  slider.value=v;
  const ratio=100*(v-slider.min)/(slider.max-slider.min);
  slider.style.setProperty('--progress',ratio+'%');
  slider.setAttribute('aria-valuetext',k==='rate'?rateText(v):k==='count'?int(v):money(k==='price'?v:v*100));
}
function bindInput(el,error,parse,set,formatted,message,optional=false){
  const valid=v=>v!==undefined && (v!==null || optional && !el.value.trim());
  function warn(b){error.hidden=!b;error.textContent=b?message:'';el.setAttribute('aria-invalid',String(b));}
  el.addEventListener('focus',()=>el.select());
  el.addEventListener('keydown',e=>{if(e.key==='Enter')el.blur();if(e.key==='Escape'){el.value=formatted();el.blur();}});
  el.addEventListener('input',()=>{
    const value=parse(el.value);warn(!valid(value));if(valid(value))set(value);
  });
  el.addEventListener('blur',()=>{
    if(!valid(parse(el.value))) notify('Valor inválido. Mantivemos o último valor aceito.');
    warn(false);el.value=formatted();
  });
}
function inputs(){
  fields.forEach(([k])=>{
    const range=$('#slider-'+k);
    range.addEventListener('input',()=>{
      state[k]=Number(range.value);sync(k,false,true);update();
    });
    let min=readable(k,limits[k][0]),max=readable(k,limits[k][1]);
    bindInput($('#val-'+k),$('#err-'+k),raw=>parseField(raw,k),v=>{
      state[k]=v;sync(k,true);update();
    },()=>readable(k,state[k]),'Use um valor '+(!['rate','price'].includes(k)?'inteiro ':'')+'entre '+min+' e '+max+'.');
  });
  $('#servings').onclick=e=>{if(e.target.tagName==='BUTTON'){state.servings=Number(e.target.textContent);update();}};
  $('#mode').onclick=e=>{if(e.target.dataset.key){mode=e.target.dataset.key;renderChart();}};
  $('#reset').onclick=()=>{
    state={...initial};mode='meals';expanded=false;fields.forEach(([k])=>sync(k));
    update();notify('Parâmetros de refeições redefinidos.');
  };
  $('#more').onclick=()=>{expanded=!expanded;renderTable();};
  all('.bar').forEach((bar,i)=>{
    ['pointerenter','focus','click'].forEach(type=>bar.addEventListener(type,()=>tip(i)));
    ['pointerleave','blur'].forEach(type=>bar.addEventListener(type,()=>hide('#tooltip')));
  });
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('.bar'))hide('#tooltip');});
  all('[data-open]').forEach(b=>b.onclick=()=>openDetails(b.dataset.open));
  all('[data-tab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));
  all('[data-help]').forEach(b=>b.onclick=()=>{
    const [title,body]=help[b.dataset.help];put('#help-title',title);put('#help-copy',body);dialog('#help');
    $('#learn').onclick=()=>{$('#help').close();openDetails(b.dataset.help==='rate'?'method':'sources');};
  });
  all('dialog').forEach(box=>{
    box.querySelector('.dialog-top button').onclick=()=>box.close();
    box.addEventListener('click',e=>{if(e.target===box){const r=box.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)box.close();}});
    box.addEventListener('close',()=>{if(!$('dialog[open]'))document.body.classList.remove('locked');});
  });
  $('#to-reports').onclick=()=>$('#details').close();
  all('[data-price]').forEach(b=>b.onclick=()=>{
    state.price=Number(b.dataset.price);sync('price');update();$('#details').close();
    if(!['refeicoes','campanhas'].includes(page))location.hash='refeicoes';
    notify('Custo por refeição atualizado para '+money(state.price,true)+'.');
  });
  inputPlans();
}
function groupSelection(selector,match){all(selector+' button').forEach(b=>b.setAttribute('aria-pressed',String(match(b))));}
function tip(i){
  const value=model.timeline[i][mode], el=$('#tooltip'), plot=$('.plot'),bar=all('.bar')[i];
  el.textContent=months[i]+' · '+(mode==='cash'?money(value,true):int(value)+' refeições');
  el.hidden=false;
  const rect=bar.getBoundingClientRect(), frame=plot.getBoundingClientRect();
  el.style.left=Math.max(0,Math.min(plot.offsetWidth-el.offsetWidth,rect.left-frame.left+rect.width/2-el.offsetWidth/2))+'px';
  el.style.top=(bar.querySelector('span').getBoundingClientRect().top-frame.top-el.offsetHeight-7)+'px';
}
function compact(x){
  return x.toLocaleString('pt-BR',{notation:'compact',maximumFractionDigits:2}).replace(/ /g,' ');
}
function renderChart(){
  hide('#tooltip');
  groupSelection('#mode',b=>b.dataset.key===mode);
  const max=Number(model.timeline[11][mode]);
  const scale=mode==='cash'?100:1;
  const rough=max/scale/4 || 1;
  const factor=10**Math.floor(Math.log10(rough));
  let step=([1,1.25,1.5,2,2.5,3,4,5,6,7.5,8,9,10].find(x=>x*factor>=rough)??10)*factor;
  step=Math.max(1/scale,Math.ceil(step*scale-1e-8)/scale);
  if(mode==='meals')step=Math.ceil(step);
  $('#axis').innerHTML=[4,3,2,1,0].map(i=>'<span><b>'+(mode==='cash'?'R$ ':'')+compact(i*step)+'</b></span>').join('');
  $('.plot').classList.toggle('as-money',mode==='cash');
  all('.bar').forEach((b,i)=>{
    const v=model.timeline[i][mode];
    b.querySelector('span').style.height=100*Number(v)/(4*step*scale)+'%';
    b.setAttribute('aria-label',months[i]+', acumulado de '+(mode==='cash'?money(v,true):int(v)+' refeições'));
  });
}
function renderTable(){
  $('#more').setAttribute('aria-expanded',String(expanded));
  put('#more span',expanded?'Menos períodos':'Mais períodos');
  $('#table-body').innerHTML=model.rows.slice(expanded?0:3).map(r=>'<tr><th scope="row">'+r.name+'</th><td>'+(r.positive&&!r.cash?'&lt; R$ 0,01':money(r.cash,true))+'</td><td>'+int(r.meals)+'</td></tr>').join('');
}
function renderFood(){
  const m=model;
  groupSelection('#servings',b=>Number(b.textContent)===state.servings);
  put('#people',int(m.people));put('#mini',int(m.people));
  const ration=state.servings===1?'1 refeição':state.servings+' refeições';
  put('#assumption',ration+' por pessoa durante 365 dias.');
  put('#annual',money(m.annual));put('#meals',int(m.meals));
  for (const id of ['#annual','#meals','#people']){
    const el=$(id), len=el.textContent.length;
    el.style.setProperty('--char',id==='#people'?Math.max(len,6):Math.max(len,10));
    el.classList.toggle('wide',len>(id==='#people'?9:14));
  }
  renderChart();renderTable();
  let start=0;
  const shares=m.amounts.map(a=>m.annual?Number(a)/Number(m.annual)*100:0);
  $('#arcs').innerHTML=shares.map((v,i)=>{
    const gap=v===100?0:Math.min(v/5,0.8);
    const s='<circle cx="60" cy="60" r="50" stroke="'+colors[i]+'" pathLength="100" stroke-dasharray="'+(v-gap)+' 100" stroke-dashoffset="'+(-start-gap/2)+'"/>';start+=v;return s;
  }).join('');
  put('#ring-rate',rateText(state.rate));
  $('#legend').innerHTML=shares.map((v,i)=>'<li><span style="--color:'+colors[i]+'">'+names[i]+'</span><b>'+v.toLocaleString('pt-BR',{maximumFractionDigits:1})+'%</b><small>'+money(m.amounts[i])+'</small></li>').join('');
  put('#total-cost','O gasto anual antes da redução seria de '+money(m.budget)+'.');
  const pct=Number(m.people)/645000000*100;
  const portion=pct>0&&pct<0.000001?'menos de 0,000001%':pct.toLocaleString('pt-BR',{maximumSignificantDigits:4})+'%';
  put('#ratio','O alcance diário simulado equivale a '+portion+' dessa estimativa.'+(pct>100?' O cenário supera a população de referência.':''));
  $('#equations').innerHTML='<article><h3>Cálculo da aba Refeições</h3><p>Somamos os gastos por instituição e multiplicamos pelo número de participantes e pela taxa de economia.</p><b>'+money(m.unit*100)+' × '+int(state.count)+' × '+rateText(state.rate)+' = '+money(m.annual)+'</b><p>Dividimos o valor pelo custo de cada refeição e arredondamos para baixo.</p><b>'+money(m.annual)+' ÷ '+money(state.price,true)+' ≈ '+int(m.meals)+' refeições</b><p>Para o alcance diário, usamos apenas pessoas que podem receber a quantidade escolhida durante todo o ano.</p><b>'+int(m.meals)+' ÷ 365 ÷ '+state.servings+' ≈ '+int(m.people)+' pessoas</b></article>';
}
function planValue(k){return k==='sharedPrice'?state.price:(k in t?t[k]:d[k]);}
function displayPlan(k){
  const val=planValue(k);if(val===null)return '';
  if(k==='yieldRate')return readable('rate',val);
  return config[k].unit==='R$'?money(val,k==='sharedPrice').slice(3):int(val);
}
function syncPlans(){
  all('[data-field]').forEach(el=>{
    if(document.activeElement!==el)el.value=displayPlan(el.dataset.field);
    if(el.dataset.field==='yieldRate')el.inputMode='decimal';
    const width=el.value.length;
    el.style.width=width>10?Math.ceil(width*.97)+'ch':'';
    el.style.fontSize=width>14?'.8rem':'';
  });
  $('#source').value=d.source;
  $('#distribution').value=d.distribution;
  hide('#return',d.distribution!=='preserve');hide('#term',d.distribution==='preserve');
}
function parsePlan(raw,k){
  const {unit,min,max}=config[k];
  if(raw.trim()===''&&(templeDefaults[k]===null||k==='current'))return null;
  let txt=raw.trim().replace(/^R\$\s*/,'').replace(/%$/,'').trim();
  if(/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(txt))txt=txt.replaceAll('.','');
  if((unit==='R$'||k==='yieldRate')?!/^\d+([.,]\d{0,2})?$/.test(txt):!/^\d+$/.test(txt))return undefined;
  const v=Number(txt.replace(',','.'));
  if(v<min||v>max)return undefined;
  return (unit==='R$'||k==='yieldRate')?Math.round(v*100):v;
}
function inputPlans(){
  for(const input of all('[data-field]')){
    const k=input.dataset.field,c=config[k];
    bindInput(input,$('#x-'+k+'-msg'),s=>parsePlan(s,k),v=>{
      if(k==='sharedPrice'){state.price=v;sync('price');}
      else if(k in t)t[k]=v;else d[k]=v;
      if(['sell','properties','art','goods','existing','reuse','discount','fees','debts'].includes(k))d.proceeds=false;
      update();
    },()=>displayPlan(k),'Informe um valor entre '+int(c.min)+' e '+int(c.max)+'.',templeDefaults[k]===null||k==='current');
  }
  $('#reset-t').onclick=()=>{t={...templeDefaults};d.proceeds=false;update();notify('Cenário de templos redefinido.');};
  $('#reset-d').onclick=()=>{d={...giftDefaults};update();notify('Campanhas redefinidas. O custo por refeição foi mantido.');};
  all('[data-sqm]').forEach(b=>b.onclick=()=>{t.sqm=Number(b.dataset.sqm);update();});
  all('[data-strategy]').forEach(b=>b.onclick=()=>{
    t.reuse=b.dataset.strategy==='keep'?Math.min(t.existing,region?.need??t.existing):0;d.proceeds=false;update();
    notify('Confira as avaliações dos bens disponíveis para este plano.');
  });
  all('[data-split]').forEach(b=>b.onclick=()=>{
    [d.food,d.housing,d.clothes,d.health,d.mission]=({balanced:[40,25,10,15,10],food:[100,0,0,0,0],shelter:[20,55,10,10,5]})[b.dataset.split];update();
  });
  $('#distribution').onchange=e=>{d.distribution=e.target.value;update();};
  $('#source').onchange=e=>{d.source=e.target.value;d.proceeds=false;update();};
  $('#proceeds').onchange=e=>{d.proceeds=e.target.checked;update();};
}
const ledger=rows=>'<dl class="ledger">'+rows.map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+b+'</dd></div>').join('')+'</dl>';
const card=(title,body)=>'<div class="result-box"><section class="card group"><h2>'+title+'</h2>'+body+'</section></div>';
const cap=(title,note,copy)=>'<section class="cap"><h2>'+title+'</h2><strong>'+note+'</strong><p>'+copy+'</p></section>';
const alertText=msg=>'<p class="warning">'+msg+'</p>';
function renderTemples(){
  const r=region;
  let msg=t.reuse>t.existing?alertText('O número de templos mantidos foi limitado aos '+int(t.existing)+' existentes.'):'';
  if(r.keep>r.need)msg+=alertText('Você manteve mais locais que o mínimo estimado. Os custos incluem todos os mantidos.');
  const delta=r.saving<0?'Aumento de custo':'Economia';
  const primary=cap('Templos necessários na região',int(r.need),int(r.keep)+(r.keep===1?' mantido · ':' mantidos · ')+int(r.build)+(r.build===1?' novo · ':' novos · ')+int(t.existing-r.keep)+' a reavaliar');
  const volume=card('Capacidade semanal',msg+ledger([
    ['Lugares previstos por celebração',int(r.places)],['Participações por templo',int(r.perWeek)],['Mínimo pela demanda',int(r.demand)],['Capacidade da rede proposta',int(r.network*r.perWeek)]
  ])+'<p class="note">Usamos o maior dos dois limites, público e distância. A distribuição uniforme entre celebrações é uma hipótese.</p>');
  const costs=card('Investimento em espaços',ledger([
    ['Construção por templo',money(r.works)],['Mobiliário e som por templo',money(r.setup)],['Terreno e complementos',money(t.site+t.extras)],['Total por templo novo',money(r.unit)],['Obras novas e adaptações',money(r.transition)]
  ])+'<p class="note">Construir todos os '+int(r.need)+' locais do zero custaria '+money(BigInt(r.unit)*BigInt(r.need))+'. O plano atual '+(r.transition<=r.unit*r.need?'reduz esse custo em ':'aumenta esse custo em ')+money(Math.abs(r.unit*r.need-r.transition))+'. A comparação exclui vendas.</p>');
  const stock=card('Saldo da mudança',!r.full?alertText('Avaliação pendente. Preencha as três categorias de bens, usando zero quando não houver itens. Ainda não há saldo de venda calculado.')+(r.any?ledger([['Avaliação parcial',money(r.value)]]):''):
    ledger([['Bens avaliados',money(r.value)],['Venda bruta estimada',money(r.sale)],['Custos da venda',money(r.costs)],['Dívidas e mudança',money(t.debts)],['Caixa líquido da venda',signed(r.net)],['Obras e adaptações',money(r.transition)],[r.balance<0?'Falta financiar':'Saldo único',money(Math.abs(r.balance))]])+
    '<p class="note">Este saldo é de caixa, não lucro contábil. Não se repete a cada ano.</p>');
  const annual=card('Funcionamento da rede',ledger([
    ['Custo atual por ano',money(t.before)],['Novo custo e perdas anuais',money(r.newAnnual)],[delta+' mensal',money(fraction(Math.abs(r.saving),1,12))],[delta+' anual',money(Math.abs(r.saving))]
  ])+'<button id="plan" class="solid">Simular campanhas com este plano</button>');
  $('#temple-summary').innerHTML=primary+volume+costs+stock+annual;
  $('#plan').onclick=()=>{d.source='region';d.proceeds=false;update();location.hash='campanhas';};
}
function renderCampaigns(){
  const q=charity,fast=d.source==='quick',link=d.source==='region';
  hide('#d-inputs',fast);hide('#use-sale',!link);
  put('#funding-note',fast?'Usa somente a economia anual da aba Refeições, repartida em 12 meses. Não há soma com dízimos ou vendas.':link?'Inclua os dízimos da mesma região dos templos. Deixe os custos dos espaços fora das demais despesas. O plano já desconta o novo custo da rede e adiciona a economia positiva à meta de repasse.':'Informe os totais mensais da comunidade. Inclua o funcionamento dos templos nas despesas. Este modo é independente das outras simulações.');
  if(!q.eligible)d.proceeds=false;
  $('#proceeds').checked=d.proceeds;$('#proceeds').disabled=!q.eligible;
  put('#fund-tip',q.eligible?'Saldo único disponível de '+money(region.balance)+'. Não o repita no fundo acumulado.':'Complete a avaliação em Templos. Só um saldo líquido positivo pode compor o fundo.');
  let warning='';
  if(!fast&&d.restricted>q.income) warning+=alertText('Receitas vinculadas acima da arrecadação. Confira os valores. O repasse recorrente é zero.');
  if(!fast&&q.available<0) warning+=alertText('Déficit mensal de '+money(-q.available)+'. A proposta destina apenas recursos já reservados para campanhas.');
  if(link&&!region.full)warning+=alertText('A venda não foi avaliada. O cenário de funcionamento pressupõe que as obras serão financiadas separadamente.');
  if(link&&region.full&&region.balance<0)warning+=alertText('Ainda faltam '+money(-region.balance)+' para a mudança. A previsão mensal depende de financiar essa diferença sem usar a verba social.');
  const breakdown=fast?[['Economia anual',money(model.annual)],['Verba mensal',money(q.pool)]]:[['Arrecadação mensal',money(q.income)],['Arrecadação anual projetada',money(q.income*12)],['Meta sobre receita livre',money(q.requested)],...(link?[['Economia adicional mensal',money(q.savings)],['Nova despesa dos espaços',money(q.operating)]]:[]),['Saldo após compromissos',signed(q.available)],['Repasse recorrente',money(q.recurring)],[q.preserve?'Rendimento mensal simulado':'Parcela mensal do fundo',money(q.draw)]];
  const pool=cap('Verba mensal para campanhas',money(q.pool),q.preserve?'Projeção em 12 meses de '+money(q.pool*12)+', sem consumir o fundo.':q.reserve?'Por '+int(d.months)+' meses. Depois, '+money(q.recurring)+' por mês.':'Projeção anual de '+money(q.recurring*12)+' com os valores atuais.');
  const profile=card('Como a verba se forma',warning+ledger(breakdown)+(q.preserve?'<p class="note">Fundo nominal de '+money(q.reserve)+' com retorno líquido hipotético de '+rateText(d.yieldRate)+' ao ano, sem garantia.</p>':q.reserve?'<p class="note">Fundo inicial de '+money(q.reserve)+'. O total projetado nos primeiros 12 meses é '+money(q.recurring*12+q.draw*Math.min(12,d.months))+'. Resíduos de centavos ficam no fundo.</p>':''));
  put('#sum',q.valid?q.sum+'% destinados · '+(100-q.sum)+'% em reserva.':'A soma é '+q.sum+'%. Reduza os percentuais para no máximo 100%.');
  $('#sum').className=q.valid?'note':'warning';
  $('#donut-split').innerHTML=q.valid?q.rows.map((r,i)=>'<span style="width:'+r.pct+'%;background:'+colors[i]+'"></span>').join(''):'';
  const impact=card('Plano mensal de atendimento',q.valid?
    q.rows.map((r,i)=>'<div class="service" style="--color:'+colors[i]+'"><h3>'+r.name+' · '+r.pct+'%</h3><b>'+money(r.money)+'</b><p>'+int(r.volume)+' '+['refeições','diárias de abrigo','kits de roupas','auxílios para medicamentos','visitas missionárias'][i]+(i===0?' · '+int(q.daily)+' pessoas por dia em média':'')+'</p></div>').join('')+
    ledger([['Total destinado',money(q.assigned)],['Reserva não distribuída',money(q.unspent)]])+'<p class="note">A média diária usa um mês de 365/12 dias e '+state.servings+(state.servings===1?' refeição':' refeições')+' por pessoa. São atendimentos potenciais. Uma pessoa pode receber vários apoios.</p>':alertText('A distribuição excede 100%. Ajuste as parcelas para calcular os atendimentos.'));
  const social=q.assigned-q.rows[4].money;
  const comparison=q.valid?card('Destinação mensal',ledger([['Ações sociais propostas',money(social)],['Obra missionária proposta',money(q.rows[4].money)],['Repasse social atual',d.current===null?'Não informado':money(d.current)],...(d.current!==null?[['Variação social',signed(social-d.current)]]:[])])):'';
  $('#campaign-summary').innerHTML=pool+profile+impact+comparison;
}
function showCase(){
  const rate=Number($('#whatif').value);
  const result=compute({...state,count:1,works:10256000,upkeep:19652000,equipment:0,rate:rate*100});
  put('#s-rate',rate+'%');
  $('#whatif').style.setProperty('--progress',rate+'%');
  $('#whatif').setAttribute('aria-valuetext',rate+'%');
  $('#report-result').innerHTML=ledger([['Economia hipotética',money(result.annual)],['Custo por refeição',money(state.price,true)],['Refeições em um ano',int(result.meals)],['Pessoas por dia ('+state.servings+(state.servings===1?' refeição)':' refeições)'),int(result.people)]]);
}
function update(){
  model=compute(state);
  renderFood();syncPlans();showCase();
  let error='';
  try{region=temples(t);renderTemples();}catch(e){region=null;error=e.message;$('#temple-summary').innerHTML=alertText(error);}
  try{
    if(d.source==='region'&&!region)throw new Error('Revise os parâmetros da aba Templos.');
    charity=campaigns(d,t,region,{...model,price:state.price,servings:state.servings});renderCampaigns();
  }catch(e){charity=null;$('#campaign-summary').innerHTML=alertText(e.message);}
  put('#t-live span',region?int(region.need)+(region.need===1?' templo':' templos')+' · '+int(region.build)+(region.build===1?' novo':' novos'):'Revise os parâmetros');
  put('#d-live span',charity?.valid?money(charity.pool)+'/mês':'Revise a divisão');
  clearTimeout(liveTimer);liveTimer=setTimeout(()=>put('#announcement',page==='refeicoes'?int(model.people)+' pessoas por dia':page==='templos'&&region?int(region.need)+' templos necessários':page==='campanhas'&&charity?money(charity.pool)+' por mês':''),300);
}
const pages={
 mundo:['Igrejas no mundo','Explore as doações, simule o valor de bens e compare o alcance da ajuda com a fome por região.'],
 refeicoes:['Simulador de impacto','Veja quantas refeições a economia em construções, equipamentos e manutenção poderia financiar.'],
 templos:['Templos e patrimônio','Estime quantos espaços a região precisa, o custo de um templo simples e o saldo de uma possível venda.'],
 campanhas:['Dízimos e campanhas','Simule repasses mensais para alimentação, acolhimento, roupas, medicamentos e obra missionária.'],
 balancos:['Balanços públicos','Veja o que duas instituições brasileiras publicaram sobre receitas e patrimônio.']
};
function navigate(){
  const name=location.hash.slice(1);
  page=Object.hasOwn(pages,name)?name:'refeicoes';
  all('.screen').forEach(el=>el.hidden=el.id!==page);
  all('#sections a').forEach(a=>{if(a.hash==='#'+page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  put('h1',pages[page][0]);put('.intro p',pages[page][1]);hide('.badge',page==='balancos');
  document.title=pages[page][0]+' • Atlas Solidário';
  $('#specific').innerHTML=page==='mundo'?worldMethod:page==='templos'?'<article><h3>Templos e patrimônio</h3><p>Multiplicamos os lugares por sua ocupação planejada e arredondamos para baixo. Depois multiplicamos pelos horários semanais. Dividimos o público por essa capacidade e arredondamos para cima, respeitando o mínimo regional.</p><p>Para as novas unidades somamos terreno, área vezes custo por m², mobiliário, som e complementos. Para as mantidas contamos apenas as adaptações. Descontamos esses gastos do caixa da venda depois de aplicar a parcela vendida, o desconto, os custos e as dívidas.</p><p>A economia anual compara os custos atuais com o custo da nova rede e as receitas perdidas.</p></article>':page==='campanhas'?'<article><h3>Dízimos e campanhas</h3><p>Da receita mensal, separamos as verbas vinculadas. Aplicamos o percentual sobre o restante. No modo com templos, acrescentamos à meta a economia mensal positiva. O repasse é limitado ao que permanece após as despesas, inclusive o novo custo dos espaços quando vinculado.</p><p>O fundo livre e o saldo único opcional são distribuídos pelo prazo escolhido ou geram renda mensal simulada pela taxa líquida anual dividida por 12. A parcela temporária é somada ao repasse. Aplicamos as porcentagens por campanha e dividimos pelos custos unitários, arredondando as unidades para baixo. O modo Refeições usa só 1/12 da economia anual.</p></article>':'';
  window.scrollTo(0,0);
}
function exportData(){
 if(page==='mundo')return worldData();
 const data=[['Atlas Solidário',pages[page][0]],[page==='balancos'?'Dados publicados por entidade. Médias mensais calculadas.':'Cenário hipotético. Valores em reais. Não representa patrimônio institucional.']];
 if(page==='refeicoes'){
  fields.forEach(([k,label])=>data.push([label,readable(k,state[k])+(k==='rate'?'%':'')]));
  data.push(['Refeições por pessoa/dia',state.servings],['Pessoas por dia por 365 dias',model.people],[],['Período','Economia (R$)','Refeições']);
  model.rows.forEach(r=>data.push([r.name,money(r.cash,true).slice(3),r.meals]));
  data.push([],['Acumulado','Economia (R$)','Refeições']);model.timeline.forEach((r,i)=>data.push([months[i],money(r.cash,true).slice(3),r.meals]));
 }else if(page==='balancos'){
  all('#balancos .reports:first-child section').forEach(el=>data.push([el.querySelector('h2').textContent],[el.querySelector('.subtitle').textContent],[el.querySelector('.highlight').innerText],[...el.querySelectorAll('p')].map(p=>p.innerText).join(' ' ).split('\n'),...[...el.querySelectorAll('.ledger div')].map(row=>[row.firstElementChild.textContent,row.lastElementChild.textContent]),[el.querySelector('a').href],[]));
  data.push([],['Simulação hipotética e distribuição publicada'],[$('#balancos .deep').innerText],[$('#balancos .reading').innerText]);
 }else{
  if(page==='campanhas')data.push(['Origem',$('#source').selectedOptions[0].text],['Uso do fundo',d.source==='quick'?'Sem fundo':$('#distribution').selectedOptions[0].text],['Saldo de venda incluído',d.proceeds?'Sim':'Não'],['Refeições por pessoa/dia',state.servings]);
  for(const el of all('#'+page+' [data-field]')){
    if(el.closest('[hidden]'))continue;
    const k=el.dataset.field,c=config[k];
    data.push([c.title+' '+c.unit,displayPlan(k)||(k==='current'?'Não informado':'A avaliar')]);
  }
  if(page==='campanhas'&&d.source==='region'&&region)data.push(['Custo anual atual da região',money(t.before)],['Custo anual após mudança',money(region.newAnnual)],['Saldo único',region.full?signed(region.balance):'Pendente']);
  all('#'+page+' aside section').forEach(s=>{
    data.push([], [s.querySelector('h2').innerText]);
    for(const node of s.querySelectorAll('strong,p,.ledger div,.service h3,.service b')){
      if(node.tagName==='DIV')data.push([node.firstElementChild.textContent,node.lastElementChild.textContent]);
      else data.push([node.textContent]);
    }
  });
 }
 if(page!=='balancos') data.push([],['Referências públicas'],...all('#sources article a[target]').map(a=>[a.textContent,a.href]));
 return data;
}
function setExport(open){hide('#options',!open);$('#export').setAttribute('aria-expanded',String(open));}
function bindExport(){
 $('#export').onclick=()=>setExport($('#options').hidden);
 document.addEventListener('click',e=>{if(!e.target.closest('.export'))setExport(false);});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('#options').hidden)$('#export').focus();setExport(false);hide('#tooltip');}});
 function canExport(){
   setExport(false);
   if((page==='mundo'&&$('#mundo').dataset.valid==='false')||(page==='campanhas'&&!charity?.valid)||(page==='templos'&&!region)){notify('Revise os parâmetros antes de exportar.');return false;}
   return true;
 }
 $('#csv').onclick=()=>{
   if(!canExport())return;
   const csv=exportData().map(r=>r.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(';')).join('\r\n');
   const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
   const a=document.createElement('a');a.href=url;a.download='atlas-'+page+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),4000);
 };
 $('#print').onclick=()=>{if(canExport())window.print();};
 window.addEventListener('beforeprint',()=>{
   setExport(false);
   put('#print-notes',page==='mundo'?'Simulação hipotética em US$. Fontes junto de cada registro.':page==='balancos'?'Fontes indicadas nos balanços.':'Cenário hipotético. Referências de IBGE/SINAPI (out. 2026), Receita Federal (2023), MapaSAN (2022), Prefeitura de Cuiabá (2025) e FAO (2025).');
   all('input[type=text]').forEach(el=>el.setAttribute('value',el.value));
 });
}
build();inputs();bindExport();
const preset=new URLSearchParams(location.search);
if(preset.has('count')){
  const candidate={...initial};
  for(const k of ['count','works','equipment','upkeep','rate','price']){
    if(preset.has(k))candidate[k]=Number(preset.get(k));
  }
  try{compute(candidate);state=candidate;}catch{state={...initial};}
}

fields.forEach(([k])=>sync(k));update();navigate();
if(location.hash)window.addEventListener('load',()=>requestAnimationFrame(()=>window.scrollTo(0,0)),{once:true});
window.addEventListener('hashchange',()=>{navigate();requestAnimationFrame(()=>window.scrollTo(0,0));});
window.addEventListener('resize',()=>hide('#tooltip'));
