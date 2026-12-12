// World Christian Database, tabela anual 2026, linhas 34, 35 e 56.
// Igreja do Nazareno, Annual Church Statistical Report, 2021, pp. 3–5.
// Os dados locais são uma referência para extrapolação, não uma amostra mundial representativa.
export const references={
 'World Christian Database · tabela 2026':'https://www.worldchristiandatabase.org/static/downloads/Status-of-Global-Christianity-2026.2b54be19fc0c.pdf',
 'Gordon-Conwell · definição de denominação':'https://www.gordonconwell.edu/center-for-global-christianity/research/facts-global-christianity/',
 'Conselho Mundial de Igrejas · famílias':'https://www.oikoumene.org/church-families',
 'Igreja do Nazareno · relatório de 2021':'https://static1.squarespace.com/static/57f80092b3db2b529d354654/t/61f560103e602618e2746aa6/1643470866119/Final_2021_Annual_Church_Statistical_Report_with_note%2B%25281%2529.pdf#page=4',
 'Santa Sé · APSA 2022':'https://www.vaticannews.va/content/dam/vaticannews/cem/documenti/APSA-Sintesi-Bilancio-2022.pdf#page=12',
 'Church Commissioners for England · 2025':'https://www.churchofengland.org/sites/default/files/2026-10/Church-Commissioners-for-England-Annual-Report-2025.pdf#page=41',
 'Zurbaran Trust · nota 8 de 2014':'https://find-and-update.company-information.service.gov.uk/company/07846779/filing-history/MzExMzg0MTYwOWFkaXF6a2N4/document#page=16',
 'Metodistas da Carolina do Norte · 2025':'https://nccumc.org/wp-content/uploads/2026/06/ncc-ac26-workbook-updated-6-15-26.pdf#page=98'
};
export const regions=[
 ['África',4962+3637,48905195],['Ásia e Pacífico',1603+497,59988099],
 ['Eurásia',6934+1199,100489519],['Mesoamérica',3341+362,163133640],
 ['América do Sul',2451+350,123626688],['EUA e Canadá',4512+762,5507366825]
];
const average=list=>list.reduce((s,r)=>s+r[2],0)/list.reduce((s,r)=>s+r[1],0);
const sorted=regions.map(r=>r[2]/r[1]).sort((a,b)=>a-b);
export const samples=[average(regions.slice(0,5)),(sorted[2]+sorted[3])/2,average(regions)].map(Math.round);
export const defaults={coverage:100,average:samples[2],land:25,art:1,gear:5,other:0,sell:100,loss:15,debt:8,replace:60,temple:100000,years:20,donations:1,food:50,meal:2,servings:1};
export const totals={communities:4700000,denominations:53000,giving:1081000000000};
export function globalPlan(p) {
 if(!Number.isInteger(p.years)||p.years<1||!(p.meal>=.01)||!Number.isInteger(p.servings)||p.servings<1)throw new RangeError('Custo, prazo e refeições devem ser positivos.');
 const count=Math.round(totals.communities*p.coverage/100);
 const value=count*p.average;
 const extra=count*p.other;
 const gross=value+extra;
 const sum=p.land+p.art+p.gear;
 const valid=sum<=100;
 const shares=[100-sum,p.land,p.gear,p.art];
 const inventory=shares.map(s=>valid?Math.round(value*s/100):0);
 if(valid)inventory[inventory.indexOf(Math.max(...inventory))]+=value-inventory.reduce((s,v)=>s+v,0);
 const portion=Math.round(gross*p.sell/100);
 const selling=Math.round(portion*(1-p.loss/100));
 const debts=Math.round(portion*p.debt/100);
 const rebuildCount=Math.round(count*p.sell/100*p.replace/100);
 const rebuild=rebuildCount*p.temple;
 const balance=selling-debts-rebuild;
 const fund=Math.floor(Math.max(0,balance)/p.years);
 const giving=Math.floor(totals.giving*p.coverage*p.donations/10000);
 const annual=fund+giving;
 const food=Math.floor(annual*p.food/100);
 const meals=BigInt(food)*100n/BigInt(Math.round(p.meal*100));
 const reach=meals/(365n*BigInt(p.servings));
 const leaders=Math.round(count*p.staff/100),pay=leaders*p.salary,homes=leaders*p.housing;
 const local=BigInt(Math.floor(food*p.destination/100))*100n/(BigInt(Math.round(p.meal*100))*365n*BigInt(p.servings));
 return {count,valid,sum,value,extra,gross,inventory,portion,selling,debts,rebuildCount,rebuild,balance,fund,giving,annual,food,meals,reach,leaders,pay,homes,local};
}

