(function () {
  'use strict';

  const { $, el, campo, tabela, selo, dataBR, hojeISO, executar, modal, iniciarPagina } = APP;
  const NS = 'http://www.w3.org/2000/svg';
  const MESES = UI.MESES;
  const p2 = n => String(n).padStart(2, '0');
  const numero = v => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };

  const { icone } = UI;

  function bloco(titulo, conteudo, classe, contagem, icone_) {
    return UI.cartao(titulo, conteudo, { classe: 'painel-dashboard ' + (classe || ''), contagem, icone: icone_ });
  }

  const card = (titulo, valor, nomeIcone, cor, apoio) => UI.kpi(titulo, numero(valor), nomeIcone, cor, apoio);

  /** Apresentações em cartão: contagem em destaque, itens essenciais e detalhes completos em janela. */
  function listaApres(titulo, lista, cor, nomeIcone) {
    const essencial = lista.slice(0, 4);
    const detalhes = () => modal(titulo, tabela(['Nome', 'CIM', 'Tipo', 'Término', 'Prevista', 'Status'],
      lista.map(a => [a.nome, a.cim, a.tipo, dataBR(a.dataTermino), dataBR(a.dataPrevista), selo(a.status)]), 'Nenhum registro nesta categoria.'));
    const corpo = lista.length
      ? el('div', { class: 'apres-lista' }, essencial.map(a => el('div', { class: 'apres-item' },
        el('div', { class: 'apres-quem' }, el('strong', {}, a.nome), el('span', {}, 'CIM ' + a.cim + (a.tipo ? ' — ' + a.tipo : ''))),
        el('div', { class: 'apres-quando' }, el('span', {}, 'Prevista ' + dataBR(a.dataPrevista)), selo(a.status)))),
      lista.length > essencial.length ? el('p', { class: 'apres-mais' }, '+ ' + (lista.length - essencial.length) + ' outro(s) registro(s)') : '')
      : UI.vazio('Nenhum registro encontrado', 'caixa');
    return el('section', { class: 'cartao-ui apres-card apres-' + cor },
      el('header', { class: 'apres-cab' },
        el('span', { class: 'apres-icone' }, icone(nomeIcone, 18)),
        el('h3', {}, titulo),
        el('strong', { class: 'apres-total' }, String(lista.length))),
      corpo,
      lista.length ? el('button', { type: 'button', class: 'secundario apres-ver', onclick: detalhes }, icone('eye', 15), 'Ver detalhes') : '');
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

  function graficosResumo(s) {
    const disponivel = numero(s.disponivel), emDispensa = numero(s.emDispensa);
    return bloco('Situação do efetivo', UI.rosca([
      { rotulo: 'Disponíveis', valor: disponivel, cor: 'verde' },
      { rotulo: 'Em dispensa', valor: emDispensa, cor: 'azul' }], { centro: 'no efetivo', todos: [
      { rotulo: 'Disponíveis', valor: disponivel, cor: 'verde' }, { rotulo: 'Em dispensa', valor: emDispensa, cor: 'azul' }] }), 'grafico-card', undefined, 'users');
  }

  function graficoTipos(porTipo) {
    const dados = Array.isArray(porTipo) ? porTipo : [];
    return bloco('Dispensas por modalidade', UI.barras(dados.map(i => ({ rotulo: i.tipo || 'Não informado', valor: numero(i.quantidade), cor: 'verde' })),
      { vazio: 'Não há dispensas registradas para apresentar neste resumo.' }), 'grafico-card', undefined, 'calendar');
  }

  // ---------- Visão geral das Ordens de Serviço (dados reais do módulo) ----------
  let visaoOS;   // guardada: não depende da data de referência

  async function buscarVisaoOS() {
    if (visaoOS !== undefined) return visaoOS;
    if (!ctxPainel || !ctxPainel.pode('os.ver')) return (visaoOS = null);
    try {
      // os.opcoes entra no mesmo Promise.all (antes esperava as outras terminarem: uma rodada a mais).
      const [p, todas, opc] = await Promise.all([API.chamar('os.painel', {}),
        UI.buscarTodas('os.listar', { filtros: {}, ordem: 'data_desc' }, 'ordens'), API.chamar('os.opcoes')]);
      visaoOS = { p, lista: todas.lista, opc };
    } catch (e) {
      visaoOS = (e && e.codigo === 'SEM_PERMISSAO') ? null : { erro: (e && e.message) || 'Não foi possível carregar as ordens de serviço.' };
    }
    return visaoOS;
  }

  const OS_COR_OP = { FUTURA: 'azul', EM_ANDAMENTO: 'laranja', REALIZADA: 'verde', CANCELADA: 'cinza' };
  const OS_COR_DOC = { COMPLETA: 'verde', RELATORIO_PENDENTE: 'laranja', DOCUMENTO_PENDENTE: 'laranja', EM_ANALISE: 'amarelo', NAO_APLICAVEL: 'cinza' };

  function secaoVisaoOS(v) {
    if (!v) return '';
    if (v.erro) return bloco('Ordens de Serviço', el('p', { class: 'estado-vazio' }, v.erro), 'secao-os', undefined, 'prancheta');
    const est = UI.estatisticasOS(v.lista), k = v.p.indicadores, mes = v.p.hoje.slice(0, 7);
    const rop = (v.opc.rotulos || {}).operacional || {}, rdoc = (v.opc.rotulos || {}).documental || {};
    const ir = h => 'ordens.html#' + h;
    return el('div', { class: 'visao-os' },
      el('div', { class: 'secao-titulo-pagina' },
        el('h2', {}, 'Ordens de Serviço'), el('a', { class: 'link-secao', href: 'ordens.html' }, 'Abrir módulo', icone('right', 15))),
      el('div', { class: 'dashboard-kpis kpis-os' },
        UI.kpi('Total de OS', numero(k.total), 'prancheta', 'verde', 'Cadastradas na missão', ir('secao=consulta')),
        UI.kpi('OS em andamento', est.op.EM_ANDAMENTO || 0, 'andamento', 'laranja', 'Movimentação em curso', ir('secao=consulta&operacional=EM_ANDAMENTO')),
        UI.kpi('Movimentações futuras', numero(k.futuras), 'calendar', 'azul', 'Ainda não realizadas', ir('secao=consulta&operacional=FUTURA')),
        UI.kpi('Movimentações realizadas', numero(k.realizadas), 'ok', 'verde', 'Concluídas', ir('secao=consulta&operacional=REALIZADA')),
        UI.kpi('Pendências documentais', numero(k.documentacaoIncompleta), 'alerta', 'amarelo', 'Documentação incompleta', ir('secao=consulta&documental=INCOMPLETA')),
        UI.kpi('Documentação completa', est.doc.COMPLETA || 0, 'arquivoOk', 'verde', 'Sem pendência documental', ir('secao=consulta&documental=COMPLETA'))),
      el('div', { class: 'dashboard-graficos graficos-os' },
        bloco('OS por situação operacional', UI.barras(Object.keys(rop).map(c => ({ rotulo: rop[c], valor: est.op[c] || 0, cor: OS_COR_OP[c] || 'cinza' })),
          { vazio: 'Nenhuma OS cadastrada' }), 'grafico-card', undefined, 'andamento'),
        bloco('Situação documental', UI.rosca(Object.keys(rdoc).map(c => ({ rotulo: rdoc[c], valor: est.doc[c] || 0, cor: OS_COR_DOC[c] || 'cinza' })),
          { centro: 'OS', vazio: 'Nenhuma OS cadastrada' }), 'grafico-card', undefined, 'arquivoOk'),
        bloco('OS por modalidade', UI.barras(Object.entries(est.mod).sort((a, b) => b[1] - a[1]).map(([m, n]) => ({ rotulo: m, valor: n, cor: 'verde' })),
          { vazio: 'Nenhuma OS cadastrada' }), 'grafico-card', undefined, 'rota'),
        bloco('Movimentações por mês', UI.colunas(UI.serieMensal(est.mes, v.p.hoje), { destaque: mes, vazio: 'Nenhuma movimentação com data registrada' }),
          'grafico-card', undefined, 'grafico')));
  }

  // Afastados em cartões (com tabela completa em janela)
  function secaoAfastados(s) {
    const afast = s.afastados;
    const completo = () => modal('Profissionais afastados em ' + dataBR(s.data), tabela(
      ['Nome', 'CIM', 'Cargo', 'Unidade', 'Dispensas', 'Sem retorno'],
      afast.map(p => [p.nome, p.cim, p.cargo, [p.batalhao, p.companhia].filter(Boolean).join(' / '),
        p.registros.map(x => x.sigla + ' ' + dataBR(x.dataInicio) + '–' + dataBR(x.dataTermino)).join('; '),
        p.semRetorno ? el('span', { class: 'selo s-atrasado' }, 'Sim') : '—']), 'Ninguém afastado nesta data.'));
    const iniciais = n => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase();
    const corpo = afast.length
      ? el('div', { class: 'afastados-grade' }, afast.slice(0, 8).map(p => el('article', { class: 'afastado' },
        el('span', { class: 'afastado-avatar', 'aria-hidden': 'true' }, iniciais(p.nome)),
        el('div', { class: 'afastado-corpo' },
          el('strong', {}, p.nome),
          el('span', { class: 'afastado-meta' }, 'CIM ' + p.cim + (p.cargo ? ' — ' + p.cargo : '')),
          (p.batalhao || p.companhia) ? el('span', { class: 'afastado-meta' }, [p.batalhao, p.companhia].filter(Boolean).join(' / ')) : '',
          el('div', { class: 'afastado-dispensas' }, p.registros.map(x => el('span', { class: 'selo s-em-dispensa' }, x.sigla + ' ' + dataBR(x.dataInicio) + '–' + dataBR(x.dataTermino))),
            p.semRetorno ? el('span', { class: 'selo s-atrasado' }, 'Sem retorno') : '')))),
      )
      : UI.vazio('Nenhum registro encontrado', 'userCheck', 'Ninguém afastado nesta data.');
    return bloco('Profissionais afastados em ' + dataBR(s.data), el('div', {}, corpo,
      afast.length > 8 ? el('p', { class: 'apres-mais' }, '+ ' + (afast.length - 8) + ' profissional(is) afastado(s)') : '',
      afast.length ? el('button', { type: 'button', class: 'secundario apres-ver', onclick: completo }, icone('eye', 15), 'Ver todos com detalhes') : ''),
      'secao-afastados', afast.length, 'userMinus');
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

  function cartaoOS(titulo, valor, nomeIcone, cor, apoio, href) {
    return UI.kpi(titulo, valor, nomeIcone, cor, apoio, href);
  }

  function secaoAlertasOS(res, data) {
    if (res.erro) return bloco('Alertas e pendências operacionais', el('p', { class: 'estado-vazio' }, res.erro), 'secao-os', undefined, 'alerta');
    const d = res.dados, k = d.indicadores || {}, consolidado = d.consolidado === true;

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

    const ir = h => 'ordens.html#' + h;
    const kpis = el('div', { class: 'dashboard-kpis kpis-os' },
      cartaoOS('OS com pendências', numero(k.osComPendencia), 'prancheta', 'laranja', 'Providências abertas', ir('secao=consulta&pendencia=ABERTAS')),
      cartaoOS('Relatórios pendentes', numero(k.relatoriosPendentes), 'arquivo', 'amarelo', 'Embarque obrigatório', ir('secao=consulta&documental=RELATORIO_PENDENTE')),
      cartaoOS('Documentação incompleta', numero(k.documentacaoIncompleta), 'alerta', 'cinza', 'Obrigatórios pendentes', ir('secao=documentacao')),
      cartaoOS('Pendências atrasadas', numero(k.pendenciasAtrasadas), 'relogio', 'vermelho', 'Prazo vencido', ir('secao=pendencias&situacao=ATRASADAS')),
      cartaoOS('Em andamento', numero(k.pendenciasEmAndamento), 'andamento', 'azul', 'Em tratamento', ir('secao=pendencias&situacao=EM%20ANDAMENTO')),
      cartaoOS('Resolvidas', numero(k.pendenciasResolvidasMes), 'ok', 'verde', 'No mês da referência', ir('secao=pendencias&situacao=RESOLVIDA')));

    const itens = Array.isArray(d.itens) ? d.itens : [];
    const abrirItem = i => () => { if (consolidado && i.idMissao) API.sessao.missao = i.idMissao; };
    const lista = itens.length
      ? el('div', { class: 'os-alertas' }, itens.map(i => el('article', { class: 'os-alerta cor-' + (i.cor || 'cinza') },
        el('div', {}, el('span', { class: 'selo cor-' + (i.cor || 'cinza') }, i.situacao), el('span', { class: 'os-meta' }, i.tipo)),
        el('div', {}, el('a', { class: 'link-os', href: 'ordens.html#os=' + encodeURIComponent(i.idOs), onclick: abrirItem(i) }, i.numeroOs),
          el('span', { class: 'os-meta' }, dataBR(i.data)), consolidado ? el('span', { class: 'os-meta' }, i.missao || '—') : ''),
        el('div', {}, el('strong', {}, i.operacao), el('span', { class: 'os-meta' }, i.origem + ' → ' + i.destino)),
        el('div', {}, el('span', {}, String(i.descricao || '').length > 90 ? String(i.descricao).slice(0, 89) + '…' : (i.descricao || '—'))),
        el('div', {}, el('span', {}, i.responsavel || 'Sem responsável'), el('span', { class: 'os-meta' }, 'Prazo: ' + (i.prazo ? dataBR(i.prazo) : '—'))))))
      : UI.vazio('Nenhuma pendência operacional identificada', 'ok', 'Nada exige atenção no momento.');
    const rodape = el('div', { class: 'os-dash-rodape' },
      el('span', {}, itens.length ? ('Exibindo ' + itens.length + ' de ' + numero(d.totalItens) + ' item(ns) que exigem atenção, em ordem de prioridade.') : ''),
      el('a', { href: 'ordens.html' }, 'Abrir módulo Ordens de Serviço'));

    return UI.cartao('Alertas e pendências operacionais', el('div', { class: 'os-dash-corpo' },
      el('div', { class: 'os-dash-subtitulo' }, el('span', { class: 'dado-legenda' }, consolidado ? 'Todas as missões ativas' : (d.missao || 'Missão selecionada')), seletor),
      kpis, el('div', { class: 'os-dash-subtitulo' }, el('h3', {}, 'Pendências que exigem atenção')), lista, rodape),
    { classe: 'painel-dashboard secao-os', id: 'secao-os-painel', contagem: numero(d.totalItens), icone: 'alerta' });
  }

  function montarSecaoOS(res, data) {
    if (!res) {                                         // sem permissão: marcador vazio para o seletor poder substituir
      const vazio = el('section', { id: 'secao-os-painel', hidden: true });
      return vazio;
    }
    return secaoAlertasOS(res, data);
  }

  async function resumo(data) {
    const [r, osRes, visao] = await Promise.all([API.chamar('dashboard.resumo', data ? { data } : {}), buscarAlertasOS(data), buscarVisaoOS()]);
    const s = r.situacao, ap = r.apresentacoes;

    const indicadores = el('div', { class: 'dashboard-kpis' },
      card('Total cadastrado', s.totalCadastrado, 'users', 'verde', 'Efetivo da missão'),
      card('Em dispensa', s.emDispensa, 'userMinus', 'azul', 'Afastamentos na data'),
      card('Disponíveis', s.disponivel, 'userCheck', 'verde', 'Fora de dispensa'),
      card('Limite geral', s.limiteGeral, 'gauge', 'amarelo', 'Limite regulamentar'),
      card('Contam no limite', s.contamNoLimite, 'scale', 'cinza', 'Ocupação atual'),
      card('Vagas restantes', s.restanteLimite, 'userPlus', 'verde', 'Disponibilidade do limite'));

    const aviso = el('div', { class: 'alerta dashboard-aviso' }, s.mensagem || 'Resumo atualizado.');
    const resumoTopo = el('div', { class: 'dashboard-resumo-topo' },
      el('div', {}, el('h2', {}, 'Situação do efetivo'),
        el('p', {}, 'Dados consolidados para a data de referência selecionada.')),
      el('span', { class: 'data-referencia' }, icone('calendar', 14), 'Referência: ' + dataBR(s.data)));

    const graficos = el('div', { class: 'dashboard-graficos' }, graficosResumo(s), graficoTipos(r.porTipo));

    $('#resumo').replaceChildren(
      resumoTopo,
      indicadores,
      aviso,
      secaoVisaoOS(visao),
      painelLimites(s),
      graficos,
      el('div', { class: 'secao-titulo-pagina' }, el('h2', {}, 'Afastamentos e apresentações')),
      secaoAfastados(s),
      el('div', { class: 'apres-grade' },
        listaApres('Apresentações previstas nos próximos ' + ap.janelaDias + ' dias', ap.previstas, 'azul', 'calendar'),
        listaApres('Apresentações pendentes', ap.pendentes, 'laranja', 'relogio'),
        listaApres('Apresentações atrasadas', ap.atrasadas, 'vermelho', 'alerta')),
      montarSecaoOS(osRes, data)
    );
  }

  function detalheDia(iso, evs) {
    modal('Afastados em ' + dataBR(iso), tabela(
      ['Nome', 'CIM', 'Tipo', 'Período', 'Status'],
      evs.map(e => [
        e.nome,
        e.cim,
        e.sigla + (e.modalidade ? ' ' + e.modalidade : ''),
        dataBR(e.dataInicio) + ' a ' + dataBR(e.dataFimExibida),
        selo(e.status)
      ]),
      'Ninguém afastado.'
    ));
  }

  let calAno = 0, calMes = 0;
  async function calendario(ano, mes) {
    calAno = ano; calMes = mes;
    const r = await API.chamar('calendario.consultar', { ano, mes });
    const grade = UI.calendario({ ano, mes, hoje: r.hoje, max: 2, nomeItem: 'afastamento(s)',
      eventos: iso => r.eventos.filter(e => e.dataInicio <= iso && iso <= e.dataFimExibida),
      marcador: e => {
        const i = el('span', { class: 'cal-evento', title: (e.nome || 'Afastamento') + (e.sigla ? ' — ' + e.sigla : '') },
          (e.sigla ? e.sigla + ' ' : '') + String(e.nome || 'Afastado').split(' ')[0]);
        i.style.borderLeftColor = e.cor;
        return i;
      },
      rotulo: n => String(n), aoClicar: detalheDia });
    const leg = el('div', { class: 'cal-legenda' }, Object.keys(r.cores).map(k => {
      const c = el('i', {}); c.style.background = r.cores[k];
      return el('span', { class: 'cal-legenda-item' }, c, k.replace('|', ' ').trim());
    }));
    $('#calendario').replaceChildren(
      UI.navCalendario({ ano, mes, ir: (a, m) => executar(() => calendario(a, m)) }),
      grade, leg, el('p', { class: 'cal-dica' }, 'Clique em um dia para ver os profissionais afastados e os detalhes de cada dispensa.'));
  }

  // Pede já, em paralelo com a moldura da página, o resumo e o calendário do mês atual.
  API.pre('dashboard.resumo', {});
  { const h = hojeISO(); API.pre('calendario.consultar', { ano: Number(h.slice(0, 4)), mes: Number(h.slice(5, 7)) }); }

  iniciarPagina('painel.html', async c => {
    ctxPainel = c;
    const hoje = hojeISO();
    const anoAtual = Number(hoje.slice(0, 4));
    const mesAtual = Number(hoje.slice(5, 7));

    const data = el('input', { type: 'date', value: hoje, 'aria-label': 'Data de referência' });
    const ir = el('button', { type: 'button', onclick: () => executar(() => resumo(data.value)) }, icone('search', 16), 'Consultar data');
    const filtro = el('div', { class: 'filtro-inline' }, campo('Data de referência', data), ir);

    $('#pagina').replaceChildren(
      el('div', { class: 'pagina-cab' },
        el('div', {}, el('h1', {}, 'Painel operacional'),
          el('p', {}, 'Acompanhamento de dispensas, apresentações, ordens de serviço e disponibilidade do efetivo.')),
        filtro),
      el('div', { id: 'resumo', class: 'resumo-dashboard' }),
      bloco('Calendário de dispensas', el('div', { class: 'calendario-wrapper' }, el('div', { id: 'calendario' })), 'secao-calendario', undefined, 'calendar'));

    await Promise.all([resumo(''), calendario(anoAtual, mesAtual)]);
  });
})();
