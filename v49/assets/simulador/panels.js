import {icon} from './icons.js';
const $=q=>document.querySelector(q);
export const config={};
function field(key,title,unit='R$',min=0,max=1000000000){
  config[key]={title,unit,min,max};
  const id='x-'+key;
  return '<div class="lined"><label for="'+id+'">'+title+'</label><div class="inputbox">'+
   (unit==='R$'?'<span>R$</span>':'')+'<input id="'+id+'" data-field="'+key+'" type="text" inputmode="'+(unit==='R$'?'decimal':'numeric')+'" autocomplete="off" placeholder="'+(key==='current'?'Não informado':'A avaliar')+'" aria-describedby="'+id+'-msg">'+
   (unit && unit!=='R$'?'<span>'+unit+'</span>':'')+'</div><small class="error" id="'+id+'-msg" hidden></small></div>';
}
const num=(key,title,min=0,max=10000)=>field(key,title,'',min,max);
const percent=(key,title,min=0)=>field(key,title,'%',min,100);
const reset=id=>'<button class="reset plain" id="'+id+'">'+icon('reset')+'Redefinir</button>';
export function panels(){
  $('#templos').innerHTML=`<button class="mobile-plan" id="t-live"><span></span>Ver resumo ${icon("chevron")}</button>
    <div class="work-grid">
      <div class="stack">
        <section class="card group">
          <div class="heading"><h2>${icon('church')}Demanda da região</h2>${reset('reset-t')}</div>
          <p>Simule uma região por vez. Conte o público que precisa de um lugar na semana mais movimentada.</p>
          ${num('audience','Participantes por semana',0,10000000)}
          ${num('seats','Lugares por templo',1,5000)}
          ${num('sessions','Celebrações semanais por templo',1,100)}
          ${percent('occupancy','Ocupação planejada',1)}
          ${num('zones','Mínimo de locais para garantir acesso')}
          <p class="note">Se três comunidades não conseguem compartilhar o mesmo local, por exemplo, use pelo menos 3. Para horários concorridos ou distâncias grandes, simule cada comunidade à parte.</p>
          ${num('existing','Templos existentes')}
          ${num('reuse','Quantos serão mantidos')}
          <div class="shortcuts"><button data-strategy="keep">Aproveitar os existentes</button><button data-strategy="build">Substituir todos</button></div>
        </section>
        <section class="card group">
          <h2>${icon('building')}Custo de um templo simples</h2>
          <p>Salão flexível com bancos ou cadeiras, espaço de celebração, púlpito ou ambão e mesa ou altar conforme a tradição. Preveja boa acústica, ventilação, sanitários, acessibilidade e saídas seguras.</p>
          ${field('area','Área por templo','m²',1,50000)}
          ${field('sqm','Construção por m²','R$',0,100000)}
          <div class="shortcuts"><button data-sqm="200557">SINAPI Brasil</button><button data-sqm="214155">SINAPI MT</button></div>
          <p class="note">Referências de outubro de 2026 com desoneração. São médias de construção. Valide o projeto e a lotação com profissionais locais.</p>
          ${field('site','Terreno e preparo do local')}
          ${field('chair','Banco ou cadeira por lugar','R$',0,100000)}
          ${field('lectern','Púlpito, mesa e mobiliário')}
          ${field('sound','Microfones, caixas, cabos e mesa de som')}
          ${field('extras','Projetos, licenças e imprevistos')}
          ${field('retrofit','Adaptação por templo mantido')}
          <p class="note">O exemplo supõe terreno disponível. Equipamentos, áreas e demais preços são hipóteses. O custo de adaptação substitui o de construção nos templos mantidos.</p>
        </section>
        <section class="card group">
          <h2>${icon('coins')}Venda de bens</h2>
          <p>Preencha o valor de mercado estimado dos bens que poderiam ser vendidos. Não inclua os locais mantidos ou bens com restrições. Use zero para categorias sem bens disponíveis.</p>
          ${field('properties','Imóveis e terrenos')}
          ${field('art','Pinturas e outras obras de arte')}
          ${field('goods','Equipamentos e outros bens')}
          ${percent('sell','Parcela dos bens a vender')}
          ${percent('discount','Desconto sobre a avaliação')}
          ${percent('fees','Custos e tributos sobre a venda')}
          ${field('debts','Dívidas a quitar e custo de mudança')}
          <p class="note">Use avaliações independentes e confirme as autorizações da comunidade e dos responsáveis. Confira a proteção de <a href="https://www.gov.br/iphan/pt-br/patrimonio-cultural/patrimonio-material/bens-tombados" target="_blank" rel="noopener noreferrer">bens culturais no Iphan</a>.</p>
        </section>
        <section class="card group">
          <h2>${icon('wrench')}Custo anual de funcionamento</h2>
          <p>Inclua manutenção, energia, água, seguros e outros custos recorrentes dos espaços.</p>
          ${field('before','Gasto atual de toda a região')}
          ${field('operating','Novo gasto por templo ao ano')}
          ${field('lost','Aluguéis perdidos e outros custos anuais da região')}
          <p class="note">Inclua em outros custos a conservação dos imóveis mantidos fora de uso e eventuais despesas adicionais de transporte.</p>
        </section>
      </div>
      <aside class="stack summary" id="temple-summary"></aside>
    </div>`;
  $('#campanhas').innerHTML=`<button class="mobile-plan" id="d-live"><span></span>Ver resumo ${icon("chevron")}</button>
    <div class="work-grid">
      <div class="stack">
        <section class="card group">
          <div class="heading"><h2>${icon('coins')}Recursos disponíveis</h2>${reset('reset-d')}</div>
          <label class="select-label" for="source">Origem dos recursos</label>
          <div class="select"><select id="source">
            <option value="donations">Dízimos e doações</option>
            <option value="region">Dízimos e plano de templos</option>
            <option value="quick">Economia da aba Refeições</option>
          </select>${icon('chevron')}</div>
          <p id="funding-note"></p>
          <div id="d-inputs">
            ${field('tithes','Dízimos por mês')}
            ${field('gifts','Ofertas e doações por mês')}
            ${field('restricted','Receita mensal com destino obrigatório')}
            ${field('commitments','Demais despesas e reservas por mês')}
            ${percent('share','Parcela da receita livre para campanhas')}
            <p class="note">O repasse proposto respeita o saldo após as despesas. Exclua das receitas livres todo recurso com outra finalidade.</p>
            ${field('fund','Fundo livre já acumulado')}
            <div id="use-sale"><label class="check"><input type="checkbox" id="proceeds">Usar o saldo positivo da venda após as obras</label><p class="note" id="fund-tip"></p></div>
            <label class="select-label" for="distribution">Como usar o fundo</label>
            <div class="select"><select id="distribution"><option value="draw">Distribuir o saldo em parcelas</option><option value="preserve">Usar só o rendimento estimado</option></select>${icon('chevron')}</div>
            <div id="term">${num('months','Meses para distribuir o fundo',1,600)}</div>
            <div id="return">${field('yieldRate','Rendimento líquido anual hipotético','%',0,100)}<p class="note">A simulação divide a taxa anual por 12 e preserva o valor nominal do fundo. Começa em 0%. Não há garantia de rendimento nem de preservação do poder de compra.</p></div>
          </div>
        </section>
        <section class="card group">
          <h2>${icon('heart')}Divisão entre campanhas</h2>
          <p>Escolha os percentuais da verba mensal. O que sobrar fica em reserva.</p>
          <div class="shortcuts"><button data-split="balanced">Divisão inicial</button><button data-split="food">Só alimentação</button><button data-split="shelter">Priorizar abrigo</button></div>
          <div id="donut-split"></div>
          ${percent('food','Alimentação')}
          ${percent('housing','Acolhimento')}
          ${percent('clothes','Vestuário')}
          ${percent('health','Medicamentos')}
          ${percent('mission','Obra missionária')}
          <p id="sum"  role="status"></p>
        </section>
        <section class="card group">
          <h2>${icon('sliders')}Custo por atendimento</h2>
          <p>Todos os custos são ajustáveis. O preço da refeição e a quantidade por pessoa são os mesmos da aba Refeições.</p>
          ${field('sharedPrice','Refeição','R$',.01,1000)}
          ${field('night','Diária de abrigo por pessoa','R$',.01,100000)}
          ${field('kit','Kit de roupas','R$',.01,100000)}
          ${field('medicine','Auxílio para medicamentos','R$',.01,100000)}
          ${field('visit','Visita de uma equipe missionária','R$',.01,100000)}
        </section>
        <section class="card group">
          <h2>Comparar com a prática atual</h2>
          <p>Se tiver o registro da mesma comunidade, informe a média mensal que já vai para as quatro ações sociais, sem missões. Esta linha serve só para comparar. Não some o valor às despesas se ele for substituído pelo novo plano.</p>
          ${field('current','Repasse social atual por mês')}
        </section>
      </div>
      <aside class="stack summary" id="campaign-summary"></aside>
    </div>
    <section class="card group ideas"><h2>Campanhas para a comunidade</h2>
      <div><article><h3>Refeição diária</h3><p>Combine um custo por prato com cozinhas locais. Acompanhe refeições entregues, perdas e custo final.</p></article>
      <article><h3>Noite de acolhimento</h3><p>Reserve vagas com entidades de acolhimento e articule o encaminhamento para moradia. Registre diárias usadas.</p></article>
      <article><h3>Roupa adequada</h3><p>Levante tamanhos e necessidades por estação em parceria com abrigos. Monte e registre kits completos entregues.</p></article>
      <article><h3>Acesso a medicamentos</h3><p>Financie auxílios em farmácias parceiras com orientação profissional. Preste contas sem divulgar dados de saúde.</p></article>
      <article><h3>Missões na comunidade</h3><p>Organize visitas voluntárias e registre o custo de deslocamento por equipe. Mantenha a ajuda aberta a todos, sem exigir participação religiosa.</p></article></div>
      <h3>Como organizar o repasse mensal</h3>
      <p>Defina a política em assembleia, separe doações vinculadas, confira as entradas e aprove os percentuais. Após a conciliação, gere uma proposta mensal com dupla conferência. Publique um resumo agregado dos gastos e das entregas. Este simulador só calcula propostas e não movimenta dinheiro.</p>
    </section>`;
  $('#balancos').innerHTML=`
    <div class="reports">
      <section class="card group"><h2>Mitra Arquidiocesana de São Paulo</h2><p class="subtitle">Igreja Católica · exercício de 2024</p>
        <div class="highlight">Donativos e contribuições no ano<strong>R$ 175.941.000</strong>Média de R$ 14.661.750 por mês</div>
        <p>A rubrica reúne dízimos, coletas e donativos. A receita operacional líquida, que inclui outras atividades, foi de R$ 312.221.000 no ano.</p>
        <dl class="ledger">
          <div><dt>Patrimônio líquido</dt><dd>R$ 358.365.000</dd></div>
          <div><dt>Imobilizado líquido</dt><dd>R$ 147.396.000</dd></div>
          <div><dt>Prédios e edificações</dt><dd>R$ 69.109.000</dd></div>
          <div><dt>Construção e reformas (serviços)</dt><dd>R$ 10.256.000</dd></div><div><dt>Manutenção de imóveis no ano</dt><dd>R$ 13.543.000</dd></div>
        </dl>
        <p>A nota 24 registra R$ 18.888.000 em donativos e contribuições como despesa pastoral. A parcela exclusiva para combate à fome não foi identificada. Não é possível atribuir o total a essa finalidade.</p>
        <p class="note">Saldo em 31/12/2024. Valores publicados em milhares de reais, convertidos para reais. Os prédios compõem o imobilizado.</p>
        <a href="https://osaopaulo.org.br/wp-content/uploads/2025/11/JOSP-3575.pdf#page=5" target="_blank" rel="noopener noreferrer">Demonstrações financeiras da Mitra (PDF)</a>
      </section>
      <section class="card group"><h2>Igreja Presbiteriana do Brasil</h2><p class="subtitle">Evangélica · Tesouraria do Supremo Concílio · 2025</p>
        <div class="highlight">Dízimos recebidos das igrejas no ano<strong>R$ 83.043.098,98</strong>Média de R$ 6.920.258,25 por mês</div>
        <p>O valor cobre repasses das igrejas à Tesouraria. Com as demais receitas da nota 25.1, como aluguéis e contribuições, a soma chega a R$ 84.224.075,04.</p>
        <dl class="ledger">
          <div><dt>Patrimônio líquido</dt><dd>R$ 174.285.210,90</dd></div>
          <div><dt>Imobilizado líquido</dt><dd>R$ 63.707.271,38</dd></div>
          <div><dt>Imóveis registrados</dt><dd>R$ 15.620.932,91</dd></div>
        </dl>
        <p>A nota 27 informa R$ 48.903.077,77 em atividades de missão e R$ 1.620.666,28 em assistência social, incluindo administração e outros programas. A parcela assistencial do Conselho de Ação Social foi de R$ 833.707,28. A verba exclusiva para fome não foi identificada.</p>
        <p class="note">Saldo em 31/12/2025. A entidade informa que o levantamento de imóveis ainda estava em andamento. As remessas não representam tudo que as congregações arrecadaram dos fiéis.</p>
        <a href="https://tesourariaipb.org.br/downloads/relatorio_quadrienal-22-25.pdf#page=80" target="_blank" rel="noopener noreferrer">Relatório da Tesouraria (PDF, notas 18, 24 e 25)</a>
      </section>
    </div>
    <div class="reports deep">
      <section class="card group">
        <h2>E se uma parte virasse refeições?</h2>
        <p>Na Mitra de São Paulo, as notas 22 e 28 registram R$ 10.256.000 com serviços de construção e reformas, R$ 13.543.000 com manutenção de imóveis e R$ 6.109.000 com manutenção de máquinas e equipamentos em 2024.</p>
        <div class="field"><div class="lined"><h3>Despesas registradas</h3><b>R$ 29.908.000</b></div></div>
        <div class="field"><div class="lined"><label for="whatif">Redução hipotética</label><b id="s-rate">5%</b></div>
          <input type="range" id="whatif" min="0" max="100" value="5" step="1"></div>
        <div id="report-result"></div>
        <p class="note">O custo unitário e a quantidade por pessoa vêm da aba Refeições. Esta hipótese não indica desperdício, viabilidade de corte ou dinheiro livre. Preserve serviços essenciais.</p>
      </section>
      <section class="card group">
        <h2>Para onde foram os recursos?</h2>
        <p>A Tesouraria do Supremo Concílio da IPB classificou <b>R$ 82.700.991,36</b> em quatro programas em 2025. Calculamos as parcelas sobre esse total da nota 27.</p>
        <div id="programs"></div>
        <p class="note">A classificação segue a contabilidade da entidade. Nem toda ação social é registrada separadamente. As porcentagens não medem o esforço de todas as igrejas locais.</p>
      </section>
    </div>
    <section class="card group reading"><h2>O que esses números permitem concluir?</h2>
      <p><strong>Quanto chega a quem precisa?</strong> Para avaliar a coerência entre os compromissos cristãos e a prática, procure despesas por finalidade, pessoas atendidas e resultados documentados. A ausência de uma rubrica específica não demonstra ausência de ajuda ou negligência.</p>
      <p>São dois exemplos brasileiros. Os registros cobrem períodos, entidades e tipos de entrada diferentes. As médias mensais resultam da divisão por 12. Não representam recebimentos observados em cada mês.</p>
      <p>As fontes consultadas não permitem calcular uma arrecadação total das igrejas católicas e evangélicas no Brasil ou no mundo. Somar repasses entre igrejas e seus órgãos centrais pode contar o mesmo recurso duas vezes.</p>
      <p>Patrimônio líquido é o saldo contábil dos ativos após as obrigações. O imobilizado inclui bens utilizados pela instituição. Não some essas linhas. Nenhuma delas informa quanto seria possível obter vendendo igrejas, pinturas ou peças sacras.</p>
      <p>O simulador mantém esses balanços separados das hipóteses. Para estimar uma venda, use apenas avaliações de mercado de bens disponíveis e autorizados.</p>
    </section>`;
}