Object.assign(references,{
 'FAO · fome por região em 2025':'https://www.fao.org/sustainable-development-goals-data-portal/data/indicators/2.1.1-prevalence-of-undernourishment/en',
 'Igreja da Inglaterra · subsídios de 2026':'https://www.churchofengland.org/sites/default/files/2026-10/GS-2466-Covenant-for-Clergy-Care-and-Wellbeing-updated-for-November.pdf#page=5',
 'Sínodo de Dakota do Sul · diretrizes 2026':'https://sdsynod.org/wp-content/uploads/2025/09/adopted-2026-compensation-and-guidelines-for-rostered-leaders.pdf#page=7',
 'IOR · relatório de 2025':'https://www.ior.va/en/contents/press-2026/annual-report-2025/',
 'Parlamento britânico · Lords Spiritual':'https://researchbriefings.files.parliament.uk/documents/LLN-2024-0048/LLN-2024-0048.pdf#page=2',
 'ONU · observadores':'https://research.un.org/en/unmembers/observers',
 'Polícia Civil de MT · Operação Fariseus': 'https://www.pm.mt.gov.br/web/pjc/w/pol%C3%ADcia-civil-mira-grupo-suspeito-de-usar-projeto-religioso-para-favorecer-integrantes-de-fac%C3%A7%C3%A3o-criminosa',
 'SEC · decisão de 2023':'https://www.sec.gov/files/litigation/admin/2023/34-96951.pdf',
 'Justiça dos EUA · Seattle':'https://www.justice.gov/archive/usao/waw/press/2012/April/morris.html',
 'Justiça dos EUA · Alabama':'https://www.justice.gov/usao-ndal/pr/former-pastor-sentenced-embezzling-local-church'
});
export const hunger=[['Mundo',645],['África',309],['Ásia',292],['América Latina e Caribe',32]];
Object.assign(defaults,{staff:50,salary:12000,housing:3000,destination:100});


Object.assign(references,{
 'Seade · pobreza em São Paulo, 2023':'https://spsocial.seade.gov.br/wp-content/uploads/2025/02/SP-Social-pobreza-duminui-estado-sao-paulo.pdf#page=1',
 'Planejamento · pobreza no Brasil, 2024':'https://www.gov.br/planejamento/pt-br/assuntos/orcamento/agendas-transversais-e-multisetoriais/arquivos/2026/agenda_transversal_meio_ambiente_2026_04_30.pdf#page=77',
 'Feeding America · Carolina do Norte, 2022':'https://map.feedingamerica.org/county/2022/overall/north-carolina',
 'Mitra de São Paulo · 2024':'https://osaopaulo.org.br/wp-content/uploads/2025/11/JOSP-3575.pdf#page=5',
 'Igreja Presbiteriana do Brasil · 2025':'https://tesourariaipb.org.br/downloads/relatorio_quadrienal-22-25.pdf#page=80'
});
export const localReports=[
 ['Mitra de São Paulo · católica','Estado de São Paulo','7,8 milhões em pobreza em 2023',7800000,'Donativos e contribuições em 2024',17594100000n,'R$',21,18,'A arquidiocese abrange apenas parte do estado.'],
 ['Supremo Concílio · presbiteriana','Brasil','48,9 milhões em pobreza em 2024',48900000,'Dízimos recebidos pela Tesouraria em 2025',8304309898n,'R$',22,19,'São repasses à Tesouraria nacional. As congregações também mantêm orçamentos próprios.'],
 ['Conferência da Carolina do Norte · metodista','Carolina do Norte, EUA','1.493.870 pessoas em insegurança alimentar em 2022',1493870,'Terrenos, prédios, equipamentos e casas pastorais em 2025',142544907874n,'US$',7,20,'O território da conferência não cobre necessariamente todo o estado. Para os bens, simulamos uma parcela líquida única, já descontados custos e dívidas.']
];
export function compareLocal(i,rate,meal){
 const b=localReports[i],fund=b[5]*BigInt(rate)/10000n;
 const people=fund/(BigInt(meal)*365n);
 return {fund,people,pct:Number(people)*100/b[3]};
}

