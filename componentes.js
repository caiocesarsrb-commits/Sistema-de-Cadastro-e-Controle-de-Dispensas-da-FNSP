// Componentes visuais compartilhados (ícones, indicadores, gráficos, paginação, calendário).
// Só apresentação: não altera regras de negócio nem chamadas ao backend.
// Carregar DEPOIS de app.js. Tudo é criado com DOM/SVG (compatível com a CSP do sistema).
(function () {
  'use strict';
  const { el } = APP;
  const NS = 'http://www.w3.org/2000/svg';
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const p2 = n => String(n).padStart(2, '0');
  const fmt = n => Number(n || 0).toLocaleString('pt-BR');

  // ---------- Ícones (Lucide, embutidos) ----------
  const ARQ = ['path', { d: 'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z' }];
  const ARQ2 = ['path', { d: 'M14 2v4a2 2 0 0 0 2 2h4' }];
  const PESSOA = [['path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' }], ['circle', { cx: 9, cy: 7, r: 4 }]];
  const ICONES = {
    users: PESSOA.concat([['path', { d: 'M22 21v-2a4 4 0 0 0-3-3.87' }], ['path', { d: 'M16 3.13a4 4 0 0 1 0 7.75' }]]),
    userMinus: PESSOA.concat([['line', { x1: 22, x2: 16, y1: 11, y2: 11 }]]),
    userCheck: PESSOA.concat([['polyline', { points: '16 11 18 13 22 9' }]]),
    userPlus: PESSOA.concat([['line', { x1: 19, x2: 19, y1: 8, y2: 14 }], ['line', { x1: 22, x2: 16, y1: 11, y2: 11 }]]),
    gauge: [['path', { d: 'm12 14 4-4' }], ['path', { d: 'M3.34 19a10 10 0 1 1 17.32 0' }]],
    scale: [['path', { d: 'm16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z' }], ['path', { d: 'm2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z' }],
      ['path', { d: 'M7 21h10' }], ['path', { d: 'M12 3v18' }], ['path', { d: 'M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2' }]],
    calendar: [['path', { d: 'M8 2v4' }], ['path', { d: 'M16 2v4' }], ['rect', { width: 18, height: 18, x: 3, y: 4, rx: 2 }], ['path', { d: 'M3 10h18' }]],
    left: [['path', { d: 'm15 18-6-6 6-6' }]],
    right: [['path', { d: 'm9 18 6-6-6-6' }]],
    down: [['path', { d: 'm6 9 6 6 6-6' }]],
    dash: [['rect', { width: 7, height: 9, x: 3, y: 3, rx: 1 }], ['rect', { width: 7, height: 5, x: 14, y: 3, rx: 1 }],
      ['rect', { width: 7, height: 9, x: 14, y: 12, rx: 1 }], ['rect', { width: 7, height: 5, x: 3, y: 16, rx: 1 }]],
    search: [['circle', { cx: 11, cy: 11, r: 8 }], ['path', { d: 'm21 21-4.3-4.3' }]],
    alerta: [['path', { d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3' }], ['path', { d: 'M12 9v4' }], ['path', { d: 'M12 17h.01' }]],
    prancheta: [['rect', { width: 8, height: 4, x: 8, y: 2, rx: 1, ry: 1 }], ['path', { d: 'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2' }],
      ['path', { d: 'M12 11h4' }], ['path', { d: 'M12 16h4' }], ['path', { d: 'M8 11h.01' }], ['path', { d: 'M8 16h.01' }]],
    arquivo: [ARQ, ARQ2, ['path', { d: 'M10 9H8' }], ['path', { d: 'M16 13H8' }], ['path', { d: 'M16 17H8' }]],
    arquivoOk: [ARQ, ARQ2, ['path', { d: 'm9 15 2 2 4-4' }]],
    arquivoMais: [ARQ, ARQ2, ['path', { d: 'M9 15h6' }], ['path', { d: 'M12 18v-6' }]],
    relogio: [['circle', { cx: 12, cy: 12, r: 10 }], ['polyline', { points: '12 6 12 12 16 14' }]],
    andamento: [['path', { d: 'M12 2v4' }], ['path', { d: 'm16.2 7.8 2.9-2.9' }], ['path', { d: 'M18 12h4' }], ['path', { d: 'm16.2 16.2 2.9 2.9' }],
      ['path', { d: 'M12 18v4' }], ['path', { d: 'm4.9 19.1 2.9-2.9' }], ['path', { d: 'M2 12h4' }], ['path', { d: 'm4.9 4.9 2.9 2.9' }]],
    ok: [['circle', { cx: 12, cy: 12, r: 10 }], ['path', { d: 'm9 12 2 2 4-4' }]],
    eye: [['path', { d: 'M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0' }], ['circle', { cx: 12, cy: 12, r: 3 }]],
    pencil: [['path', { d: 'M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z' }], ['path', { d: 'm15 5 4 4' }]],
    x: [['path', { d: 'M18 6 6 18' }], ['path', { d: 'm6 6 12 12' }]],
    filtro: [['polygon', { points: '22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3' }]],
    mais: [['path', { d: 'M5 12h14' }], ['path', { d: 'M12 5v14' }]],
    seta: [['path', { d: 'M5 12h14' }], ['path', { d: 'm12 5 7 7-7 7' }]],
    ordenar: [['path', { d: 'm21 16-4 4-4-4' }], ['path', { d: 'M17 20V4' }], ['path', { d: 'm3 8 4-4 4 4' }], ['path', { d: 'M7 4v16' }]],
    acima: [['path', { d: 'm5 12 7-7 7 7' }], ['path', { d: 'M12 19V5' }]],
    abaixo: [['path', { d: 'M12 5v14' }], ['path', { d: 'm19 12-7 7-7-7' }]],
    historico: [['path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }], ['path', { d: 'M3 3v5h5' }], ['path', { d: 'M12 7v5l4 2' }]],
    desfazer: [['path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }], ['path', { d: 'M3 3v5h5' }]],
    upload: [['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }], ['polyline', { points: '17 8 12 3 7 8' }], ['line', { x1: 12, x2: 12, y1: 3, y2: 15 }]],
    download: [['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }], ['polyline', { points: '7 10 12 15 17 10' }], ['line', { x1: 12, x2: 12, y1: 15, y2: 3 }]],
    grafico: [['path', { d: 'M3 3v16a2 2 0 0 0 2 2h16' }], ['path', { d: 'M18 17V9' }], ['path', { d: 'M13 17V5' }], ['path', { d: 'M8 17v-3' }]],
    caixa: [['polyline', { points: '22 12 16 12 14 15 10 15 8 12 2 12' }],
      ['path', { d: 'M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z' }]],
    chave: [['path', { d: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z' }]],
    clipe: [['path', { d: 'm21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48' }]],
    cancelar: [['circle', { cx: 12, cy: 12, r: 10 }], ['path', { d: 'm15 9-6 6' }], ['path', { d: 'm9 9 6 6' }]],
    impressora: [['polyline', { points: '6 9 6 2 18 2 18 9' }], ['path', { d: 'M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2' }],
      ['rect', { width: 12, height: 8, x: 6, y: 14 }]],
    rota: [['circle', { cx: 6, cy: 19, r: 3 }], ['path', { d: 'M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15' }], ['circle', { cx: 18, cy: 5, r: 3 }]]
  };

  function icone(nome, tamanho) {
    const s = document.createElementNS(NS, 'svg');
    [['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '2'], ['stroke-linecap', 'round'],
      ['stroke-linejoin', 'round'], ['aria-hidden', 'true'], ['focusable', 'false'], ['width', String(tamanho || 18)], ['height', String(tamanho || 18)]]
      .forEach(([k, v]) => s.setAttribute(k, v));
    (ICONES[nome] || []).forEach(([tag, attrs]) => {
      const f = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([k, v]) => f.setAttribute(k, v));
      s.append(f);
    });
    return s;
  }

  /** Botão só com ícone; a dica aparece ao passar o mouse/foco e é lida por leitores de tela. */
  function botaoIcone(nomeIcone, dica, onclick, classe) {
    return el('button', { type: 'button', class: 'btn-icone ' + (classe || ''), 'aria-label': dica, 'data-dica': dica, onclick }, icone(nomeIcone, 17));
  }

  /** Botão com ícone e texto. */
  function botao(nomeIcone, texto, onclick, classe, tipo) {
    return el('button', { type: tipo || 'button', class: classe || '', onclick }, icone(nomeIcone, 16), texto);
  }

  function vazio(texto, nomeIcone, detalhe) {
    return el('div', { class: 'vazio-ui' }, el('span', { class: 'vazio-ui-icone' }, icone(nomeIcone || 'caixa', 22)),
      el('strong', {}, texto || 'Nenhum registro encontrado'), detalhe ? el('span', {}, detalhe) : '');
  }

  /** Cartão de seção: título, contagem opcional, ações à direita. */
  function cartao(titulo, conteudo, opcoes) {
    opcoes = opcoes || {};
    return el('section', { class: 'cartao-ui ' + (opcoes.classe || ''), id: opcoes.id },
      el('header', { class: 'cartao-ui-cab' },
        el('div', { class: 'cartao-ui-titulo' }, opcoes.icone ? el('span', { class: 'cartao-ui-ico' }, icone(opcoes.icone, 17)) : '',
          el('h2', {}, titulo), opcoes.contagem === undefined ? '' : el('span', { class: 'contagem-ui' }, fmt(opcoes.contagem))),
        opcoes.acoes ? el('div', { class: 'cartao-ui-acoes' }, opcoes.acoes) : ''),
      el('div', { class: 'cartao-ui-corpo' }, conteudo));
  }

  /** Indicador (KPI). acao: função (vira botão), texto (vira link) ou vazio (só exibição). */
  function kpi(titulo, valor, nomeIcone, cor, apoio, acao) {
    const tag = typeof acao === 'string' ? 'a' : (acao ? 'button' : 'article');
    const attrs = { class: 'kpi-ui kpi-' + (cor || 'verde') };
    if (tag === 'a') attrs.href = acao;
    if (tag === 'button') { attrs.type = 'button'; attrs.onclick = acao; }
    const v = valor === null || valor === undefined || valor === '' ? '—' : (typeof valor === 'number' ? fmt(valor) : String(valor));
    if (tag !== 'article') attrs['aria-label'] = titulo + ': ' + v;
    return el(tag, attrs,
      el('span', { class: 'kpi-ui-topo' }, el('span', { class: 'kpi-ui-icone' }, icone(nomeIcone, 17)), el('span', { class: 'kpi-ui-titulo' }, titulo)),
      el('strong', { class: 'kpi-ui-valor' }, v),
      apoio ? el('span', { class: 'kpi-ui-apoio' }, apoio) : '');
  }

  // ---------- Gráficos ----------
  /** Barras horizontais. itens: [{rotulo, valor, cor, onclick}] */
  function barras(itens, opcoes) {
    opcoes = opcoes || {};
    const dados = (itens || []).filter(i => Number(i.valor) > 0 || opcoes.mostrarZero);
    if (!dados.length) return vazio(opcoes.vazio || 'Sem dados para exibir', 'grafico');
    const maior = Math.max(1, ...dados.map(i => Number(i.valor) || 0));
    const total = dados.reduce((s, i) => s + (Number(i.valor) || 0), 0);
    return el('div', { class: 'g-barras' }, dados.map(i => {
      const v = Number(i.valor) || 0;
      const preenchido = el('span', { class: 'g-barra-valor g-' + (i.cor || 'verde') });
      preenchido.style.width = Math.max(v ? 2 : 0, v / maior * 100) + '%';
      const pct = total ? Math.round(v / total * 100) : 0;
      return el(i.onclick ? 'button' : 'div', { type: i.onclick ? 'button' : undefined, class: 'g-barra', onclick: i.onclick,
        'aria-label': i.onclick ? i.rotulo + ': ' + v : undefined },
        el('span', { class: 'g-barra-legenda' }, el('span', { class: 'g-barra-rotulo' }, i.rotulo || 'Não informado'),
          el('span', { class: 'g-barra-num' }, el('strong', {}, fmt(v)), el('small', {}, pct + '%'))),
        el('span', { class: 'g-barra-trilho' }, preenchido));
    }));
  }

  /** Rosca (SVG). segmentos: [{rotulo, valor, cor, onclick}] */
  function rosca(segmentos, opcoes) {
    opcoes = opcoes || {};
    const dados = (segmentos || []).filter(s => Number(s.valor) > 0);
    const total = dados.reduce((s, x) => s + Number(x.valor), 0);
    if (!total && !opcoes.mostrarVazio) return vazio(opcoes.vazio || 'Sem dados para exibir', 'grafico');
    const R = 52, C = 2 * Math.PI * R;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 140 140'); svg.setAttribute('class', 'g-rosca-svg'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', dados.map(s => s.rotulo + ': ' + s.valor).join('. ') || 'Sem dados');
    const arco = (classe, comp, desl) => {
      const c = document.createElementNS(NS, 'circle');
      [['cx', 70], ['cy', 70], ['r', R], ['fill', 'none'], ['stroke-width', 15], ['class', classe]].forEach(([k, v]) => c.setAttribute(k, String(v)));
      if (comp !== null) {
        c.setAttribute('stroke-dasharray', comp + ' ' + (C - comp));
        c.setAttribute('stroke-dashoffset', String(-desl));
        c.setAttribute('transform', 'rotate(-90 70 70)');
      }
      return c;
    };
    svg.append(arco('g-st-fundo', null, 0));
    let acum = 0;
    dados.forEach(s => {
      const comp = C * Number(s.valor) / total;
      const folga = dados.length > 1 ? Math.min(1.5, comp / 3) : 0;
      svg.append(arco('g-st-' + (s.cor || 'verde'), Math.max(0, comp - folga), acum));
      acum += comp;
    });
    const legenda = el('div', { class: 'g-rosca-legenda' }, (opcoes.todos || dados).map(s => {
      const v = Number(s.valor) || 0;
      return el(s.onclick ? 'button' : 'div', { type: s.onclick ? 'button' : undefined, class: 'g-leg', onclick: s.onclick },
        el('span', { class: 'g-ponto g-' + (s.cor || 'verde') }), el('span', { class: 'g-leg-rotulo' }, s.rotulo),
        el('strong', {}, fmt(v)), el('small', {}, total ? Math.round(v / total * 100) + '%' : '0%'));
    }));
    return el('div', { class: 'g-rosca' },
      el('div', { class: 'g-rosca-caixa' }, svg,
        el('div', { class: 'g-rosca-centro' }, el('strong', {}, fmt(total)), el('span', {}, opcoes.centro || 'total'))),
      legenda);
  }

  /** Colunas verticais. serie: [{chave, rotulo, valor}] */
  function colunas(serie, opcoes) {
    opcoes = opcoes || {};
    if (!serie.length || !serie.some(s => s.valor > 0)) return vazio(opcoes.vazio || 'Sem movimentações no período', 'grafico');
    const maior = Math.max(1, ...serie.map(s => s.valor));
    return el('div', { class: 'g-colunas' }, serie.map(s => {
      const barra = el('span', { class: 'g-coluna-barra' + (s.chave === opcoes.destaque ? ' destaque' : '') });
      barra.style.height = (s.valor ? Math.max(4, s.valor / maior * 100) : 0) + '%';
      return el(opcoes.onclick ? 'button' : 'div', { type: opcoes.onclick ? 'button' : undefined, class: 'g-coluna',
        onclick: opcoes.onclick ? () => opcoes.onclick(s) : undefined, 'aria-label': s.rotulo + ': ' + s.valor },
        el('span', { class: 'g-coluna-num' }, s.valor ? fmt(s.valor) : ''), el('span', { class: 'g-coluna-area' }, barra),
        el('span', { class: 'g-coluna-rotulo' }, s.rotulo));
    }));
  }

  // ---------- Dados de OS (cálculo sobre os registros reais) ----------
  /** Lê TODAS as páginas de uma rota paginada (o servidor continua paginando; aqui só se juntam as páginas). */
  async function buscarTodas(rota, dados, chave) {
    const base = Object.assign({}, dados || {});
    const r1 = await API.chamar(rota, Object.assign({}, base, { pagina: 1 }));
    const lista = (r1[chave] || []).slice();
    const paginas = Math.min(Number(r1.paginas) || 1, 60);
    if (paginas > 1) {
      const resto = await Promise.all(Array.from({ length: paginas - 1 }, (_, i) => API.chamar(rota, Object.assign({}, base, { pagina: i + 2 }))));
      resto.forEach(r => lista.push(...(r[chave] || [])));
    }
    const vistos = new Set();
    const unicos = lista.filter(x => { const id = x.id || JSON.stringify(x); if (vistos.has(id)) return false; vistos.add(id); return true; });
    return { lista: unicos, total: Number(r1.encontrados) || unicos.length };
  }

  function estatisticasOS(lista) {
    const e = { total: lista.length, op: {}, doc: {}, mod: {}, mes: {} };
    const c = (o, k) => { o[k] = (o[k] || 0) + 1; };
    lista.forEach(o => {
      c(e.op, o.operacional || '');
      c(e.doc, o.documental || '');
      c(e.mod, o.modalidade || 'Não informada');
      if (/^\d{4}-\d{2}/.test(o.data || '')) c(e.mes, o.data.slice(0, 7));
    });
    return e;
  }

  const somaMes = (am, d) => { let a = Number(am.slice(0, 4)), m = Number(am.slice(5, 7)) + d; while (m < 1) { m += 12; a--; } while (m > 12) { m -= 12; a++; } return a + '-' + p2(m); };
  /** Série dos últimos 12 meses com movimentações (janela termina no mês atual ou no último mês com OS). */
  function serieMensal(porMes, hoje, n) {
    n = n || 12;
    const atual = hoje.slice(0, 7);
    const meses = Object.keys(porMes).sort();
    const ultimo = meses[meses.length - 1];
    let fim = atual;
    if (ultimo && ultimo > atual) fim = ultimo;
    else if (ultimo && ultimo < somaMes(atual, -(n - 1))) fim = ultimo;
    return Array.from({ length: n }, (_, i) => {
      const k = somaMes(fim, i - (n - 1));
      return { chave: k, rotulo: MESES_CURTOS[Number(k.slice(5)) - 1] + '/' + k.slice(2, 4), valor: porMes[k] || 0 };
    });
  }

  // ---------- Paginação ----------
  const TAMANHOS = [10, 15, 20, 50];
  function tamanhoSalvo(chave) {
    try { const v = Number(localStorage.getItem('fnsp_tam_' + chave)); return TAMANHOS.includes(v) ? v : 10; } catch (e) { return 10; }
  }
  function salvarTamanho(chave, v) { try { localStorage.setItem('fnsp_tam_' + chave, String(v)); } catch (e) { /* sem armazenamento */ } }

  /** cfg: { total, pagina, tamanho, nome (plural), ir(p), mudarTamanho(t) } */
  function paginacao(cfg) {
    const paginas = Math.max(1, Math.ceil(cfg.total / cfg.tamanho));
    const pg = Math.min(Math.max(1, cfg.pagina), paginas);
    const ini = cfg.total ? (pg - 1) * cfg.tamanho + 1 : 0;
    const fim = Math.min(cfg.total, pg * cfg.tamanho);
    const tam = el('select', { 'aria-label': 'Itens por página' }, TAMANHOS.map(t => el('option', { value: t }, String(t))));
    tam.value = String(cfg.tamanho);
    tam.addEventListener('change', () => cfg.mudarTamanho(Number(tam.value)));
    const numeros = [];
    const alvo = new Set([1, paginas, pg - 1, pg, pg + 1].filter(p => p >= 1 && p <= paginas));
    let ultimo = 0;
    [...alvo].sort((a, b) => a - b).forEach(p => {
      if (p - ultimo > 1) numeros.push(el('span', { class: 'pag-reticencias', 'aria-hidden': 'true' }, '…'));
      numeros.push(el('button', { type: 'button', class: 'pag-num' + (p === pg ? ' atual' : ''), 'aria-current': p === pg ? 'page' : false,
        'aria-label': 'Página ' + p, onclick: () => cfg.ir(p) }, String(p)));
      ultimo = p;
    });
    return el('nav', { class: 'paginacao-ui', 'aria-label': 'Paginação' },
      el('span', { class: 'pag-info' }, cfg.total ? 'Exibindo ' + ini + '–' + fim + ' de ' + fmt(cfg.total) + ' ' + cfg.nome : 'Nenhum registro'),
      el('label', { class: 'pag-tamanho' }, el('span', {}, 'Por página'), tam),
      el('div', { class: 'pag-botoes' },
        botaoIcone('left', 'Página anterior', () => cfg.ir(pg - 1), 'pag-seta'),
        numeros,
        botaoIcone('right', 'Próxima página', () => cfg.ir(pg + 1), 'pag-seta')));
  }
  // Desabilita setas nas pontas (feito depois de criar para manter a assinatura simples)
  function paginacaoPronta(cfg) {
    const n = paginacao(cfg);
    const paginas = Math.max(1, Math.ceil(cfg.total / cfg.tamanho));
    const setas = n.querySelectorAll('.pag-seta');
    if (cfg.pagina <= 1) setas[0].disabled = true;
    if (cfg.pagina >= paginas) setas[1].disabled = true;
    return n;
  }

  // ---------- Calendário ----------
  /** Barra de navegação: mês anterior/próximo, seletores de mês e ano, "Hoje". ir(ano, mes) recebe valores já normalizados. */
  function navCalendario(cfg) {
    const hoje = APP.hojeISO(), anoHoje = Number(hoje.slice(0, 4)), mesHoje = Number(hoje.slice(5, 7));
    const ir = (a, m) => { if (m < 1) { m = 12; a--; } if (m > 12) { m = 1; a++; } cfg.ir(a, m); };
    const selMes = el('select', { 'aria-label': 'Mês' }, MESES.map((m, i) => el('option', { value: i + 1 }, m)));
    selMes.value = String(cfg.mes);
    const anos = [];
    for (let a = Math.min(cfg.ano, anoHoje) - 4; a <= Math.max(cfg.ano, anoHoje) + 3; a++) anos.push(a);
    const selAno = el('select', { 'aria-label': 'Ano' }, anos.map(a => el('option', { value: a }, String(a))));
    selAno.value = String(cfg.ano);
    const mudar = () => ir(Number(selAno.value), Number(selMes.value));
    selMes.addEventListener('change', mudar); selAno.addEventListener('change', mudar);
    const ehHoje = cfg.ano === anoHoje && cfg.mes === mesHoje;
    return el('div', { class: 'cal-barra' },
      el('div', { class: 'cal-barra-mes' },
        botaoIcone('left', 'Mês anterior', () => ir(cfg.ano, cfg.mes - 1), 'secundario'),
        el('h3', { class: 'cal-barra-titulo' }, MESES[cfg.mes - 1] + ' ', el('span', {}, String(cfg.ano))),
        botaoIcone('right', 'Próximo mês', () => ir(cfg.ano, cfg.mes + 1), 'secundario')),
      el('div', { class: 'cal-barra-controles' }, selMes, selAno,
        el('button', { type: 'button', class: 'secundario', disabled: ehHoje, onclick: () => ir(anoHoje, mesHoje) }, 'Hoje'),
        cfg.extras || []));
  }

  /**
   * Grade do mês. cfg: { ano, mes, hoje, eventos(iso) → [], marcador(e) → nó, max, rotulo(n) → texto, aoClicar(iso, evs), nomeItem }
   */
  function calendario(cfg) {
    const total = new Date(Date.UTC(cfg.ano, cfg.mes, 0)).getUTCDate();
    const prim = new Date(Date.UTC(cfg.ano, cfg.mes - 1, 1)).getUTCDay();
    const max = cfg.max || 3;
    const celulas = SEMANA.map((s, i) => el('div', { class: 'cal-sem' + (i === 0 || i === 6 ? ' fds' : ''), 'aria-hidden': 'true' }, s));
    for (let i = 0; i < prim; i++) celulas.push(el('div', { class: 'cal-dia fora', 'aria-hidden': 'true' }));
    for (let d = 1; d <= total; d++) {
      const iso = cfg.ano + '-' + p2(cfg.mes) + '-' + p2(d);
      const evs = cfg.eventos(iso);
      const fds = [0, 6].includes((prim + d - 1) % 7);
      celulas.push(el('button', {
        type: 'button',
        class: 'cal-dia' + (iso === cfg.hoje ? ' hoje' : '') + (evs.length ? ' com-evento' : '') + (fds ? ' fds' : '') + (iso < cfg.hoje ? ' passado' : ''),
        onclick: () => cfg.aoClicar(iso, evs),
        'aria-label': d + ' de ' + MESES[cfg.mes - 1] + (iso === cfg.hoje ? ' (hoje)' : '') + ', ' + evs.length + ' ' + (cfg.nomeItem || 'registro(s)')
      },
      el('span', { class: 'cal-dia-topo' }, el('span', { class: 'cal-num' }, String(d)),
        evs.length ? el('span', { class: 'cal-qtd' }, cfg.rotulo ? cfg.rotulo(evs.length) : String(evs.length)) : ''),
      el('span', { class: 'cal-itens' }, evs.slice(0, max).map(cfg.marcador),
        evs.length > max ? el('span', { class: 'cal-mais' }, '+' + (evs.length - max) + ' mais') : '')));
    }
    while (celulas.length % 7) celulas.push(el('div', { class: 'cal-dia fora', 'aria-hidden': 'true' }));
    return el('div', { class: 'cal-grade' }, celulas);
  }

  window.UI = { MESES, SEMANA, ICONES, fmt, icone, botaoIcone, botao, vazio, cartao, kpi, barras, rosca, colunas,
    buscarTodas, estatisticasOS, serieMensal, TAMANHOS, tamanhoSalvo, salvarTamanho, paginacao: paginacaoPronta, navCalendario, calendario };
})();
