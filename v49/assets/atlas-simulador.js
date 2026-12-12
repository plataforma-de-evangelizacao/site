import {compute, money} from './simulador/impacto.js';

const box=document.getElementById('simulador');
const el=id=>box.querySelector('#sim-'+id);
const fields=['count','works','equipment','upkeep','rate','price'];
const messages={
 en:['Simulator','FAITH AND CARE FOR OTHERS','How many meals could savings fund?','Hypothetical scenario in Brazilian reais. Adjust annual expenses per institution. These examples are independent of the territory selected on the map.','Institutions','Construction (R$)','Equipment (R$)','Maintenance (R$)','Savings (%)','Meal (R$)','Check the highlighted figures. Meal cost must be positive.','Annual savings','Meals per year','People per day','1 daily meal for 365 days','Open simulator (PT)','World churches and transparency (PT)','Public accounts (PT)','Explore sources, local costs, asset sales and campaigns. No money is transferred. Aid has no religious conditions.'],
 es:['Simulador','FE Y CUIDADO DEL PRÓJIMO','¿Cuántas comidas se podrían financiar con el ahorro?','Escenario hipotético en reales brasileños. Ajusta los gastos anuales por institución. Los ejemplos son independientes del territorio del mapa.','Instituciones','Construcción (R$)','Equipos (R$)','Mantenimiento (R$)','Ahorro (%)','Comida (R$)','Revisa los datos destacados. El costo por comida debe ser positivo.','Ahorro anual','Comidas al año','Personas por día','1 comida diaria durante 365 días','Abrir simulador (PT)','Iglesias del mundo y transparencia (PT)','Balances públicos (PT)','Consulta fuentes, costos locales, ventas y campañas. No se transfiere dinero. La ayuda no exige afiliación religiosa.']
};
const keys=['nav','call','title','intro',...fields,'error','saving','meals','people','portion','full','world','reports','note'];
const labels=[...document.querySelectorAll('[data-sim]')];
messages.pt=keys.map(k=>labels.find(n=>n.dataset.sim===k)?.textContent??'');
function update(){
 const valid=fields.every(k=>el(k).validity.valid);
 el('error').hidden=valid;
 el('result').hidden=!valid;
 el('full').href='assets/simulador/index.html';
 if(!valid)return;
 const values=Object.fromEntries(fields.map(k=>[k,Math.round(el(k).valueAsNumber*(['rate','price'].includes(k)?100:1))]));
 const result=compute({...values,servings:1});
 const lang=document.documentElement.lang;
 el('cash').textContent=lang==='pt-BR'?money(result.annual,true):'R$ '+(Number(result.annual)/100).toLocaleString(lang,{minimumFractionDigits:2});
 for(const key of ['meals','people'])el(key).textContent=result[key].toLocaleString(lang);
 el('full').href='assets/simulador/index.html?'+new URLSearchParams(values);
}
function translateSimulator(){
 const copy=messages[document.documentElement.lang.slice(0,2)]||messages.pt;
 labels.forEach(n=>n.textContent=copy[keys.indexOf(n.dataset.sim)]);
 update();
}
box.addEventListener('input',update);
new MutationObserver(translateSimulator).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
translateSimulator();

