// Utilitários de tela e moldura comum. Dados do servidor sempre entram via textContent.
(function () {
  'use strict';
  const $ = s => document.querySelector(s);

  // Folha de estilo do menu sanduíche / mobile (carregada depois do style.css, para poder sobrescrevê-lo).
  // O shell institucional (menu/cabeçalho) entra antes do menu-mobile para este poder sobrescrevê-lo.
  ['shell-institucional.css?v=3', 'componentes.css?v=3', 'menu-mobile.css?v=3'].forEach(href => {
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
    ['comando.html', 'Comando', 'comando.ver'],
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
    'comando.html': 'Visão geral', 'painel.html': 'Visão geral',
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
      // Uma única chamada (app.iniciar) traz usuário + missões; antes eram duas (auth.sessao + missoes.listar).
      const ini = await API.chamar('app.iniciar');
      const usuario = ini.usuario;
      let missoes = ini.missoes || [];
      if (!missoes.length && !usuario.trocarSenha) {     // sem missões (ou perfil sem 'missoes.ver'): tenta o caminho antigo
        try { missoes = (await API.chamar('missoes.listar')).missoes || []; } catch (e) {}
      }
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
      // "Alterar senha" fica na tela de Usuários, na linha do próprio usuário (ver usuarios.js)
      $('#topo').replaceChildren(
        menu.botao,
        el('span', { class: 'topo-marca' }, 'FNSP · Dispensas'),
        el('label', {}, 'Missão ', seletor),
        el('span', { class: 'usuario', title: usuario.nome + ' · ' + usuario.perfil },
          el('span', { class: 'usuario-nome' }, usuario.nome), el('span', { class: 'usuario-perfil' }, usuario.perfil)),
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

  window.APP = { $, el, ROTULOS, CAMPOS, DATAS, dataBR, exibir, hojeISO, selo, campo, tabela, avisar, executar, modal, iniciarPagina, carregarScript };
})();
