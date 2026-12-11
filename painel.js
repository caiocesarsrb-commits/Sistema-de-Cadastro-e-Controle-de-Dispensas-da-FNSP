(function () {
  'use strict';

  const { $, el, campo, selo, dataBR, hojeISO, executar, modal, iniciarPagina, estadoVazio, graficoBarras, graficoEvolucao,
    listarTodasOS, cartaoAlerta } = APP;
  const icone = (nome, t) => APP.icone(nome === 'left' ? 'esq' : nome === 'right' ? 'dir' : nome, t);
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const p2 = n => String(n).padStart(2, '0');
  const numero = v => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };

  const NS = 'http://www.w3.org/2000/svg';

  function bloco(titulo, conteudo, classe, contagem) {
    return el('section', { class: 'painel painel-dashboard ' + (classe || '') },
      el('div', { class: 'dashboard-titulo' }, el('h2', {}, titulo),
        contagem === undefined ? '' : el('span', { class: 'contagem' }, String(contagem))),
      conteudo);
  }

  function card(titulo, valor, nomeIcone, classe, apoio) {
    return el('article', { class: 'kpi-card ' + (classe || '') },
      el('div', { class: 'kpi-topo' },
        el('span', { class: 'kpi-icone', 'aria-hidden': 'true' }, icone(nomeIcone, 18)),
        el('span', { class: 'kpi-legenda' }, titulo)),
      el('strong', { class: 'kpi-valor' }, String(valor ?? 0)),
      apoio ? el('span', { class: 'kpi-apoio' }, apoio) : '');
  }

  // ---------- Cartões de pessoas (afastados e apresentações) ----------
  const LIMITE_CARTOES = 8;
  const iniciais = nome => String(nome || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
  function listaCartoes(itens, criar, vazioIcone, vazioTexto) {
    if (!itens.length) return estadoVazio(vazioIcone, 'Nenhum registro encontrado', vazioTexto);
    const caixa = el('div', { class: 'cartoes-lista' });
    let mostrando = LIMITE_CARTOES;
    function pintar() {
      caixa.replaceChildren(el('div', { class: 'cartoes-grade' }, itens.slice(0, mostrando).map(criar)),
        itens.length > mostrando ? el('button', { type: 'button', class: 'secundario ver-mais',
          onclick: () => { mostrando = itens.length; pintar(); } }, 'Mostrar todos (' + itens.length + ')') : '');
    }
    pintar();
    return caixa;
  }
  const dl = pares => el('dl', { class: 'detalhe' }, pares.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v === '' || v == null ? '—' : v)]));

  function cartaoAfastado(p) {
    const regs = p.registros || [];
    const detalhe = () => modal(p.nome, dl([['CIM', p.cim], ['Cargo', p.cargo], ['Unidade', [p.batalhao, p.companhia].filter(Boolean).join(' / ')],
      ['Dispensas', regs.length ? regs.map(x => x.sigla + ' ' + dataBR(x.dataInicio) + '–' + dataBR(x.dataTermino)).join('; ') : ''],
      ['Sem retorno', p.semRetorno ? 'Sim' : 'Não']]));
    return el('article', { class: 'cartao-pessoa' + (p.semRetorno ? ' sem-retorno' : '') },
      el('div', { class: 'cartao-pessoa-topo' }, el('span', { class: 'avatar', 'aria-hidden': 'true' }, iniciais(p.nome)),
        el('div', { class: 'cartao-pessoa-id' }, el('strong', {}, p.nome), el('small', {}, [p.cargo, p.cim ? 'CIM ' + p.cim : ''].filter(Boolean).join(' · ')))),
      el('ul', { class: 'cartao-pessoa-reg' },
        regs.slice(0, 2).map(x => el('li', {}, icone('calendar', 13), x.sigla + ' · ' + dataBR(x.dataInicio) + ' a ' + dataBR(x.dataTermino))),
        regs.length > 2 ? el('li', { class: 'mais' }, '+' + (regs.length - 2) + ' registro(s)') : ''),
      el('div', { class: 'cartao-pessoa-rodape' },
        p.semRetorno ? el('span', { class: 'selo s-atrasado' }, 'Sem retorno') : el('span', {}),
        el('button', { type: 'button', class: 'secundario btn-detalhe', onclick: detalhe }, icone('olho', 15), 'Detalhes')));
  }

  function cartaoApresentacao(a) {
    const detalhe = () => modal(a.nome, dl([['CIM', a.cim], ['Tipo', a.tipo], ['Término da dispensa', dataBR(a.dataTermino)],
      ['Apresentação prevista', dataBR(a.dataPrevista)], ['Status', a.status]]));
    return el('article', { class: 'cartao-pessoa' },
      el('div', { class: 'cartao-pessoa-topo' }, el('span', { class: 'avatar', 'aria-hidden': 'true' }, iniciais(a.nome)),
        el('div', { class: 'cartao-pessoa-id' }, el('strong', {}, a.nome), el('small', {}, [a.tipo, a.cim ? 'CIM ' + a.cim : ''].filter(Boolean).join(' · ')))),
      el('div', { class: 'cartao-datas' },
        el('div', {}, el('span', {}, 'Término'), el('b', {}, dataBR(a.dataTermino) || '—')),
        el('div', {}, el('span', {}, 'Prevista'), el('b', {}, dataBR(a.dataPrevista) || '—'))),
      el('div', { class: 'cartao-pessoa-rodape' }, selo(a.status),
        el('button', { type: 'button', class: 'secundario btn-detalhe', onclick: detalhe }, icone('olho', 15), 'Detalhes')));
  }

  function listaApres(titulo, lista, classe) {
    return bloco(titulo, listaCartoes(lista, cartaoApresentacao, 'userCheck', 'Não há apresentações nesta categoria.'),
      'lista-apresentacoes ' + (classe || ''), lista.length);
  }

  function painelLimites(s) {
    const limite = numero(s.limiteGeral);
    const utilizado = numero(s.contamNoLimite);
    const restante = numero(s.restanteLimite);
    const percentual = limite > 0 ? Math.min(100, Math.max(0, (utilizado / limite) * 100)) : 0;
    const estado = limite > 0 && utilizado >= limite ? 'limite-critico' :
      (limite > 0 && percentual >= 80 ? 'limite-atencao' : 'limite-normal');
    const rotulo = estado === 'limite-critico' ? 'Limite atingido' :
      (estado === 'limite-atencao' ? 'Atenção' : 'Dentro do limite');

    const barra = el('div', { class: 'limite-barra', role: 'progressbar',
      'aria-label': 'Utilização do limite geral',
      'aria-valuemin': '0',
      'aria-valuemax': String(limite || 100),
      'aria-valuenow': String(Math.min(utilizado, limite || 0)) },
      el('span', { class: 'limite-preenchimento ' + estado }));
    if (limite > 0) barra.firstChild.style.width = percentual + '%';

    return bloco('Controle do limite geral',
      el('div', { class: 'limite-conteudo' },
        el('div', { class: 'limite-numeros' },
          el('div', {}, el('span', { class: 'dado-legenda' }, 'Utilizado'),
            el('strong', {}, String(utilizado))),
          el('div', {}, el('span', { class: 'dado-legenda' }, 'Limite permitido'),
            el('strong', {}, limite ? String(limite) : 'Não definido')),
          el('div', {}, el('span', { class: 'dado-legenda' }, 'Vagas restantes'),
            el('strong', {}, String(restante)))),
        barra,
        el('div', { class: 'limite-rodape' },
          el('span', {}, limite > 0 ? (percentual.toFixed(0) + '% do limite utilizado') : 'Não há limite geral numérico configurado.'),
          limite > 0 ? el('span', { class: 'limite-estado ' + estado }, rotulo) : '')),
      'secao-limites');
  }

  // Gráfico de rosca (SVG) + indicadores de progresso
  function graficosResumo(s) {
    const disponivel = numero(s.disponivel);
    const emDispensa = numero(s.emDispensa);
    const total = disponivel + emDispensa;
    const percentualDisp = total > 0 ? (disponivel / total) * 100 : 0;
    const percentualAfast = total > 0 ? (emDispensa / total) * 100 : 0;

    const R = 52, C = 2 * Math.PI * R;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 140 140');
    svg.setAttribute('class', 'rosca');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Disponíveis: ' + disponivel + '. Em dispensa: ' + emDispensa + '.');
    function arco(classe, comprimento, deslocamento) {
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', '70'); c.setAttribute('cy', '70'); c.setAttribute('r', String(R));
      c.setAttribute('fill', 'none'); c.setAttribute('stroke-width', '16');
      c.setAttribute('class', classe);
      if (comprimento !== null) {
        c.setAttribute('stroke-dasharray', comprimento + ' ' + (C - comprimento));
        c.setAttribute('stroke-dashoffset', String(-deslocamento));
        c.setAttribute('transform', 'rotate(-90 70 70)');
      }
      return c;
    }
    svg.append(arco('rosca-fundo', null, 0));
    if (total > 0) {
      const cDisp = C * percentualDisp / 100, cAf = C * percentualAfast / 100;
      if (cDisp > 0) svg.append(arco('rosca-verde', cDisp, 0));
      if (cAf > 0) svg.append(arco('rosca-azul', cAf, cDisp));
    }

    const rosca = el('div', { class: 'rosca-caixa' }, svg,
      el('div', { class: 'rosca-centro' }, el('strong', {}, String(total)), el('span', {}, 'no efetivo')));

    const distribuicao = el('div', { class: 'grafico-distribuicao' },
      el('div', { class: 'grafico-linha' },
        el('div', { class: 'grafico-legenda' },
          el('span', { class: 'ponto ponto-verde' }),
          el('span', {}, 'Disponíveis'),
          el('strong', {}, disponivel + ' · ' + percentualDisp.toFixed(0) + '%')),
        el('div', { class: 'grafico-trilho' },
          el('span', { class: 'grafico-preenchimento preenchimento-verde' }))),
      el('div', { class: 'grafico-linha' },
        el('div', { class: 'grafico-legenda' },
          el('span', { class: 'ponto ponto-azul' }),
          el('span', {}, 'Em dispensa'),
          el('strong', {}, emDispensa + ' · ' + percentualAfast.toFixed(0) + '%')),
        el('div', { class: 'grafico-trilho' },
          el('span', { class: 'grafico-preenchimento preenchimento-azul' }))));

    distribuicao.querySelector('.preenchimento-verde').style.width = percentualDisp + '%';
    distribuicao.querySelector('.preenchimento-azul').style.width = percentualAfast + '%';

    return bloco('Situação do efetivo', el('div', { class: 'rosca-layout' }, rosca, distribuicao), 'grafico-card');
  }

  function graficoTipos(porTipo) {
    const dados = Array.isArray(porTipo) ? porTipo : [];
    if (!dados.length) {
      return bloco('Dispensas por modalidade',
        el('p', { class: 'estado-vazio' }, 'Não há dispensas registradas para apresentar neste resumo.'),
        'grafico-card');
    }

    const maior = Math.max(1, ...dados.map(x => numero(x.quantidade)));
    const linhas = dados.map(item => {
      const quantidade = numero(item.quantidade);
      const linha = el('div', { class: 'tipo-linha' },
        el('div', { class: 'tipo-cabecalho' },
          el('span', {}, item.tipo || 'Não informado'),
          el('strong', {}, String(quantidade))),
        el('div', { class: 'grafico-trilho' },
          el('span', { class: 'grafico-preenchimento preenchimento-verde' })));
      linha.querySelector('.grafico-preenchimento').style.width = (quantidade / maior * 100) + '%';
      return linha;
    });

    return bloco('Dispensas por modalidade', el('div', { class: 'tipos-grafico' }, linhas), 'grafico-card');
  }


  // ---------- Alertas e pendências operacionais (módulo ORDENS DE SERVIÇO) ----------
  let ctxPainel = null;
  let osTodasMissoes = false;

  /** Busca os alertas de OS. Nunca derruba o painel: sem permissão ou sem módulo, a seção simplesmente não aparece. */
  async function buscarAlertasOS(data) {
    if (!ctxPainel || !ctxPainel.pode('os.ver')) return null;
    const consolidado = osTodasMissoes && ctxPainel.pode('os.consolidado');
    try {
      const d = await API.chamar(consolidado ? 'os.alertasConsolidado' : 'os.alertas', data ? { data } : {});
      return { dados: d };
    } catch (e) {
      if (e && e.codigo === 'SEM_PERMISSAO') return null;
      return { erro: (e && e.message) || 'Não foi possível carregar os alertas.' };
    }
  }

  function cartaoOS(titulo, valor, nomeIcone, classe, apoio, href) {
    const a = card(titulo, valor, nomeIcone, classe, apoio);
    const link = el('a', { class: a.className, href: href, 'aria-label': titulo + ': ' + valor });
    while (a.firstChild) link.append(a.firstChild);
    return link;
  }

  function linkAlertaOS(i, consolidado) {
    const abrir = () => { if (consolidado && i.idMissao) API.sessao.missao = i.idMissao; };     // abre o módulo já na missão do item
    return el('a', { class: 'link-os', href: 'ordens.html#os=' + encodeURIComponent(i.idOs), onclick: abrir }, i.numeroOs);
  }

  function secaoAlertasOS(res, data) {
    const cabecalho = (extra) => el('div', { class: 'os-dash-subtitulo' },
      el('h3', {}, 'ALERTAS E PENDÊNCIAS OPERACIONAIS'), extra || '');
    const embrulho = (...filhos) => el('section', { class: 'painel painel-dashboard secao-os' },
      el('div', { class: 'dashboard-titulo' }, el('h2', {}, 'Ordens de Serviço')), el('div', { class: 'os-dash-corpo' }, filhos));

    if (res.erro) return embrulho(cabecalho(), el('p', { class: 'estado-vazio' }, res.erro));
    const d = res.dados, k = d.indicadores || {}, consolidado = d.consolidado === true;

    // Seletor de missão (somente para quem tem a permissão de visão consolidada)
    let seletor = '';
    if (ctxPainel.pode('os.consolidado')) {
      const sel = el('select', { 'aria-label': 'Escopo dos alertas' },
        el('option', { value: 'atual' }, 'Missão selecionada'), el('option', { value: 'todas' }, 'Todas as missões'));
      sel.value = osTodasMissoes ? 'todas' : 'atual';
      sel.addEventListener('change', () => {
        osTodasMissoes = sel.value === 'todas';
        executar(async () => { $('#secao-os-painel').replaceWith(montarSecaoOS(await buscarAlertasOS(data), data)); });
      });
      seletor = el('label', { class: 'os-dash-seletor' }, sel);
    }

    const ir = (hash) => 'ordens.html#' + hash;
    const kpis = el('div', { class: 'dashboard-kpis' },
      cartaoOS('OS com pendências', numero(k.osComPendencia), 'prancheta', 'kpi-os-pend', 'Providências abertas', ir('secao=consulta&pendencia=ABERTAS')),
      cartaoOS('Relatórios pendentes', numero(k.relatoriosPendentes), 'arquivo', 'kpi-os-rel', 'Embarque obrigatório', ir('secao=consulta&documental=RELATORIO_PENDENTE')),
      cartaoOS('Documentação incompleta', numero(k.documentacaoIncompleta), 'alerta', 'kpi-os-doc', 'Obrigatórios pendentes', ir('secao=documentacao')),
      cartaoOS('Pendências atrasadas', numero(k.pendenciasAtrasadas), 'relogio', 'kpi-os-atr', 'Prazo vencido', ir('secao=pendencias&situacao=ATRASADAS')),
      cartaoOS('Em andamento', numero(k.pendenciasEmAndamento), 'andamento', 'kpi-os-and', 'Em tratamento', ir('secao=pendencias&situacao=EM%20ANDAMENTO')),
      cartaoOS('Resolvidas', numero(k.pendenciasResolvidasMes), 'ok', 'kpi-os-res', 'No mês da referência', ir('secao=pendencias&situacao=RESOLVIDA')));

    const itens = Array.isArray(d.itens) ? d.itens : [];
    const tabelaAlertas = itens.length
      ? el('div', { class: 'os-alertas' }, itens.map(i => cartaoAlerta(i, linkAlertaOS(i, consolidado))))
      : estadoVazio('ok', 'Nenhuma pendência operacional identificada', 'Não há situações exigindo atenção neste momento.');
    const rodape = el('div', { class: 'os-dash-rodape' },
      el('span', {}, itens.length ? ('Exibindo ' + itens.length + ' de ' + numero(d.totalItens) + ' item(ns) que exigem atenção, em ordem de prioridade.') : ''),
      el('a', { href: 'ordens.html' }, 'Abrir módulo Ordens de Serviço →'));

    const corpo = el('section', { class: 'painel painel-dashboard secao-os', id: 'secao-os-painel' },
      el('div', { class: 'dashboard-titulo' },
        el('h2', {}, 'Alertas e pendências operacionais'),
        el('span', { class: 'contagem' }, String(numero(d.totalItens)))),
      el('div', { class: 'os-dash-corpo' },
        el('div', { class: 'os-dash-subtitulo' },
          el('span', { class: 'dado-legenda' }, consolidado ? 'Todas as missões ativas' : (d.missao || 'Missão selecionada')), seletor),
        kpis,
        el('div', { class: 'os-dash-subtitulo' }, el('h3', {}, 'Pendências que exigem atenção')),
        tabelaAlertas, rodape));
    return corpo;
  }

  function montarSecaoOS(res, data) {
    if (!res) {                                         // sem permissão: marcador vazio para o seletor poder substituir
      const vazio = el('section', { id: 'secao-os-painel', hidden: true });
      return vazio;
    }
    return secaoAlertasOS(res, data);
  }

  // ---------- Visão gerencial de OS (dados reais; cacheada enquanto a página está aberta) ----------
  const COR_OP = { FUTURA: 'azul', EM_ANDAMENTO: 'laranja', REALIZADA: 'verde', CANCELADA: 'cinza' };
  const MES_ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  let visaoOSPromessa = null;
  function carregarVisaoOS() {
    if (!ctxPainel || !ctxPainel.pode('os.ver')) return Promise.resolve(null);
    if (!visaoOSPromessa) {
      visaoOSPromessa = Promise.all([API.chamar('os.painel', {}), API.chamar('os.opcoes'), listarTodasOS({}, 'data_desc')])
        .then(([pn, opc, todas]) => ({ k: pn.indicadores, rotulos: (opc && opc.rotulos) || {}, todas }))
        .catch(() => null);
    }
    return visaoOSPromessa;
  }

  function kpisGerenciais(v, ap) {
    const lk = hash => 'ordens.html#' + hash;
    const cards = [];
    if (v) {
      const k = v.k, t = v.todas;
      cards.push(
        cartaoOS('Total de Ordens de Serviço', numero(k.total), 'prancheta', 'kpi-verde', 'Cadastradas na missão', lk('secao=consulta')),
        cartaoOS('OS em andamento', t.filter(o => o.operacional === 'EM_ANDAMENTO').length, 'andamento', 'kpi-laranja', 'Movimentação em execução', lk('secao=consulta&operacional=EM_ANDAMENTO')),
        cartaoOS('Movimentações futuras', numero(k.futuras), 'calendarioRelogio', 'kpi-azul', 'Ainda não realizadas', lk('secao=consulta&operacional=FUTURA')),
        cartaoOS('Movimentações realizadas', numero(k.realizadas), 'ok', 'kpi-verde', 'Concluídas', lk('secao=consulta&operacional=REALIZADA')),
        cartaoOS('Pendências documentais', numero(k.documentacaoIncompleta), 'alerta', 'kpi-amarelo', 'Relatórios pendentes: ' + numero(k.relatoriosPendentes), lk('secao=consulta&documental=INCOMPLETA')),
        cartaoOS('OS com documentação completa', t.filter(o => o.documental === 'COMPLETA').length, 'checkLista', 'kpi-verde', 'Sem pendência documental', lk('secao=consulta&documental=COMPLETA')));
    }
    cards.push(
      cartaoOS('Apresentações pendentes', ap.pendentes.length, 'userCheck', 'kpi-laranja', 'Aguardando apresentação', 'apresentacoes.html'),
      cartaoOS('Apresentações atrasadas', ap.atrasadas.length, 'relogio', 'kpi-vermelho', 'Prazo vencido', 'apresentacoes.html'));
    return el('div', { class: 'dashboard-kpis kpis-gerenciais' }, cards);
  }

  function graficosOSHome(v) {
    const rot = (tipo, k) => (v.rotulos[tipo] || {})[k] || k;
    const contar = (lista, chave) => { const m = {}; lista.forEach(o => { const k = chave(o) || '—'; m[k] = (m[k] || 0) + 1; }); return m; };
    const ir = hash => () => { location.href = 'ordens.html#' + hash; };
    const barrasOp = Object.entries(contar(v.todas, o => o.operacional)).map(([k, n]) => ({
      rotulo: rot('operacional', k), valor: n, cor: COR_OP[k] || 'cinza', onclick: ir('secao=consulta&operacional=' + encodeURIComponent(k)) }))
      .sort((a, b) => b.valor - a.valor);
    const barrasMod = Object.entries(contar(v.todas, o => o.modalidade)).map(([k, n]) => ({
      rotulo: k, valor: n, cor: 'verde' })).sort((a, b) => b.valor - a.valor);
    const meses = contar(v.todas.filter(o => o.data), o => String(o.data).slice(0, 7));
    const chaves = Object.keys(meses).sort();
    let pontos = [];
    if (chaves.length) {
      let [a, m] = chaves[0].split('-').map(Number);
      const fim = chaves[chaves.length - 1];
      for (let n = 0; n < 240; n++) {
        const k = a + '-' + p2(m);
        pontos.push({ rotulo: MES_ABREV[m - 1] + '/' + String(a).slice(2), valor: meses[k] || 0 });
        if (k >= fim) break;
        m++; if (m > 12) { m = 1; a++; }
      }
      pontos = pontos.slice(-12);
    }
    const painel = (t, c) => el('section', { class: 'painel' }, el('h3', {}, t), c);
    return bloco('Ordens de Serviço · visão geral', el('div', { class: 'os-graficos' },
      painel('Por situação operacional', graficoBarras(barrasOp, 'Não há ordens de serviço cadastradas.')),
      painel('Por modalidade', graficoBarras(barrasMod, 'Não há ordens de serviço cadastradas.')),
      painel('Evolução das movimentações', graficoEvolucao(pontos, 'Não há movimentações com data registrada.'))),
    'secao-os secao-os-graficos');
  }

  async function resumo(data) {
    const [r, osRes, visao] = await Promise.all([API.chamar('dashboard.resumo', data ? { data } : {}), buscarAlertasOS(data), carregarVisaoOS()]);
    const s = r.situacao, ap = r.apresentacoes;

    const indicadores = el('div', { class: 'dashboard-kpis' },
      card('Total cadastrado', s.totalCadastrado, 'users', 'kpi-total', 'Efetivo da missão'),
      card('Em dispensa', s.emDispensa, 'userMinus', 'kpi-afastado', 'Afastamentos na data'),
      card('Disponíveis', s.disponivel, 'userCheck', 'kpi-disponivel', 'Fora de dispensa'),
      card('Limite geral', s.limiteGeral, 'gauge', 'kpi-limite', 'Limite regulamentar'),
      card('Contam no limite', s.contamNoLimite, 'scale', 'kpi-contam', 'Ocupação atual'),
      card('Vagas restantes', s.restanteLimite, 'userPlus', 'kpi-vagas', 'Disponibilidade do limite'));

    const afastados = listaCartoes(s.afastados, cartaoAfastado, 'userCheck', 'Ninguém afastado nesta data.');

    const aviso = el('div', { class: 'alerta dashboard-aviso' }, s.mensagem || 'Resumo atualizado.');
    const resumoTopo = el('div', { class: 'dashboard-resumo-topo' },
      el('div', {}, el('span', { class: 'dashboard-overline' }, 'VISÃO GERAL DA MISSÃO'),
        el('h2', {}, 'Situação do efetivo'),
        el('p', {}, 'Dados consolidados para a data de referência selecionada.')),
      el('span', { class: 'data-referencia' }, icone('calendar', 14), 'Referência: ' + dataBR(s.data)));

    const graficos = el('div', { class: 'dashboard-graficos' },
      graficosResumo(s),
      graficoTipos(r.porTipo));

    const afastadosSecao = bloco('Profissionais afastados em ' + dataBR(s.data), afastados, 'secao-afastados', s.afastados.length);

    $('#resumo').replaceChildren(
      resumoTopo,
      indicadores,
      aviso,
      el('div', { class: 'dashboard-subtitulo' }, el('h3', {}, 'Ordens de Serviço e apresentações'),
        el('span', {}, 'Indicadores calculados sobre os registros da missão selecionada.')),
      kpisGerenciais(visao, ap),
      visao ? graficosOSHome(visao) : '',
      painelLimites(s),
      graficos,
      afastadosSecao,
      montarSecaoOS(osRes, data),
      listaApres('Apresentações previstas nos próximos ' + ap.janelaDias + ' dias', ap.previstas, 'previstas'),
      listaApres('Apresentações pendentes', ap.pendentes, 'pendentes'),
      listaApres('Apresentações atrasadas', ap.atrasadas, 'atrasadas')
    );
  }

  function detalheDia(iso, evs) {
    modal('Afastados em ' + dataBR(iso), evs.length
      ? el('div', { class: 'dia-detalhe-lista' }, evs.map(e => {
        const cor = el('i', { class: 'dia-detalhe-cor', 'aria-hidden': 'true' });
        cor.style.background = e.cor;
        return el('article', { class: 'dia-detalhe-item' }, cor,
          el('div', { class: 'dia-detalhe-corpo' },
            el('strong', {}, e.nome),
            el('small', {}, [e.cim ? 'CIM ' + e.cim : '', (e.sigla || '') + (e.modalidade ? ' ' + e.modalidade : '')].filter(x => x.trim()).join(' · ')),
            el('span', { class: 'dia-detalhe-periodo' }, icone('calendar', 13), dataBR(e.dataInicio) + ' a ' + dataBR(e.dataFimExibida))),
          selo(e.status));
      }))
      : estadoVazio('userCheck', 'Ninguém afastado', 'Não há dispensas registradas nesta data.'));
  }

  async function calendario(ano, mes) {
    const r = await API.chamar('calendario.consultar', { ano, mes });
    const total = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
    const prim = new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay();
    const celulas = SEMANA.map(s => el('div', { class: 'sem' }, s));

    for (let i = 0; i < prim; i++) {
      celulas.push(el('div', { class: 'dia vazio', 'aria-hidden': 'true' }));
    }

    for (let d = 1; d <= total; d++) {
      const iso = ano + '-' + p2(mes) + '-' + p2(d);
      const evs = r.eventos.filter(e => e.dataInicio <= iso && iso <= e.dataFimExibida);
      const chips = evs.slice(0, 5).map(e => {
        const c = el('i', { class: 'chip' });
        c.style.background = e.cor;
        c.setAttribute('title', e.nome || 'Afastamento');
        return c;
      });
      const pills = evs.slice(0, 2).map(e => {
        const t = el('span', { class: 'dia-pill', title: (e.nome || 'Afastamento') + (e.sigla ? ' · ' + e.sigla : '') }, e.nome || 'Afastamento');
        t.style.borderLeftColor = e.cor;
        return t;
      });
      const fds = [0, 6].includes((prim + d - 1) % 7);
      const botao = el('button', {
        type: 'button',
        class: 'dia' + (iso === r.hoje ? ' hoje' : '') + (evs.length ? ' com-evento' : '') + (fds ? ' fds' : ''),
        onclick: () => detalheDia(iso, evs),
        'aria-label': d + ' de ' + MESES[mes - 1] + ', ' + evs.length + ' afastamento(s)'
      },
        el('b', { class: 'dia-numero' }, d),
        evs.length ? el('small', {}, evs.length + (evs.length === 1 ? ' afastado' : ' afastados')) : '',
        el('span', { class: 'dia-pills' }, pills, evs.length > 2 ? el('em', { class: 'dia-mais' }, '+' + (evs.length - 2)) : ''),
        el('span', { class: 'dia-chips' }, chips,
          evs.length > 5 ? el('em', { class: 'dia-mais' }, '+' + (evs.length - 5)) : '')
      );
      celulas.push(botao);
    }

    const leg = el('div', { class: 'legenda-card' }, el('span', { class: 'legenda-titulo' }, 'Legenda'),
      el('div', { class: 'legenda' }, Object.keys(r.cores).map(k => {
        const c = el('i', { class: 'chip' });
        c.style.background = r.cores[k];
        return el('span', { class: 'legenda-item' }, c, k.replace('|', ' ').trim());
      })));

    $('#calendario').replaceChildren(
      el('div', { class: 'cal-cabecalho' },
        el('h3', { class: 'cal-titulo' }, MESES[mes - 1] + ' de ' + ano),
        el('span', { class: 'cal-resumo' }, r.eventos.length + (r.eventos.length === 1 ? ' registro no mês' : ' registros no mês'))),
      el('div', { class: 'cal' }, celulas),
      leg
    );
  }

  iniciarPagina('painel.html', async c => {
    ctxPainel = c;
    const hoje = hojeISO();
    const anoAtual = Number(hoje.slice(0, 4));
    const mesAtual = Number(hoje.slice(5, 7));

    const data = el('input', { type: 'date', value: hoje, 'aria-label': 'Data de referência' });
    const mes = el('select', {}, MESES.map((m, i) => el('option', { value: i + 1 }, m)));
    mes.value = mesAtual;
    const ano = el('input', { type: 'number', min: 2000, max: 2100, value: anoAtual, 'aria-label': 'Ano do calendário' });

    const ir = el('button', {
      class: 'secundario',
      onclick: () => executar(() => resumo(data.value))
    }, icone('search', 16), 'Consultar data');

    const recarregar = () => executar(() => calendario(Number(ano.value), Number(mes.value)));
    mes.addEventListener('change', recarregar);
    ano.addEventListener('change', recarregar);

    // Navegação entre meses e anos
    function irPara(a, m) {
      if (m < 1) { m = 12; a--; }
      if (m > 12) { m = 1; a++; }
      ano.value = a; mes.value = m;
      executar(() => calendario(a, m));
    }
    const botaoNav = (rotuloAria, ic, aoClicar) => el('button', { class: 'secundario nav-mes', type: 'button', 'aria-label': rotuloAria,
      title: rotuloAria, onclick: aoClicar }, icone(ic, 18));
    const anoAnterior = botaoNav('Ano anterior', 'duploEsq', () => irPara(Number(ano.value) - 1, Number(mes.value)));
    const anterior = botaoNav('Mês anterior', 'left', () => irPara(Number(ano.value), Number(mes.value) - 1));
    const proximo = botaoNav('Próximo mês', 'right', () => irPara(Number(ano.value), Number(mes.value) + 1));
    const anoProximo = botaoNav('Próximo ano', 'duploDir', () => irPara(Number(ano.value) + 1, Number(mes.value)));
    const hojeBtn = el('button', { class: 'secundario', type: 'button',
      onclick: () => irPara(anoAtual, mesAtual) }, 'Hoje');

    const filtro = el('section', { class: 'painel painel-dashboard filtro-dashboard' },
      el('div', { class: 'filtro-campos' },
        campo('Data de referência', data),
        ir));

    const calendarioControles = el('div', { class: 'calendario-controles' },
      el('div', { class: 'cal-nav' }, anoAnterior, anterior, proximo, anoProximo),
      campo('Mês', mes),
      campo('Ano', ano),
      hojeBtn);

    $('#pagina').replaceChildren(
      el('div', { class: 'pagina-dashboard-cabecalho' },
        el('div', {}, el('span', { class: 'dashboard-overline' }, 'FNSP • GESTÃO DE EFETIVO'),
          el('h1', {}, 'Painel operacional'),
          el('p', {}, 'Acompanhamento de dispensas, apresentações e disponibilidade do efetivo.'))),
      filtro,
      el('div', { id: 'resumo', class: 'resumo-dashboard' }),
      bloco('Calendário de dispensas',
        el('div', { class: 'calendario-wrapper' },
          calendarioControles,
          el('div', { id: 'calendario' })),
        'secao-calendario')
    );

    await Promise.all([
      resumo(''),
      calendario(anoAtual, mesAtual)
    ]);
  });
})();
