(function () {
  'use strict';

  const { $, el, campo, tabela, selo, dataBR, hojeISO, executar, modal, iniciarPagina } = APP;
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const p2 = n => String(n).padStart(2, '0');
  const numero = v => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };

  // ---------- Ícones Lucide (embutidos: a CSP do sistema não permite scripts externos) ----------
  const NS = 'http://www.w3.org/2000/svg';
  const ICONES = {
    users: [['path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' }], ['circle', { cx: 9, cy: 7, r: 4 }],
      ['path', { d: 'M22 21v-2a4 4 0 0 0-3-3.87' }], ['path', { d: 'M16 3.13a4 4 0 0 1 0 7.75' }]],
    userMinus: [['path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' }], ['circle', { cx: 9, cy: 7, r: 4 }],
      ['line', { x1: 22, x2: 16, y1: 11, y2: 11 }]],
    userCheck: [['path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' }], ['circle', { cx: 9, cy: 7, r: 4 }],
      ['polyline', { points: '16 11 18 13 22 9' }]],
    userPlus: [['path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' }], ['circle', { cx: 9, cy: 7, r: 4 }],
      ['line', { x1: 19, x2: 19, y1: 8, y2: 14 }], ['line', { x1: 22, x2: 16, y1: 11, y2: 11 }]],
    gauge: [['path', { d: 'm12 14 4-4' }], ['path', { d: 'M3.34 19a10 10 0 1 1 17.32 0' }]],
    scale: [['path', { d: 'm16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z' }],
      ['path', { d: 'm2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z' }], ['path', { d: 'M7 21h10' }],
      ['path', { d: 'M12 3v18' }], ['path', { d: 'M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2' }]],
    calendar: [['path', { d: 'M8 2v4' }], ['path', { d: 'M16 2v4' }], ['rect', { width: 18, height: 18, x: 3, y: 4, rx: 2 }],
      ['path', { d: 'M3 10h18' }]],
    left: [['path', { d: 'm15 18-6-6 6-6' }]],
    right: [['path', { d: 'm9 18 6-6-6-6' }]],
    dash: [['rect', { width: 7, height: 9, x: 3, y: 3, rx: 1 }], ['rect', { width: 7, height: 5, x: 14, y: 3, rx: 1 }],
      ['rect', { width: 7, height: 9, x: 14, y: 12, rx: 1 }], ['rect', { width: 7, height: 5, x: 3, y: 16, rx: 1 }]],
    search: [['circle', { cx: 11, cy: 11, r: 8 }], ['path', { d: 'm21 21-4.3-4.3' }]],
    alerta: [['path', { d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3' }], ['path', { d: 'M12 9v4' }], ['path', { d: 'M12 17h.01' }]],
    prancheta: [['rect', { width: 8, height: 4, x: 8, y: 2, rx: 1, ry: 1 }], ['path', { d: 'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2' }],
      ['path', { d: 'M12 11h4' }], ['path', { d: 'M12 16h4' }], ['path', { d: 'M8 11h.01' }], ['path', { d: 'M8 16h.01' }]],
    arquivo: [['path', { d: 'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z' }], ['path', { d: 'M14 2v4a2 2 0 0 0 2 2h4' }], ['path', { d: 'M10 9H8' }], ['path', { d: 'M16 13H8' }], ['path', { d: 'M16 17H8' }]],
    relogio: [['circle', { cx: 12, cy: 12, r: 10 }], ['polyline', { points: '12 6 12 12 16 14' }]],
    andamento: [['path', { d: 'M12 2v4' }], ['path', { d: 'm16.2 7.8 2.9-2.9' }], ['path', { d: 'M18 12h4' }], ['path', { d: 'm16.2 16.2 2.9 2.9' }],
      ['path', { d: 'M12 18v4' }], ['path', { d: 'm4.9 19.1 2.9-2.9' }], ['path', { d: 'M2 12h4' }], ['path', { d: 'm4.9 4.9 2.9 2.9' }]],
    ok: [['circle', { cx: 12, cy: 12, r: 10 }], ['path', { d: 'm9 12 2 2 4-4' }]]
  };
  function icone(nome, tamanho) {
    const s = document.createElementNS(NS, 'svg');
    [['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '2'],
      ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true'], ['focusable', 'false'],
      ['width', String(tamanho || 18)], ['height', String(tamanho || 18)]]
      .forEach(([k, v]) => s.setAttribute(k, v));
    (ICONES[nome] || []).forEach(([tag, attrs]) => {
      const f = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([k, v]) => f.setAttribute(k, v));
      s.append(f);
    });
    return s;
  }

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

  function listaApres(titulo, lista, classe) {
    const conteudo = tabela(
      ['Nome', 'CIM', 'Tipo', 'Término', 'Prevista', 'Status'],
      lista.map(a => [
        a.nome,
        a.cim,
        a.tipo,
        dataBR(a.dataTermino),
        dataBR(a.dataPrevista),
        selo(a.status)
      ]),
      'Nenhum registro nesta categoria.'
    );
    return bloco(titulo, conteudo, 'lista-apresentacoes ' + (classe || ''), lista.length);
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

  function linhaAlertaOS(i, consolidado) {
    const abrir = () => { if (consolidado && i.idMissao) API.sessao.missao = i.idMissao; };     // abre o módulo já na missão do item
    const link = el('a', { class: 'link-os', href: 'ordens.html#os=' + encodeURIComponent(i.idOs), onclick: abrir }, i.numeroOs);
    const linha = [link];
    if (consolidado) linha.push(i.missao || '—');
    return linha.concat([
      i.operacao, dataBR(i.data), i.origem, i.destino, i.tipo,
      String(i.descricao || '').length > 90 ? String(i.descricao).slice(0, 89) + '…' : (i.descricao || '—'),
      i.responsavel || '—', i.prazo ? dataBR(i.prazo) : '—',
      el('span', { class: 'selo cor-' + (i.cor || 'cinza') }, i.situacao)
    ]);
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
    let tabelaAlertas;
    if (!itens.length) {
      tabelaAlertas = el('p', { class: 'estado-vazio' }, 'Nenhuma pendência operacional identificada.');
    } else {
      const cab = ['Nº OS'].concat(consolidado ? ['Missão'] : []).concat(
        ['Operação', 'Data', 'Origem', 'Destino', 'Tipo de pendência', 'Descrição', 'Responsável', 'Prazo', 'Situação']);
      tabelaAlertas = tabela(cab, itens.map(i => linhaAlertaOS(i, consolidado)), 'Nenhuma pendência operacional identificada.');
    }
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
        el('div', { class: 'os-dash-subtitulo' }, el('h3', {}, 'PENDÊNCIAS QUE EXIGEM ATENÇÃO')),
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

  async function resumo(data) {
    const [r, osRes] = await Promise.all([API.chamar('dashboard.resumo', data ? { data } : {}), buscarAlertasOS(data)]);
    const s = r.situacao, ap = r.apresentacoes;

    const indicadores = el('div', { class: 'dashboard-kpis' },
      card('Total cadastrado', s.totalCadastrado, 'users', 'kpi-total', 'Efetivo da missão'),
      card('Em dispensa', s.emDispensa, 'userMinus', 'kpi-afastado', 'Afastamentos na data'),
      card('Disponíveis', s.disponivel, 'userCheck', 'kpi-disponivel', 'Fora de dispensa'),
      card('Limite geral', s.limiteGeral, 'gauge', 'kpi-limite', 'Limite regulamentar'),
      card('Contam no limite', s.contamNoLimite, 'scale', 'kpi-contam', 'Ocupação atual'),
      card('Vagas restantes', s.restanteLimite, 'userPlus', 'kpi-vagas', 'Disponibilidade do limite'));

    const afastados = tabela(
      ['Nome', 'CIM', 'Cargo', 'Unidade', 'Dispensas', 'Sem retorno'],
      s.afastados.map(p => [
        p.nome,
        p.cim,
        p.cargo,
        [p.batalhao, p.companhia].filter(Boolean).join(' / '),
        p.registros.map(x => x.sigla + ' ' + dataBR(x.dataInicio) + '–' + dataBR(x.dataTermino)).join('; '),
        p.semRetorno ? el('span', { class: 'selo s-atrasado' }, 'Sim') : '—'
      ]),
      'Ninguém afastado nesta data.'
    );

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
      const fds = [0, 6].includes((prim + d - 1) % 7);
      const botao = el('button', {
        type: 'button',
        class: 'dia' + (iso === r.hoje ? ' hoje' : '') + (evs.length ? ' com-evento' : '') + (fds ? ' fds' : ''),
        onclick: () => detalheDia(iso, evs),
        'aria-label': d + ' de ' + MESES[mes - 1] + ', ' + evs.length + ' afastamento(s)'
      },
        el('b', { class: 'dia-numero' }, d),
        evs.length ? el('small', {}, evs.length + (evs.length === 1 ? ' afastado' : ' afastados')) : '',
        el('span', { class: 'dia-chips' }, chips,
          evs.length > 5 ? el('em', { class: 'dia-mais' }, '+' + (evs.length - 5)) : '')
      );
      celulas.push(botao);
    }

    const leg = el('div', { class: 'legenda' }, Object.keys(r.cores).map(k => {
      const c = el('i', { class: 'chip' });
      c.style.background = r.cores[k];
      return el('span', { class: 'legenda-item' }, c, k.replace('|', ' ').trim());
    }));

    $('#calendario').replaceChildren(
      el('h3', { class: 'cal-titulo' }, MESES[mes - 1] + ' de ' + ano),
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

    const cal = el('button', {
      class: 'secundario',
      onclick: () => executar(() => calendario(Number(ano.value), Number(mes.value)))
    }, 'Atualizar calendário');

    // Navegação entre meses
    function irPara(a, m) {
      if (m < 1) { m = 12; a--; }
      if (m > 12) { m = 1; a++; }
      ano.value = a; mes.value = m;
      executar(() => calendario(a, m));
    }
    const anterior = el('button', { class: 'secundario nav-mes', type: 'button', 'aria-label': 'Mês anterior', title: 'Mês anterior',
      onclick: () => irPara(Number(ano.value), Number(mes.value) - 1) }, icone('left', 18));
    const proximo = el('button', { class: 'secundario nav-mes', type: 'button', 'aria-label': 'Próximo mês', title: 'Próximo mês',
      onclick: () => irPara(Number(ano.value), Number(mes.value) + 1) }, icone('right', 18));
    const hojeBtn = el('button', { class: 'secundario', type: 'button',
      onclick: () => irPara(anoAtual, mesAtual) }, 'Hoje');

    const filtro = el('section', { class: 'painel painel-dashboard filtro-dashboard' },
      el('div', { class: 'filtro-campos' },
        campo('Data de referência', data),
        ir));

    const calendarioControles = el('div', { class: 'calendario-controles' },
      anterior,
      campo('Mês', mes),
      campo('Ano', ano),
      proximo,
      hojeBtn,
      cal);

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
