// Utilitários de tela e moldura comum. Dados do servidor sempre entram via textContent.
(function () {
  'use strict';
  const $ = s => document.querySelector(s);

  // Folha de estilo do menu sanduíche / mobile (carregada depois do style.css, para poder sobrescrevê-lo).
  // O shell institucional (menu/cabeçalho) entra antes do menu-mobile para este poder sobrescrevê-lo.
  ['shell-institucional.css', 'menu-mobile.css?v=1'].forEach(href => {
    if (document.querySelector('link[href^="' + href.split('?')[0] + '"]')) return;
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = href;
    document.head.append(l);
  });

  /** el('div', {class:'x', onclick: fn}, filho1, 'texto') */
  function el(tag, attrs, ...filhos) {
    const n = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v === undefined || v === null || v === false) return;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'value') n.value = v;
      else n.setAttribute(k, v === true ? '' : v);
    });
    filhos.flat().forEach(f => { if (f !== null && f !== undefined && f !== false) n.append(f.nodeType ? f : String(f)); });
    return n;
  }

  const ROTULOS = {
    'SITUACAO': 'Situação', 'CARGO': 'Cargo', 'ORGAO': 'Órgão', 'UF': 'UF', 'NOME': 'Nome', 'CIM': 'CIM', 'CPF': 'CPF',
    'TELEFONE': 'Telefone', 'CNH': 'CNH', 'VALIDADE CNH': 'Validade CNH', 'PROMOCAO': 'Promoção', 'FALTA': 'Falta',
    'EMPREGO': 'Emprego', 'FUNCAO': 'Função', 'PELOTAO_1': 'Pelotão (1ª coluna)', 'SUB-BASE': 'Sub-base',
    'BATALHÃO': 'Batalhão', 'COMPANHIA': 'Companhia', 'PELOTAO_2': 'Pelotão (2ª coluna)', 'EQUIPE': 'Equipe',
    'CIDADE': 'Cidade', 'CHEGADA': 'Chegada', 'OBSERVACOES': 'Observações'
  };
  const CAMPOS = Object.keys(ROTULOS);
  const DATAS = ['VALIDADE CNH', 'CHEGADA'];
  const dataBR = v => String(v || '').replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1');
  const exibir = (campo, v) => DATAS.includes(campo) ? dataBR(v) : String(v || '');
  const p2 = n => String(n).padStart(2, '0');
  const hojeISO = () => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  const slug = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const selo = s => el('span', { class: 'selo s-' + slug(s) }, s);
  const campo = (rotulo, ctl, largo) => el('label', { class: largo ? 'largo' : '' }, rotulo, ctl);

  /** tabela(['Col'], [[celula, ...], ...], 'texto vazio'). Célula = texto, nó ou lista de nós. */
  function tabela(cabs, linhas, vazio) {
    return el('div', { class: 'rolagem' }, el('table', { class: 'tabela-cartao' },
      el('thead', {}, el('tr', {}, cabs.map(c => el('th', {}, c)))),
      el('tbody', {}, linhas.length ? linhas.map(l => el('tr', {}, l.map((c, i) => el('td', { 'data-label': cabs[i] }, c))))
        : el('tr', {}, el('td', { colspan: cabs.length }, vazio || 'Nenhum registro.')))));
  }

  function avisar(texto, tipo) {
    let area = $('#avisos');
    if (!area) { area = el('div', { id: 'avisos', 'aria-live': 'polite' }); document.body.append(area); }
    const n = el('div', { class: 'aviso ' + (tipo || 'ok') }, texto);
    area.append(n);
    setTimeout(() => n.remove(), tipo === 'erro' ? 9000 : 5000);
  }

  let pendentes = 0;
  function carregando(liga) {
    pendentes = Math.max(0, pendentes + (liga ? 1 : -1));
    document.body.classList.toggle('carregando', pendentes > 0);
  }

  /** Executa uma ação assíncrona com indicador, bloqueio do botão e tratamento de erro. */
  async function executar(fn, botao) {
    carregando(true); if (botao) botao.disabled = true;
    try { return await fn(); }
    catch (e) { avisar(e.message, 'erro'); }
    finally { carregando(false); if (botao) botao.disabled = false; }
  }

  function modal(titulo, conteudo, acoes) {
    const d = el('dialog', {},
      el('h2', {}, titulo), conteudo,
      el('div', { class: 'acoes' }, el('button', { type: 'button', class: 'secundario', onclick: () => d.close() }, 'Fechar'), acoes || []));
    d.addEventListener('close', () => d.remove());
    document.body.append(d); d.showModal();
    return d;
  }

  /** Carrega um script sob demanda (ex.: ExcelJS, ~900 KB) só quando for usado. */
  const carregados = {};
  function carregarScript(src) {
    return carregados[src] = carregados[src] || new Promise((ok, erro) => {
      const n = document.createElement('script');
      n.src = src; n.onload = ok; n.onerror = () => { delete carregados[src]; erro(new Error('Falha ao carregar ' + src)); };
      document.head.append(n);
    });
  }

  // ---------- Ícones padronizados (Lucide embutidos: a CSP não permite scripts/imagens externas) ----------
  // Os textos abaixo são fixos, escritos aqui; nenhum dado do servidor entra neles.
  const NS = 'http://www.w3.org/2000/svg';
  const ICONES = {
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    userMinus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="22" x2="16" y1="11" y2="11"/>',
    userCheck: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/>',
    userPlus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/>',
    gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    scale: '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
    calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
    calendarioRelogio: '<path d="M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h5"/><path d="M17.5 17.5 16 16.3V14"/><circle cx="16" cy="16" r="6"/>',
    esq: '<path d="m15 18-6-6 6-6"/>',
    dir: '<path d="m9 18 6-6-6-6"/>',
    duploEsq: '<path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/>',
    duploDir: '<path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/>',
    baixo: '<path d="m6 9 6 6 6-6"/>',
    cima: '<path d="m18 15-6-6-6 6"/>',
    dash: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    alerta: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    prancheta: '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
    checkLista: '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    arquivo: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    relogio: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    andamento: '<path d="M12 2v4"/><path d="m16.2 7.8 2.9-2.9"/><path d="M18 12h4"/><path d="m16.2 16.2 2.9 2.9"/><path d="M12 18v4"/><path d="m4.9 19.1 2.9-2.9"/><path d="M2 12h4"/><path d="m4.9 4.9 2.9 2.9"/>',
    ok: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    olho: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    lapis: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
    filtro: '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
    ajustes: '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
    fechar: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    caixa: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    pino: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    seta: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    clipe: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    maisCirculo: '<circle cx="12" cy="12" r="10"/><path d="M8 12h8"/><path d="M12 8v8"/>',
    historico: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
    grafico: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
    enviar: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>',
    camadas: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
    bandeira: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" x2="4" y1="22" y2="15"/>',
    ordenar: '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>'
  };
  function icone(nome, tamanho) {
    const s = document.createElementNS(NS, 'svg');
    [['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '2'],
      ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true'], ['focusable', 'false'],
      ['width', String(tamanho || 18)], ['height', String(tamanho || 18)]]
      .forEach(([k, v]) => s.setAttribute(k, v));
    s.innerHTML = ICONES[nome] || '';
    return s;
  }

  /** Cartão de alerta operacional (usado no painel principal e no módulo de OS). linkOS = nó com o número da OS. */
  function cartaoAlerta(i, linkOS) {
    const cor = i.cor || 'cinza';
    const rota = [i.origem, i.destino].filter(Boolean).join(' → ');
    const desc = String(i.descricao || '');
    return el('article', { class: 'os-alerta cor-' + cor },
      el('div', { class: 'os-alerta-topo' },
        el('span', { class: 'selo cor-' + cor }, i.situacao),
        el('span', { class: 'os-alerta-os' }, 'OS ', linkOS)),
      el('strong', { class: 'os-alerta-tit' }, [i.operacao, i.tipo].filter(Boolean).join(' · ') || '—'),
      el('p', { class: 'os-alerta-desc' }, desc ? (desc.length > 140 ? desc.slice(0, 139) + '…' : desc) : '—'),
      el('div', { class: 'os-alerta-rodape' },
        i.missao ? el('span', {}, icone('bandeira', 13), i.missao) : '',
        rota ? el('span', {}, icone('pino', 13), rota) : '',
        i.data ? el('span', {}, icone('calendar', 13), dataBR(i.data)) : '',
        i.responsavel ? el('span', {}, icone('users', 13), i.responsavel) : '',
        i.prazo ? el('span', {}, icone('relogio', 13), 'Prazo ' + dataBR(i.prazo)) : ''));
  }

  // ---------- Componentes compartilhados (paginação, estado vazio, gráficos) ----------
  /** Estado vazio agradável: ícone + título + texto. */
  function estadoVazio(nomeIcone, titulo, texto) {
    return el('div', { class: 'estado-vazio-card' },
      el('span', { class: 'estado-vazio-icone' }, icone(nomeIcone || 'caixa', 26)),
      el('strong', {}, titulo || 'Nenhum registro encontrado'),
      texto ? el('p', {}, texto) : '');
  }

  /**
   * Paginador: "Exibindo a–b de N", botões de página e seletor de itens por página.
   * opcoes: { total, pagina, porPagina, tamanhos:[10,15,20,50], rotulo, aoPagina(n), aoTamanho(n) }
   */
  function paginador(o) {
    const total = o.total || 0, por = o.porPagina || 10;
    const paginas = Math.max(1, Math.ceil(total / por));
    const pag = Math.min(Math.max(1, o.pagina || 1), paginas);
    const de = total ? (pag - 1) * por + 1 : 0, ate = Math.min(total, pag * por);
    const botao = (rotuloAria, ic, alvo, desativado) => el('button', { type: 'button', class: 'pg-btn', title: rotuloAria,
      'aria-label': rotuloAria, disabled: desativado, onclick: () => o.aoPagina(alvo) }, icone(ic, 16));
    const numeros = [];
    const janela = new Set([1, paginas, pag - 1, pag, pag + 1]);
    if (paginas <= 7) for (let i = 1; i <= paginas; i++) janela.add(i);
    let anterior = 0;
    [...janela].filter(n => n >= 1 && n <= paginas).sort((a, b) => a - b).forEach(n => {
      if (anterior && n - anterior > 1) numeros.push(el('span', { class: 'pg-reticencias', 'aria-hidden': 'true' }, '…'));
      numeros.push(el('button', { type: 'button', class: 'pg-num' + (n === pag ? ' atual' : ''), 'aria-label': 'Página ' + n,
        'aria-current': n === pag ? 'page' : false, onclick: () => o.aoPagina(n) }, String(n)));
      anterior = n;
    });
    const seletor = el('select', { 'aria-label': 'Registros por página', onchange: ev => o.aoTamanho(Number(ev.target.value)) },
      (o.tamanhos || [10, 15, 20, 50]).map(t => el('option', { value: t }, String(t))));
    seletor.value = String(por);
    return el('nav', { class: 'paginador', 'aria-label': 'Paginação' },
      el('span', { class: 'pg-info' }, total
        ? 'Exibindo ' + de + '–' + ate + ' de ' + total + ' ' + (o.rotulo || 'registros')
        : 'Nenhum registro encontrado'),
      paginas > 1 ? el('div', { class: 'pg-botoes' },
        botao('Primeira página', 'duploEsq', 1, pag <= 1), botao('Página anterior', 'esq', pag - 1, pag <= 1),
        numeros,
        botao('Próxima página', 'dir', pag + 1, pag >= paginas), botao('Última página', 'duploDir', paginas, pag >= paginas)) : '',
      el('label', { class: 'pg-tamanho' }, 'Por página', seletor));
  }

  /** Barras horizontais. dados: [{rotulo, valor, cor?, href?}]. Largura aplicada por CSSOM (compatível com a CSP). */
  function graficoBarras(dados, textoVazio) {
    const lista = (dados || []).filter(d => d.valor > 0);
    if (!lista.length) return estadoVazio('grafico', 'Sem dados para exibir', textoVazio);
    const maior = Math.max(1, ...lista.map(d => d.valor));
    return el('div', { class: 'grafico-barras' }, lista.map(d => {
      const preench = el('span', { class: 'barra-preench cor-' + (d.cor || 'verde') });
      preench.style.width = Math.max(3, d.valor / maior * 100) + '%';
      const linha = el(d.onclick ? 'button' : 'div', { class: 'barra-linha', type: d.onclick ? 'button' : false, onclick: d.onclick || false },
        el('span', { class: 'barra-rotulo', title: d.rotulo }, d.rotulo),
        el('span', { class: 'barra-trilho' }, preench),
        el('strong', { class: 'barra-valor' }, String(d.valor)));
      return linha;
    }));
  }

  /** Linha/área simples em SVG. pontos: [{rotulo, valor}]. */
  function graficoEvolucao(pontos, textoVazio) {
    if (!pontos || !pontos.length || pontos.every(p => !p.valor)) return estadoVazio('grafico', 'Sem dados para exibir', textoVazio);
    const L = 420, A = 170, mE = 28, mD = 10, mT = 14, mB = 28;
    const maior = Math.max(1, ...pontos.map(p => p.valor));
    const x = i => pontos.length === 1 ? L / 2 : mE + i * (L - mE - mD) / (pontos.length - 1);
    const y = v => mT + (A - mT - mB) * (1 - v / maior);
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + L + ' ' + A); svg.setAttribute('class', 'grafico-linha-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Evolução: ' + pontos.map(p => p.rotulo + ' ' + p.valor).join(', '));
    const add = (tag, attrs, texto) => {
      const n = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, String(v)));
      if (texto !== undefined) n.textContent = texto;
      svg.append(n); return n;
    };
    [0, .5, 1].forEach(f => {
      const yy = y(maior * f);
      add('line', { x1: mE, x2: L - mD, y1: yy, y2: yy, class: 'g-grade' });
      add('text', { x: mE - 6, y: yy + 3, class: 'g-eixo', 'text-anchor': 'end' }, String(Math.round(maior * f)));
    });
    const pts = pontos.map((p, i) => [x(i), y(p.valor)]);
    add('polygon', { class: 'g-area', points: [[pts[0][0], y(0)]].concat(pts, [[pts[pts.length - 1][0], y(0)]]).map(q => q.join(',')).join(' ') });
    add('polyline', { class: 'g-linha', fill: 'none', points: pts.map(q => q.join(',')).join(' ') });
    pontos.forEach((p, i) => {
      const c = add('circle', { class: 'g-ponto', cx: pts[i][0], cy: pts[i][1], r: 3.6 });
      const t = document.createElementNS(NS, 'title'); t.textContent = p.rotulo + ': ' + p.valor; c.append(t);
      add('text', { x: pts[i][0], y: A - 9, class: 'g-eixo', 'text-anchor': pontos.length === 1 ? 'middle' : (i === 0 ? 'start' : (i === pontos.length - 1 ? 'end' : 'middle')) }, p.rotulo);
    });
    return el('div', { class: 'grafico-evolucao' }, svg);
  }

  /** Busca TODAS as páginas de os.listar (o servidor pagina com tamanho fixo); a paginação visual é feita na tela. */
  async function listarTodasOS(filtros, ordem) {
    const todas = [];
    let pagina = 1, paginas = 1;
    do {
      const r = await API.chamar('os.listar', { filtros: filtros || {}, pagina, ordem: ordem || 'data_desc' });
      (r.ordens || []).forEach(o => todas.push(o));
      paginas = r.paginas || 1;
      pagina = (r.pagina || pagina) + 1;
    } while (pagina <= paginas && pagina <= 100);
    return todas;
  }

  /** Menu sanduíche (telas ≤ 900px): botão na barra superior, gaveta lateral e fundo escuro. */
  function menuSanduiche() {
    const botao = el('button', { type: 'button', class: 'menu-sanduiche', 'aria-label': 'Abrir menu',
      'aria-expanded': 'false', 'aria-controls': 'lateral' }, el('span', { class: 'barra' }), el('span', { class: 'barra' }), el('span', { class: 'barra' }));
    const fechar = el('button', { type: 'button', class: 'menu-fechar', 'aria-label': 'Fechar menu' }, '×');
    const fundo = el('div', { class: 'menu-fundo' });
    const abrir = v => {
      document.body.classList.toggle('menu-aberto', v);
      botao.setAttribute('aria-expanded', String(v));
      botao.setAttribute('aria-label', v ? 'Fechar menu' : 'Abrir menu');
    };
    botao.addEventListener('click', () => abrir(!document.body.classList.contains('menu-aberto')));
    fechar.addEventListener('click', () => { abrir(false); botao.focus(); });
    fundo.addEventListener('click', () => abrir(false));
    $('#lateral').addEventListener('click', ev => { if (ev.target.closest('a')) abrir(false); });
    document.addEventListener('keydown', ev => { if (ev.key === 'Escape') abrir(false); });
    window.matchMedia('(min-width: 901px)').addEventListener('change', ev => { if (ev.matches) abrir(false); });
    document.body.append(fundo);
    return { botao, fechar };
  }

  // arquivo, rótulo, permissões (basta uma)
  const MENU = [
    ['painel.html', 'Painel', 'dashboard.ver'],
    ['dispensas.html', 'Dispensas', 'dispensas.ver'],
    ['apresentacoes.html', 'Apresentações', 'dispensas.ver'],
    ['ordens.html', 'Ordens de Serviço', 'os.ver'],
    ['efetivo.html', 'Efetivo', 'efetivo.ver'],
    ['importacao.html', 'Importar efetivo', 'efetivo.importar'],
    ['relatorios.html', 'Relatórios', 'relatorios.ver'],
    ['regras.html', 'Regras', 'efetivo.ver'],
    ['missoes.html', 'Missões', 'missoes.ver'],
    ['usuarios.html', 'Usuários', 'usuarios.ver'],
    ['sistema.html', 'Sistema', 'backup.executar', 'sistema.administrar', 'reset.executar']
  ];

  // Categoria de cada item do menu (só apresentação)
  const GRUPOS = {
    'painel.html': 'Visão geral',
    'dispensas.html': 'Operação', 'apresentacoes.html': 'Operação', 'ordens.html': 'Operação', 'efetivo.html': 'Operação',
    'importacao.html': 'Operação', 'relatorios.html': 'Operação',
    'regras.html': 'Administração', 'missoes.html': 'Administração', 'usuarios.html': 'Administração', 'sistema.html': 'Administração'
  };
  function itensDoMenu(pagina, pode) {
    let grupo = '';
    const itens = [];
    MENU.filter(m => m.slice(2).some(pode)).forEach(m => {
      const g = GRUPOS[m[0]];
      if (g && g !== grupo) { grupo = g; itens.push(el('span', { class: 'menu-grupo' }, g)); }
      itens.push(el('a', { href: m[0], class: pagina === m[0] ? 'atual' : '', 'aria-current': pagina === m[0] ? 'page' : false }, m[1]));
    });
    return itens;
  }

  /**
   * Moldura das páginas internas. Chama aoIniciar({usuario, pode, ativa, missoes, missao}).
   * opcoes.semMissao = true: a página funciona mesmo sem missão cadastrada.
   */
  async function iniciarPagina(pagina, aoIniciar, opcoes) {
    opcoes = opcoes || {};
    if (!API.sessao.token) { location.href = 'login.html'; return; }
    await executar(async () => {
      const [{ usuario }, { missoes }] = await Promise.all([API.chamar('auth.sessao'), API.chamar('missoes.listar')]);
      if (usuario.trocarSenha) { location.href = 'login.html?trocar=1'; return; }
      const pode = p => usuario.permissoes.includes(p);
      if (!missoes.some(m => m.idMissao === API.sessao.missao)) {
        API.sessao.missao = (missoes.find(m => m.status === 'ATIVA') || missoes[0] || {}).idMissao || '';
      }
      const seletor = el('select', { id: 'missao', 'aria-label': 'Missão' },
        missoes.map(m => el('option', { value: m.idMissao }, m.nome + (m.status === 'ATIVA' ? '' : ' (encerrada)'))));
      seletor.value = API.sessao.missao;
      seletor.addEventListener('change', () => {
        const nome = seletor.selectedOptions[0].textContent;
        if (!confirm('Trocar para a missão "' + nome + '"?')) { seletor.value = API.sessao.missao; return; }
        API.sessao.missao = seletor.value; location.reload();
      });
      const menu = menuSanduiche();
      $('#lateral').replaceChildren(
        menu.fechar,
        el('strong', {}, 'FNSP · Dispensas'),
        ...itensDoMenu(pagina, pode));
      $('#topo').replaceChildren(
        menu.botao,
        el('span', { class: 'topo-marca' }, 'FNSP · Dispensas'),
        el('label', {}, 'Missão ', seletor),
        el('span', { class: 'usuario', title: usuario.nome + ' · ' + usuario.perfil },
          el('span', { class: 'usuario-nome' }, usuario.nome), el('span', { class: 'usuario-perfil' }, usuario.perfil)),
        el('a', { href: 'login.html?trocar=1', class: 'alterar-senha' }, 'Alterar senha'),
        el('button', { class: 'secundario sair', onclick: async () => {
          try { await API.chamar('auth.logout'); } catch (e) {}
          API.sessao.limpar(); location.href = 'login.html';
        } }, 'Sair'));
      if (!API.sessao.missao && !opcoes.semMissao) {
        avisar('Nenhuma missão cadastrada. Crie a primeira em "Missões".', 'erro'); return;
      }
      const missao = missoes.find(m => m.idMissao === API.sessao.missao) || null;
      await aoIniciar({ usuario, pode, ativa: !!missao && missao.status === 'ATIVA', missoes, missao });
    });
  }

  window.APP = { $, el, ROTULOS, CAMPOS, DATAS, dataBR, exibir, hojeISO, selo, campo, tabela, avisar, executar, modal, iniciarPagina, carregarScript, icone, ICONES, cartaoAlerta, estadoVazio, paginador, graficoBarras, graficoEvolucao, listarTodasOS };
})();
