import {localReports,compareLocal,references,regions,hunger,samples,defaults,globalPlan,totals} from './mundo.js';

const $=q=>document.querySelector(q);
const fmt=n=>n.toLocaleString('pt-BR'), dollar=n=>(n<0?'−':'')+'US$ '+fmt(Math.abs(n));
const link=i=>`<a href="${Object.values(references)[i]}" target="_blank" rel="noopener noreferrer">${Object.keys(references)[i]} ↗</a>`;
const families=['Igrejas africanas independentes','Anglicanas','Batistas','Discípulos de Cristo e Igrejas de Cristo','Evangélicas','Movimento de Santidade','Luteranas','Mar Thoma','Metodistas','Morávias e igrejas históricas de paz','Veterocatólicas','Ortodoxas de tradição bizantina','Ortodoxas orientais','Pentecostais','Reformadas, incluindo presbiterianas','Adventista do Sétimo Dia','Igreja Assíria','Exército de Salvação','Católica Romana','Igrejas unidas e em união'];
const pct=[0,100,.01], cash=[0,100000000,1];
const labels={
 coverage:['Congregações incluídas (%)',...pct],average:['Bens por congregação (US$)',...cash],
 land:['Terrenos (%)',...pct],gear:['Equipamentos (%)',...pct],art:['Arte e objetos (%)',...pct],other:['Outros ativos livres por unidade (US$)',...cash],
 sell:['Bens vendidos (%)',...pct],loss:['Desconto e custos da venda (%)',...pct],debt:['Dívidas sobre a parcela vendida (%)',...pct],
 replace:['Reposição dos espaços vendidos (%)',...pct],temple:['Templo simples completo (US$)',...cash],
 years:['Anos para usar o saldo',1,100,1],donations:['Doações redirecionadas (%)',...pct],food:['Parcela para alimentação (%)',...pct],
 meal:['Custo por refeição (US$)',.01,10000,.01],servings:['Refeições por pessoa ao dia',1,3,1],
 destination:['Verba alimentar para a região (%)',...pct],staff:['Líderes pagos por 100 comunidades',0,1000,1],
 salary:['Salário anual por líder (US$)',0,10000000,1],housing:['Moradia anual por líder (US$)',0,10000000,1]
};
const inputs=keys=>`<div class="wfields">${keys.split(' ').map(k=>{
 const [name,min,max,step]=labels[k];
 return `<label>${name}<input required type="number" inputmode="${step===1?'numeric':'decimal'}" min="${min}" max="${max}" step="${step}" data-world="${k}" value="${defaults[k]}"></label>`;
}).join('')}</div>`;
const table=rows=>`<dl class="ledger">${rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const facts=[
 ['Imóveis e terrenos','Em 2022, a APSA administrava 4.072 unidades imobiliárias na Itália. Administração e propriedade são conceitos diferentes.',4],
 ['Investimentos em terras','Os Church Commissioners da Inglaterra registraram £ 954,9 milhões em terras rurais e estratégicas em 2025, dentro de uma carteira imobiliária direta de £ 1.685,4 milhões.',5],
 ['Pinturas','Em 2014, o Zurbaran Trust registrou 12 pinturas de Zurbarán e uma de Arthur Pond pelo custo de £ 9.021.131. Esse registro histórico de uma entidade cultural não informa o valor de venda atual de um acervo eclesiástico.',6],
 ['Edifícios e casas pastorais','A conferência metodista da Carolina do Norte registrou US$ 1.425.449.078,74 no conjunto de terrenos, edificações, equipamentos e residências pastorais em 2025. A moradia já integra esse montante.',7],
 ['Remuneração pastoral','A Igreja da Inglaterra indicou £ 34.950 anuais como referência nacional para titulares em tempo integral a partir de abril de 2026. Equivale a £ 2.912,50 por mês. A remuneração efetiva varia.',9],
 ['Casa funcional ou auxílio','O sínodo luterano de Dakota do Sul prevê moradia ou auxílio. Para calcular benefícios, a Portico atribui 30% da base à casa cedida com utilidades. O percentual tem finalidade previdenciária e não mede o preço da casa.',10],
 ['Instituição financeira do Vaticano','Em 2025, o Instituto para as Obras de Religião (IOR) informou € 815,3 milhões em patrimônio líquido. Os € 5,9 bilhões em recursos de clientes pertencem a terceiros. Não entram na soma patrimonial.',11],
 ['Representação no governo','No Reino Unido, até 26 bispos e arcebispos da Igreja da Inglaterra podem ocupar assentos na Câmara dos Lordes. A representação formal não estabelece controle sobre votações.',12],
 ['Organizações internacionais','A Santa Sé participa da ONU como Estado observador não membro. Esse status descreve a forma de participação e não permite medir influência sobre decisões.',13],
 ['Investigação · Mato Grosso, 16/07/2026','Na Operação Fariseus, a Polícia Civil informou que investigava uma família suspeita de usar um projeto religioso para apoiar uma facção e dissimular valores. O comunicado relata suspeitas. Não foi verificada condenação neste levantamento.',14],
 ['Acordo administrativo · EUA, 2023','Em caso de divulgação de investimentos, a SEC impôs multas de US$ 4 milhões à Ensign Peak e US$ 1 milhão à Igreja de Jesus Cristo dos Santos dos Últimos Dias. Houve acordo sem admissão ou negação dos fatos materiais. Trata-se de medida administrativa.',15],
 ['Condenação individual · Seattle, 2012','Um pastor foi condenado a 40 meses de prisão por fraude eletrônica e lavagem de dinheiro em esquema de investimentos. A decisão diz respeito ao indivíduo. Ela não estabelece vínculo com uma máfia.',16],
 ['Igreja como vítima · Alabama, 2026','Segundo a Justiça dos EUA, um ex-pastor recebeu pena de 60 meses após se declarar culpado de fraude eletrônica e declaração fiscal falsa. Mais de US$ 400 mil foram desviados da igreja local.',17]
];
function evidence(from,to){return facts.slice(from,to).map(([h,p,i])=>`<article><h3>${h}</h3><p>${p}</p>${link(i)}</article>`).join('')}
const names=['Sem EUA e Canadá','Mediana das seis médias','Todas as regiões'];

function referenceCard(){
 return `<section class="card"><h2>Uma igreja e seu contexto regional</h2>
 <p>Compare um registro contábil com as dificuldades da população da região. A população inclui todas as crenças. Os períodos e limites territoriais variam. Esta comparação não mede omissão, atendimento real ou responsabilidade pela pobreza.</p>
 <label>Entidade e território<select id="wentity">${localReports.map(([n],i)=>`<option value="${i}">${n}</option>`).join('')}</select></label>
 <div id="went-data"></div>
 <div class="wfields"><label>Parcela livre hipotética (%)<input id="went-percent" type="number" required inputmode="decimal" value="1" min="0" max="100" step="0.01"></label>
 <label><span id="went-label">Custo por refeição (R$)</span><input id="went-meal" type="number" required inputmode="decimal" value="12" min="0.01" max="10000" step="0.01"></label></div>
 <div id="went-res" aria-live="polite"></div><p>Uma refeição por pessoa por 365 dias. Para receitas, a parcela seria anual. Para bens, o recurso seria utilizado uma única vez. Cenário separado da projeção mundial acima.</p></section>`;
}
function refreshLocal(){
 const i=Number($('#wentity').value),[,region,human,,desc,base,coin,a,b,note]=localReports[i];
 const cost=$('#went-meal'),pct=$('#went-percent');
 const amount=n=>coin+' '+(Number(n)/100).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
 $('#went-label').textContent='Custo por refeição ('+coin+')';
 $('#went-data').innerHTML=table([[desc,amount(base)],[region,human]])+`<p>${note}</p>${link(a)} · ${link(b)}`;
 if(!cost.validity.valid||!pct.validity.valid){$('#went-res').textContent='Revise o custo por refeição e a porcentagem.';return}
 const result=compareLocal(i,Math.round(pct.valueAsNumber*100),Math.round(cost.valueAsNumber*100));
 $('#went-res').innerHTML=`<div class="whigh">${amount(result.fund)} em 12 meses<strong>${fmt(result.people)} pessoas por dia</strong>Equivalente a ${result.pct>0&&result.pct<.001?'menos de 0,001':fmt(result.pct)}% da população de referência. Indicadores de pobreza e de insegurança alimentar têm definições diferentes.</div>`;
}


function setupWorld(){
 $('#mundo').innerHTML=`
 <section class="card wtop"><h2>Panorama cristão mundial</h2>
 <div class="wkpis"><div><strong>53 mil</strong>denominações e ritos</div><div><strong>4,7 milhões</strong>de congregações</div><div><strong>US$ 1,081 trilhão</strong>em doações anuais a causas cristãs</div></div>
 <p>Estimativas de 2026. As contribuições equivalem a cerca de <b>US$ 90,08 bilhões por mês</b>. Incluem causas além dos dízimos. A parcela livre para novos projetos é desconhecida.</p>${link(0)}
 <details><summary>Quantas igrejas e quantos nomes diferentes?</summary><p>Uma mesma organização pode contar em vários países. Uma congregação é uma comunidade local, que pode compartilhar um templo. Nenhum dos números indica quantos nomes únicos existem ou quantos prédios pertencem às igrejas.</p>
 <p>O diretório do Conselho Mundial de Igrejas reúne estas tradições e grupos, que podem se sobrepor. A lista ajuda a pesquisar denominações e não esgota o cristianismo.</p><ul>${families.map(f=>`<li>${f}</li>`).join('')}</ul>${link(1)} · ${link(2)}</details></section>
 <section class="card"><h2>Quanto os bens poderiam valer?</h2><p><b>Exercício hipotético em dólares.</b> O levantamento não encontrou um inventário consolidado de todas as igrejas. Teste o efeito de aplicar diferentes médias de uma única denominação às comunidades participantes.</p>
 <div class="wscales">${samples.map((s,i)=>`<button data-average="${s}">${names[i]}<strong>${dollar(s)} por unidade</strong><span></span></button>`).join('')}</div>
 <details><summary>Conferir a base e o peso de EUA e Canadá</summary>
 <p>Em 2021, a Igreja do Nazareno informou valores de propriedades locais que somam 6.003.509.966, com dívidas de 475.174.034, ou 7,91%. Dividimos por 30.610 igrejas, organizadas ou não. Tratamos a unidade monetária da tabela como US$ para a simulação. A página não explicita a moeda. Não atualizamos preços nem aplicamos câmbio.</p>
 <div class="wscroll"><table><thead><tr><th>Região da igreja</th><th>Igrejas</th><th>Propriedades</th><th>Média</th></tr></thead><tbody>${regions.map(([r,n,v])=>`<tr><th>${r}</th><td>${fmt(n)}</td><td>${fmt(v)}</td><td>${fmt(Math.round(v/n))}</td></tr>`).join('')}</tbody></table></div>
 <p>EUA e Canadá respondem por 91,7% do valor. As médias com e sem esses países são ponderadas pelo número de igrejas. A mediana dá peso igual a cada região. São testes de sensibilidade, sem representatividade mundial ou intervalo de confiança.</p>${link(3)}</details>
 </section>
 <div class="reports"><section class="card group"><div class="lined"><h2>Hipóteses ajustáveis</h2><button id="wreset">Restaurar</button></div>
 <p>100% inclui todas as congregações estimadas, de todas as tradições. Reduza a cobertura para testar um grupo menor.</p>${inputs('coverage average')}
 <details><summary>Prédios, terrenos, equipamentos e arte</summary><p>O restante vai para edificações. A divisão é ilustrativa. Inclua dinheiro e investimentos em outros ativos somente se estiverem fora da média e livres para uso. Zero indica exclusão do cálculo.</p>${inputs('land gear art other')}</details>
 <details open><summary>Venda e reconstrução</summary><p>Venda apenas bens disponíveis. A reposição considera um espaço por congregação vendida. Em Templos, calcule a necessidade local por público e horários.</p>${inputs('sell loss debt replace temple years')}</details>
 <details open><summary>Doações e alimentação</summary><p>A cobertura escolhida também multiplica as doações mundiais, supondo contribuição uniforme. Use só a parte que poderia ser redirecionada após os compromissos existentes.</p>${inputs('donations food meal servings')}</details>
 <details><summary>Salários e moradia de líderes</summary><p>Exemplo livre de custos anuais. Não há média global validada. Estes custos são mostrados à parte e não geram economia automática.</p>${inputs('staff salary housing')}</details>
 </section><section class="card group summary" id="wresult" aria-live="polite"></section></div>
 <section class="card"><h2>Fome por região e alcance diário</h2>
 <p>Em 2025, a FAO estimou que de 608 a 696 milhões de pessoas enfrentaram fome. Selecione o destino da ajuda e a parcela da verba. As barras mostram a população estimada com fome em cada recorte.</p>
 <div class="reports"><div class="wregions">${hunger.map(([r,v])=>`<div><div class="lined">${r}<b>${v} milhões</b></div><div class="track"><span style="width:${100*v/645}%"></span></div></div>`).join('')}${link(8)}</div>
 <div><label>Destino da ajuda<select id="wregion">${hunger.map(([r],i)=>`<option value="${i}">${r}</option>`).join('')}</select></label>${inputs('destination')}<div id="wimpact" aria-live="polite"></div></div></div>
 <p>Os recortes da FAO e da Igreja do Nazareno usam fronteiras e anos diferentes. Não somamos o mundo às regiões. Os dados não identificam a religião das pessoas, a assistência recebida ou responsabilidade pela fome. Outras regiões permanecem sem estimativa neste painel.</p></section>
 ${referenceCard()}
 <section class="card wevidence"><h2>Transparência e prestação de contas</h2><p>Leia os documentos de cada entidade. Valores de anos e moedas diferentes ficam separados. Veja também os <a href="#balancos">balanços brasileiros</a>.</p>
 <details><summary>Propriedades, terrenos, arte e moradia</summary>${evidence(0,4)}</details>
 <details><summary>Salários, instituições financeiras e vínculos públicos</summary>${evidence(4,9)}</details>
 <details><summary>Desvios, lavagem de dinheiro e decisões oficiais</summary><p>A World Christian Database estima em <b>US$ 70 bilhões</b> os desvios por responsáveis por recursos cristãos em 2026 (linha 57). É uma estimativa de pesquisa. Não mede lavagem de dinheiro, condenações ou valores disponíveis para redistribuição.</p>${link(0)}
 ${evidence(9)}<p>Os registros têm escopos distintos. Nenhum deles permite afirmar que uma denominação inteira lava dinheiro de terceiros ou atende a máfias. A ausência de um caso aqui também não certifica regularidade. Reconsulte os órgãos responsáveis para verificar atualizações.</p></details></section>`;
 const root=$('#mundo');
 root.oninput=()=>{refreshLocal();refresh()};
 $('#wentity').onchange=()=>{$('#went-meal').value=$('#wentity').value==='2'?'3.91':'12';refreshLocal()};
 refreshLocal();
 $('#wregion').onchange=refresh;
 $('#wreset').onclick=()=>{root.querySelectorAll('input').forEach(el=>el.value=el.defaultValue);$('#wregion').value='0';$('#wentity').value='0';refreshLocal();refresh()};
 root.querySelectorAll('[data-average]').forEach(b=>b.onclick=()=>{root.querySelector('[data-world=average]').value=b.dataset.average;refresh()});
 refresh();
}


function refresh(){
 const params={},root=$('#mundo'),out=$('#wresult'),dest=$('#wimpact');
 const error=msg=>{out.innerHTML=`<h2>Revise o cenário</h2><p>${msg}</p>`;dest.textContent='Confira as hipóteses acima.';root.dataset.valid='false'};
 for(const el of root.querySelectorAll('input')){
   const key=el.dataset.world;
   if(!el.validity.valid)return error(`${labels[key][0]} deve estar entre ${el.min} e ${el.max} com passo de ${el.step}.`);
   params[key]=el.valueAsNumber;
 }
 const p=params,r=globalPlan(p);
 if(!r.valid)return error('A soma das parcelas de terreno, equipamento e arte excede 100%.');
 root.dataset.valid='true';
 root.querySelectorAll('[data-average]').forEach(b=>{
   b.setAttribute('aria-pressed',Number(b.dataset.average)===p.average);
   b.querySelector('span').textContent=dollar(Number(b.dataset.average)*r.count)+' em bens de referência';
 });
 out.innerHTML=`<h2>Projeção para ${fmt(r.count)} comunidades</h2>
 <div class="whigh">Total bruto hipotético<strong>${dollar(r.gross)}</strong>Sem avaliação independente das propriedades</div>
 ${table([...['Edificações','Terrenos','Equipamentos','Arte e objetos'].map((k,i)=>[k,dollar(r.inventory[i])]),['Outros ativos',dollar(r.extra)]])}
 <h3>Venda e transição</h3>${table([['Valor colocado à venda',dollar(r.portion)],['Desconto e custos',dollar(r.portion-r.selling)],['Dívidas',dollar(r.debts)],['Reposição de '+fmt(r.rebuildCount)+' templos',dollar(r.rebuild)],[r.balance<0?'Falta financiar':'Saldo único',dollar(Math.abs(r.balance))]])}
 ${r.balance<0?'<p class="walert">O saldo é negativo. A projeção usa só as doações e depende de cobrir o déficit separadamente.</p>':''}
 <h3>Recursos para as campanhas</h3>${table([['Saldo repartido por ano',dollar(r.fund)],['Doações redirecionadas por ano',dollar(r.giving)],['Total anual por '+p.years+' ano(s)',dollar(r.annual)],['Média por mês',dollar(Math.round(r.annual/12))],['Alimentação por ano',dollar(r.food)],['Refeições por ano',fmt(r.meals)]])}
 <div class="whigh">Pessoas por dia durante 365 dias<strong>${fmt(r.reach)}</strong>${fmt(p.servings)} refeição(ões) ao dia por pessoa</div>
 <h3>Custos anuais simulados à parte</h3>${table([['Líderes remunerados',fmt(r.leaders)],['Salários',dollar(r.pay)],['Moradia',dollar(r.homes)],['Total anual de salários e moradia',dollar(r.pay+r.homes)]])}
 <p>Os custos de liderança são uma despesa anual. O patrimônio é um saldo em uma data. Somá-los distorceria a comparação.</p>`;
 const [name,millions]=hunger[Number($('#wregion').value)];
 const percent=Number(r.local)/millions/10000;
 dest.innerHTML=`<div class="whigh">${name} · cenário hipotético<strong>${fmt(r.local)} pessoas/dia</strong>Equivalente a ${percent>0&&percent<.01?'menos de 0,01':fmt(percent)}% da população estimada com fome.</div><p>${percent>100?'A capacidade teórica supera a população de referência. ':''}A comparação mede escala. Financiar refeições não garante eliminar a fome.</p>`;
}
function worldData(){
 const result=[['Atlas Solidário','Mundo'],['Simulação em dólares. A média de uma denominação não representa o patrimônio mundial.'],['Cenário','Valor']];
 $('#mundo').querySelectorAll('[data-world]').forEach(el=>result.push([labels[el.dataset.world][0],el.value.replace('.',',')]));
 result.push(['Destino',$('#wregion').selectedOptions[0].textContent],['População com fome em 2025','Milhões'],...hunger,[],['Resultados hipotéticos']);
 $('#wresult').querySelectorAll('h2,h3,dl div,.whigh,.walert').forEach(el=>result.push(el.querySelector('dt')?[el.firstElementChild.textContent,el.lastElementChild.textContent]:[el.innerText]));
 return [...result,[$('#wimpact').innerText],['Cenário regional separado',$('#wentity').selectedOptions[0].textContent],[$('#went-data').innerText],['Parcela livre (%)',$('#went-percent').value],[$('#went-label').textContent,$('#went-meal').value],[$('#went-res').innerText],[],['Fontes'],...Object.entries(references)];
}

export const worldMethod='<article><h3>Projeção mundial</h3><p>Multiplicamos as comunidades incluídas pela média escolhida. Aplicamos custos e dívidas ao valor vendido e subtraímos o custo da reposição. Dividimos o saldo positivo pelo prazo, sem rendimentos ou inflação, e somamos a fração anual das doações. O orçamento para alimentação é dividido pelo preço da refeição, por 365 dias e pelas porções diárias.</p><p>Arredondamos valores para dólares inteiros e desprezamos frações de refeições e pessoas. A lista de fontes mundiais aparece junto de cada dado e no CSV.</p></article>';
export {setupWorld,worldData};

