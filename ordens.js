(function () {
  'use strict';
  const { $, el, campo, tabela, dataBR, hojeISO, avisar, executar, modal, iniciarPagina, carregarScript } = APP;
  const { icone, botaoIcone } = UI;
  const MESES = UI.MESES;
  const p2 = n => String(n).padStart(2, '0');
  const ANEXO_MAX = 3000000;

  // ---------- Apagar / mover OS (manutencao.js) ----------
  const selOS = new Set();                 // ids marcados na lista (vale entre páginas)
  let barraOS = null;
  const podeMoverOS = () => ctx.ativa && ctx.pode('os.movimentar');
  const podeApagarOS = () => ctx.ativa && ctx.pode('os.excluir');
  function opcoesManutOS() {
    const c = cache.cons;
    return {
      selecionados: [...selOS],
      filtros: filtroCons,
      encontrados: c ? c.lista.length : 0,
      operacoes: (opc && opc.operacoes) || [],
      depois: async () => {
        selOS.clear();
        try { opc = await API.chamar('os.opcoes'); } catch (e) { /* mantém as opções anteriores */ }
        await atualizar();
      }
    };
  }
  function sincronizarCaixasOS() {
    document.querySelectorAll('input[data-os-id]').forEach(c => {
      c.checked = selOS.has(c.dataset.osId);
      const it = c.closest('.os-item'); if (it) it.classList.toggle('selecionado', c.checked);
    });
    pintarBarraOS();
  }
  function pintarBarraOS() {
    if (!barraOS) return;
    if (!podeMoverOS() && !podeApagarOS()) { barraOS.hidden = true; return; }
    const n = selOS.size;
    barraOS.hidden = false;
    barraOS.classList.toggle('tem-selecao', n > 0);
    barraOS.replaceChildren(
      el('span', { class: 'manut-contagem' }, icone('checkLista', 16), n ? n + ' OS marcada(s)' : 'Marque OS na lista ou use a pesquisa'),
      cache.cons && cache.cons.lista.length ? el('button', { type: 'button', class: 'secundario', onclick: () => {
        cache.cons.lista.forEach(x => selOS.add(String(x.id))); sincronizarCaixasOS(); } }, 'Marcar todas do resultado (' + cache.cons.lista.length + ')') : '',
      n ? el('button', { type: 'button', class: 'secundario', onclick: () => { selOS.clear(); sincronizarCaixasOS(); } }, 'Limpar seleção') : '',
      el('span', { class: 'manut-espaco' }),
      podeMoverOS() && el('button', { type: 'button', class: 'secundario', onclick: () => executar(() => MANUT.moverOS(opcoesManutOS())) },
        icone('mover', 16), 'Mover para outra missão'),
      podeApagarOS() && el('button', { type: 'button', class: 'perigo', onclick: () => MANUT.apagarOS(opcoesManutOS()) },
        icone('lixeira', 16), 'Apagar'));
  }
  function caixaOS(o) {
    if (!podeMoverOS() && !podeApagarOS()) return '';
    const c = el('input', { type: 'checkbox', 'data-os-id': String(o.id), 'aria-label': 'Selecionar OS ' + o.numeroOs });
    c.checked = selOS.has(String(o.id));
    c.addEventListener('change', () => {
      if (c.checked) selOS.add(String(o.id)); else selOS.delete(String(o.id));
      const it = c.closest('.os-item'); if (it) it.classList.toggle('selecionado', c.checked);
      pintarBarraOS();
    });
    return el('label', { class: 'os-card-sel' }, c, 'Selecionar');
  }

  let ctx, opc = null, secao = 'painel', dlgOS = null;
  let filtroCons = {}, ordCons = { campo: 'data', dir: 'desc' };
  let filtroPend = { situacao: 'ABERTAS' };
  let filtroDoc = { documental: 'INCOMPLETA' };
  let calAno = 0, calMes = 0, calOperacao = '';
  let relUltimo = null;

  // ---------- Utilitários ----------
  const COR_OP = { FUTURA: 'azul', EM_ANDAMENTO: 'laranja', REALIZADA: 'verde', CANCELADA: 'cinza' };
  const COR_DOC = { COMPLETA: 'verde', RELATORIO_PENDENTE: 'laranja', DOCUMENTO_PENDENTE: 'laranja', EM_ANALISE: 'amarelo', NAO_APLICAVEL: 'cinza' };
  const COR_ADM = { SEM_PENDENCIAS: 'cinza', COM_PENDENCIA: 'laranja', AGUARDANDO_PROVIDENCIAS: 'amarelo', PENDENCIA_RESOLVIDA: 'verde' };
  const COR_REL = { NAO_INFORMADO: 'cinza', PENDENTE: 'laranja', INFORMADO: 'azul', ANEXADO: 'verde', NAO_APLICAVEL: 'cinza' };

  const rotulo = (tipo, chave) => ((opc && opc.rotulos ? opc.rotulos[tipo] : null) || {})[chave] || chave || '';
  const seloCor = (texto, cor) => el('span', { class: 'selo cor-' + (cor || 'cinza') }, texto);
  const seloOp = o => seloCor(rotulo('operacional', o.operacional), COR_OP[o.operacional]);
  const seloDoc = o => seloCor(rotulo('documental', o.documental), COR_DOC[o.documental]);
  const seloAdm = o => seloCor(rotulo('administrativa', o.administrativa), COR_ADM[o.administrativa]);
  const seloRel = o => seloCor(rotulo('relatorio', o.relatorioStatus), COR_REL[o.relatorioStatus]);
  const sn = v => v ? 'Sim' : 'Não';
  const dt = v => dataBR(v) || '—';
  const resumir = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const tab = (cabs, linhas, vazio) => el('div', { class: 'os-tabela' }, tabela(cabs, linhas, vazio));
  const sel = (name, pares, vazio) => el('select', { name }, el('option', { value: '' }, vazio || 'Todos'),
    pares.map(([v, t]) => el('option', { value: v }, t)));

  function lerForm(form) {
    const f = {};
    new FormData(form).forEach((v, k) => { if (String(v).trim()) f[k] = String(v).trim(); });
    return f;
  }
  function preencher(form, valores) {
    Object.keys(valores || {}).forEach(k => { if (form.elements[k]) form.elements[k].value = valores[k]; });
  }
  // Tamanho de página por lista (10, 15, 20 ou 50), lembrado neste navegador.
  const TAM = {};
  const tamanho = k => TAM[k] || (TAM[k] = UI.tamanhoSalvo('os_' + k));
  const cache = {};
  const limparCaches = () => Object.keys(cache).forEach(k => delete cache[k]);

  /** Busca todas as páginas do servidor uma única vez por conjunto de filtros; a paginação da tela é feita sobre esse resultado. */
  async function carregarLista(chave, rota, payload, chaveLista) {
    const k = JSON.stringify([rota, payload]);
    if (!cache[chave] || cache[chave].k !== k) cache[chave] = Object.assign({ k }, await UI.buscarTodas(rota, payload, chaveLista));
    return cache[chave];
  }

  /** Paginação na tela: mantém os filtros, mostra "Exibindo a–b de N" e permite 10/15/20/50 por página. */
  function paginador(chave, nome, desenhar) {
    const e = { pagina: 1, itens: [], alvo: el('div', { class: 'os-alvo' }) };
    e.mostrar = itens => {
      if (itens) e.itens = itens;
      const tam = tamanho(chave), total = e.itens.length, paginas = Math.max(1, Math.ceil(total / tam));
      e.pagina = Math.min(Math.max(1, e.pagina), paginas);
      e.alvo.replaceChildren(desenhar(e.itens.slice((e.pagina - 1) * tam, e.pagina * tam), e),
        UI.paginacao({ total, pagina: e.pagina, tamanho: tam, nome,
          ir: p => { e.pagina = p; e.mostrar(); e.alvo.scrollIntoView({ block: 'start' }); },
          mudarTamanho: t => { TAM[chave] = t; UI.salvarTamanho('os_' + chave, t); e.pagina = 1; e.mostrar(); } }));
    };
    return e;
  }

  /** Card de filtros: principais sempre visíveis, avançados recolhíveis e chips dos filtros ativos. */
  function cartaoFiltros(cfg) {
    const principais = el('div', { class: 'filtros-grade' }, cfg.principais);
    const temAv = cfg.avancados && cfg.avancados.length;
    const avancados = temAv ? el('div', { class: 'filtros-grade filtros-avancados', id: 'fa-' + cfg.id, hidden: true }, cfg.avancados) : null;
    const contagem = el('span', { class: 'filtros-contagem', hidden: true });
    const toggle = temAv
      ? el('button', { type: 'button', class: 'filtros-toggle', 'aria-expanded': 'false', 'aria-controls': 'fa-' + cfg.id },
        icone('filtro', 16), 'Filtros avançados', contagem, el('span', { class: 'chevron' }, icone('down', 16)))
      : el('span', {});
    const ativos = el('div', { class: 'filtros-ativos', 'aria-live': 'polite' });
    const form = el('form', { class: 'filtros-card os-no-print' }, principais, avancados || '',
      el('div', { class: 'filtros-acoes' }, toggle,
        el('div', { class: 'filtros-acoes-dir' },
          el('button', { type: 'reset', class: 'secundario' }, icone('x', 16), 'Limpar'),
          el('button', { type: 'submit' }, icone('search', 16), 'Pesquisar'))),
      ativos, cfg.extras || []);
    const nomesAv = avancados ? [...avancados.querySelectorAll('[name]')].map(n => n.name) : [];
    const abrir = v => { if (!avancados) return; avancados.hidden = !v; toggle.setAttribute('aria-expanded', String(v)); };
    if (avancados) toggle.addEventListener('click', () => abrir(avancados.hidden));
    const rotuloCampo = n => { const c = form.elements[n], l = c && c.closest && c.closest('label'); return l && l.firstChild ? l.firstChild.textContent.trim() : n; };
    const textoValor = (n, v) => {
      const c = form.elements[n];
      if (c && c.tagName === 'SELECT') { const o = [...c.options].find(x => x.value === v); return o ? o.textContent : v; }
      if (c && c.type === 'date') return dataBR(v);
      if (c && c.type === 'month') return v.slice(5) + '/' + v.slice(0, 4);
      return v;
    };
    function desenhar(v) {
      ativos.replaceChildren(...Object.keys(v).filter(k => form.elements[k]).map(k => el('span', { class: 'chip-filtro' },
        el('span', {}, rotuloCampo(k) + ': ', el('b', {}, textoValor(k, v[k]))),
        el('button', { type: 'button', class: 'chip-filtro-x', 'aria-label': 'Remover filtro ' + rotuloCampo(k),
          onclick: () => { form.elements[k].value = ''; form.requestSubmit(); } }, icone('x', 12)))));
      const n = nomesAv.filter(k => v[k]).length;
      contagem.textContent = String(n); contagem.hidden = !n;
      if (n && avancados.hidden) abrir(true);
    }
    preencher(form, cfg.valores);
    desenhar(Object.keys(cfg.valores || {}).reduce((o, k) => { if (cfg.valores[k]) o[k] = cfg.valores[k]; return o; }, {}));
    form.addEventListener('submit', ev => { ev.preventDefault(); const v = lerForm(form); desenhar(v); cfg.aoAplicar(v); });
    form.addEventListener('reset', () => setTimeout(() => { desenhar({}); cfg.aoLimpar(); }));
    return form;
  }

  /** Botões Limpar / Pesquisar para formulários simples. */
  const botoesFiltro = txt => el('div', { class: 'filtros-acoes' }, el('span', {}),
    el('div', { class: 'filtros-acoes-dir' }, el('button', { type: 'reset', class: 'secundario' }, icone('x', 16), 'Limpar'),
      el('button', { type: 'submit' }, icone('search', 16), txt || 'Pesquisar')));

  const cabSecao = (titulo, texto, acoes) => el('div', { class: 'os-sec-cab' },
    el('div', {}, el('h2', {}, titulo), texto ? el('p', {}, texto) : ''), acoes ? el('div', { class: 'botoes-linha' }, acoes) : '');

  function baixar(nome, conteudo, tipo) {
    const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    const a = document.createElement('a'); a.href = url; a.download = nome;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  const pode = p => ctx.ativa && ctx.pode(p);

  // ---------- Navegação entre seções ----------
  const SECOES = [
    ['painel', 'Painel de OS', () => ctx.pode('os.ver'), 'dash'],
    ['cadastrar', 'Cadastrar OS', () => pode('os.editar'), 'arquivoMais'],
    ['consulta', 'Consultar OS', () => ctx.pode('os.ver'), 'search'],
    ['pendencias', 'Controle de pendências', () => ctx.pode('os.ver'), 'alerta'],
    ['documentacao', 'Controle de documentação', () => ctx.pode('os.ver'), 'arquivoOk'],
    ['calendario', 'Calendário operacional', () => ctx.pode('os.ver'), 'calendar'],
    ['relatorios', 'Relatórios', () => ctx.pode('os.ver'), 'grafico'],
    ['historico', 'Histórico de alterações', () => ctx.pode('os.ver'), 'historico'],
    ['importar', 'Importar planilha', () => pode('os.importar'), 'upload']
  ];
  const SEC = {};

  function desenharAbas() {
    $('#os-abas').replaceChildren(...SECOES.filter(s => s[2]()).map(s =>
      el('button', { type: 'button', class: 'aba' + (s[0] === secao ? ' ativa' : ''), role: 'tab',
        'aria-selected': String(s[0] === secao), onclick: () => mostrar(s[0]) }, icone(s[3], 16), s[1])));
    const ativa = $('#os-abas .aba.ativa');
    if (ativa && ativa.scrollIntoView) ativa.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  async function mostrar(id) {
    secao = id;
    limparCaches();
    try { history.replaceState(null, '', '#secao=' + id); } catch (e) { /* sem histórico */ }
    desenharAbas();
    await executar(() => SEC[id]());
  }
  const atualizar = () => mostrar(secao);
  const irPara = (id, filtros) => {
    if (id === 'consulta') { filtroCons = filtros || {}; }
    if (id === 'pendencias') { filtroPend = Object.assign({ situacao: 'ABERTAS' }, filtros || {}); }
    if (id === 'documentacao') { filtroDoc = filtros || {}; }
    return mostrar(id);
  };
  const verOS = id => executar(() => abrirOS(id));
  const linkOS = (id, numero) => el('button', { type: 'button', class: 'link', onclick: () => verOS(id) }, numero);

  // ---------- Formulário da OS (cadastro e edição) ----------
  function montarForm(reg) {
    const uid = Math.random().toString(36).slice(2, 8);
    const lista = (id, valores) => el('datalist', { id: id + uid }, (valores || []).map(v => el('option', { value: v })));
    const operacao = opc.podeNovaOperacao
      ? el('input', { required: true, maxlength: 80, list: 'dlop' + uid, value: reg ? reg.operacao : (ctx.missao ? ctx.missao.nome : '') })
      : el('select', { required: true }, opc.operacoes.map(v => el('option', { value: v }, v)));
    if (!opc.podeNovaOperacao && reg) operacao.value = reg.operacao;
    const modalidade = el('select', { required: true }, opc.modalidades.map(v => el('option', { value: v }, v)));
    modalidade.value = reg ? reg.modalidade : opc.modalidades[0];
    const motivo = el('input', { maxlength: 120, list: 'dlmo' + uid, value: reg ? reg.motivo : '' });
    const origem = el('input', { required: true, maxlength: 80, list: 'dlci' + uid, value: reg ? reg.origem : '' });
    const destino = el('input', { required: true, maxlength: 80, list: 'dlci' + uid, value: reg ? reg.destino : '' });
    const data = el('input', { type: 'date', required: true, value: reg ? reg.data : '' });
    const numeroOs = el('input', { required: true, maxlength: 20, value: reg ? reg.numeroOs : '' });
    const sei = el('input', { maxlength: 40, inputmode: 'numeric', value: reg ? reg.sei : '' });
    const dias = el('input', { type: 'number', min: 1, max: 366, value: reg && reg.dias !== '' ? reg.dias : '' });
    const relStatus = el('select', {}, ['NAO_INFORMADO', 'PENDENTE', 'INFORMADO', 'NAO_APLICAVEL']
      .concat(reg && reg.relatorioStatus === 'ANEXADO' ? ['ANEXADO'] : [])
      .map(v => el('option', { value: v }, rotulo('relatorio', v))));
    relStatus.value = reg ? reg.relatorioStatus : 'NAO_INFORMADO';
    const relNum = el('input', { maxlength: 30, value: reg ? reg.relatorioNumero : '' });
    const relObrig = el('select', {}, el('option', { value: '' }, 'Conforme a modalidade'),
      el('option', { value: 'SIM' }, 'Sim, é obrigatório'), el('option', { value: 'NAO' }, 'Não é obrigatório'));
    relObrig.value = reg ? reg.relatorioObrigatorioConfig : '';
    const obs = el('textarea', { rows: 3, maxlength: 1000, value: reg ? reg.observacoes : '' });
    const form = el('form', { class: 'grade' },
      campo('Operação', operacao), campo('Modalidade', modalidade), campo('Motivo', motivo),
      campo('Cidade de origem', origem), campo('Cidade de destino', destino), campo('Data', data),
      campo('Nº da OS', numeroOs), campo('Nº SEI', sei), campo('Dias', dias),
      campo('Relatório de embarque', relStatus), campo('Nº / identificação do relatório', relNum),
      campo('Relatório obrigatório?', relObrig), campo('Observações', obs, true),
      lista('dlop', opc.operacoes), lista('dlmo', opc.motivos), lista('dlci', opc.cidades));
    return {
      form,
      dados: () => ({ operacao: operacao.value, modalidade: modalidade.value, motivo: motivo.value, origem: origem.value,
        destino: destino.value, data: data.value, numeroOs: numeroOs.value, sei: sei.value, dias: dias.value,
        relatorioStatus: relStatus.value, relatorioNumero: relNum.value, relatorioObrigatorio: relObrig.value, observacoes: obs.value })
    };
  }

  async function editarOS(id) {
    const r = await API.chamar('os.obter', { id });
    const o = r.ordem, m = montarForm(o), idEnvio = API.novoIdEnvio();
    const salvar = el('button', { type: 'button' }, 'Salvar alterações');
    const d = modal('Editar OS ' + o.numeroOs, m.form, salvar);
    salvar.addEventListener('click', () => {
      if (!m.form.reportValidity()) return;
      executar(async () => {
        const x = await API.chamar('os.editar', Object.assign({ id, versao: o.versao }, m.dados()), { escrita: true, idEnvio });
        d.close(); avisar(x.alterados.length ? 'OS atualizada.' : 'Nenhuma alteração a salvar.');
        if (dlgOS && dlgOS.open) await abrirOS(id);
        await atualizar();
      }, salvar);
    });
  }

  // ---------- Detalhe da OS ----------
  async function abrirOS(id) {
    const r = await API.chamar('os.obter', { id });
    const o = r.ordem;
    const dl = [
      ['Operação', o.operacao],
      ['Modalidade', o.modalidade + (o.modalidadeOriginal && o.modalidadeOriginal !== o.modalidade ? ' (grafia original: ' + o.modalidadeOriginal + ')' : '')],
      ['Motivo', o.motivo], ['Origem', o.origem], ['Destino', o.destino],
      ['Data', dt(o.data) + (o.dataFim && o.dataFim !== o.data ? ' a ' + dt(o.dataFim) : '')],
      ['Nº SEI', o.sei], ['Dias', o.dias],
      ['Relatório de embarque', rotulo('relatorio', o.relatorioStatus) + (o.relatorioNumero ? ' · ' + o.relatorioNumero : '') +
        ' (' + (o.relatorioObrigatorio ? 'obrigatório' : 'não exigido') + ')'],
      ['Observações', o.observacoes],
      ['Origem do registro', o.origemImportacao ? 'Importada: ' + o.origemImportacao : 'Cadastro manual'],
      ['Cadastrada', o.dataCadastro + ' · CIM ' + o.usuarioCadastro],
      ['Última alteração', o.dataAtualizacao + ' · CIM ' + o.usuarioAtualizacao]];

    const pendLinhas = r.pendencias.map(p => [p.tipo, el('span', { class: 'quebra' }, p.descricao), p.responsavel || '—', dt(p.prazo),
      seloCor(p.situacao, p.cor), p.providencia || '—',
      pode('os.pendencias') && botaoIcone(p.aberta ? 'chave' : 'desfazer', p.aberta ? 'Tratar pendência' : 'Reabrir pendência', () => tratarPendencia(p, o))]);
    const docLinhas = r.documentos.map(d => [d.tipo === 'RELATORIO_EMBARQUE' ? 'Relatório de embarque' : 'Outro documento',
      d.identificacao || '—', seloCor(rotulo('relatorio', d.status), COR_REL[d.status]), d.nomeArquivo || '—',
      (d.dataInclusao || '—') + (d.usuarioInclusao ? ' · CIM ' + d.usuarioInclusao : ''), el('div', { class: 'botoes-linha' }, d.temArquivo && botaoIcone('download', 'Baixar arquivo', () => executar(() => baixarDoc(d))),
        pode('os.documentos') && botaoIcone('pencil', 'Atualizar documento', () => docModal(o, d)))]);
    const histLinhas = r.historico.map(h => [h.dataHora, 'CIM ' + h.usuario, h.acao, el('span', { class: 'quebra' }, resumir(h.detalhe, 300))]);

    const conteudo = el('div', {},
      el('div', { class: 'os-situacoes' }, seloOp(o), seloDoc(o), seloAdm(o)),
      el('dl', { class: 'detalhe' }, dl.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v === '' || v == null ? '—' : String(v))])),
      el('div', { class: 'os-bloco' }, el('h3', {}, 'Pendências (' + r.pendencias.length + ')'),
        tab(['Tipo', 'Descrição', 'Responsável', 'Prazo', 'Situação', 'Providência', 'Ações'], pendLinhas, 'Nenhuma pendência registrada.'),
        pode('os.pendencias') && UI.botao('mais', 'Nova pendência', () => novaPendencia(o), 'secundario')),
      el('div', { class: 'os-bloco' }, el('h3', {}, 'Relatório de embarque e documentos (' + r.documentos.length + ')'),
        tab(['Tipo', 'Identificação', 'Situação', 'Arquivo', 'Inclusão', 'Ações'], docLinhas, 'Nenhum documento registrado.'),
        pode('os.documentos') && UI.botao('clipe', 'Registrar relatório / anexar documento', () => docModal(o, null), 'secundario')),
      el('div', { class: 'os-bloco' }, el('h3', {}, 'Histórico da OS'),
        tab(['Data/hora', 'Usuário', 'Ação', 'Detalhe'], histLinhas, 'Sem histórico.')));

    const cancelada = o.operacional === 'CANCELADA';
    const acoes = [
      ctx.pode('os.exportar') && UI.botao('impressora', 'Imprimir OS', () => executar(() => OSDOC.imprimir(o,
        rotulo('relatorio', o.relatorioStatus) + (o.relatorioNumero ? ' · ' + o.relatorioNumero : ''))), 'secundario'),
      pode('os.editar') && UI.botao('pencil', 'Editar', () => executar(() => editarOS(o.id))),
      pode('os.cancelar') && UI.botao(cancelada ? 'desfazer' : 'cancelar', cancelada ? 'Reativar movimentação' : 'Cancelar movimentação',
        () => cancelarOS(o, cancelada), cancelada ? 'secundario' : 'perigo')];
    if (dlgOS && dlgOS.open) dlgOS.close();
    dlgOS = modal('OS ' + o.numeroOs + ' · ' + o.operacao, conteudo, acoes);
    dlgOS.classList.add('os-detalhe-larga');
  }

  function cancelarOS(o, reativar) {
    const motivo = el('textarea', { rows: 3, maxlength: 300 });
    const ok = el('button', { type: 'button', class: reativar ? '' : 'perigo' }, reativar ? 'Confirmar reativação' : 'Confirmar cancelamento');
    const d = modal((reativar ? 'Reativar' : 'Cancelar') + ' movimentação da OS ' + o.numeroOs, el('div', {},
      el('p', {}, reativar ? 'A OS volta a ser calculada pela data.' : 'A OS não é apagada: fica CANCELADA e permanece no histórico.'),
      campo('Motivo (mín. 5 caracteres)', motivo)), ok);
    ok.addEventListener('click', () => executar(async () => {
      await API.chamar(reativar ? 'os.reativar' : 'os.cancelar', { id: o.id, motivo: motivo.value, confirmar: true }, { escrita: true });
      d.close(); avisar(reativar ? 'Movimentação reativada.' : 'Movimentação cancelada.');
      await abrirOS(o.id); await atualizar();
    }, ok));
  }

  // ---------- Pendências ----------
  function novaPendencia(o) {
    const idEnvio = API.novoIdEnvio();
    const numero = el('input', { maxlength: 20, placeholder: 'Nº da OS' });
    const tipo = el('select', {}, opc.tiposPendencia.map(t => el('option', { value: t }, t)));
    const descricao = el('textarea', { rows: 3, maxlength: 500 });
    const resp = el('input', { maxlength: 80, list: 'dl-resp-pend' });
    const ident = el('input', { type: 'date', value: hojeISO() });
    const prazo = el('input', { type: 'date' });
    const obs = el('textarea', { rows: 2, maxlength: 500 });
    const ok = el('button', { type: 'button' }, 'Salvar pendência');
    const d = modal('Nova pendência' + (o ? ' · OS ' + o.numeroOs : ''), el('form', { class: 'grade' },
      o ? '' : campo('Nº da OS', numero), campo('Tipo', tipo), campo('Responsável pela providência', resp),
      campo('Data de identificação', ident), campo('Prazo para resolução (opcional)', prazo),
      campo('Descrição (mín. 5 caracteres)', descricao, true), campo('Observações', obs, true),
      el('datalist', { id: 'dl-resp-pend' }, opc.responsaveis.map(v => el('option', { value: v })))), ok);
    ok.addEventListener('click', () => executar(async () => {
      let idOs = o ? o.id : '';
      if (!idOs) {
        if (!numero.value.trim()) throw new Error('Informe o número da OS.');
        idOs = (await API.chamar('os.obter', { numeroOs: numero.value })).ordem.id;
      }
      await API.chamar('os.pendencias.criar', { idOs, tipo: tipo.value, descricao: descricao.value, responsavel: resp.value,
        dataIdentificacao: ident.value, prazo: prazo.value, observacoes: obs.value }, { escrita: true, idEnvio });
      d.close(); avisar('Pendência cadastrada.');
      if (dlgOS && dlgOS.open && o) await abrirOS(o.id);
      await atualizar();
    }, ok));
  }

  function tratarPendencia(p, o) {
    const idEnvio = API.novoIdEnvio();
    const reabrir = !p.aberta;
    const abertas = ['ABERTA', 'EM ANDAMENTO', 'AGUARDANDO DOCUMENTAÇÃO'];
    const status = el('select', {}, (reabrir ? abertas : opc.statusPendencia).map(s => el('option', { value: s }, s)));
    status.value = reabrir ? 'ABERTA' : p.status;
    const resp = el('input', { maxlength: 80, value: p.responsavel, list: 'dl-resp-trat' });
    const prazo = el('input', { type: 'date', value: p.prazo });
    const descricao = el('textarea', { rows: 2, maxlength: 500, value: p.descricao });
    const providencia = el('textarea', { rows: 3, maxlength: 500, value: p.providencia });
    const obs = el('textarea', { rows: 2, maxlength: 500, value: p.observacoes });
    const ok = el('button', { type: 'button' }, reabrir ? 'Reabrir pendência' : 'Salvar');
    const corpo = reabrir
      ? el('div', {}, el('p', {}, 'A resolução anterior permanece no histórico da OS.'), campo('Novo status', status))
      : el('form', { class: 'grade' }, campo('Status', status), campo('Responsável', resp), campo('Prazo', prazo),
        campo('Descrição', descricao, true),
        campo('Providência adotada (obrigatória para resolver ou cancelar; mín. 5 caracteres)', providencia, true),
        campo('Observações', obs, true), el('datalist', { id: 'dl-resp-trat' }, opc.responsaveis.map(v => el('option', { value: v }))));
    const d = modal((reabrir ? 'Reabrir' : 'Tratar') + ' pendência · OS ' + o.numeroOs, corpo, ok);
    ok.addEventListener('click', () => executar(async () => {
      const dados = reabrir ? { id: p.id, status: status.value }
        : { id: p.id, status: status.value, responsavel: resp.value, prazo: prazo.value, descricao: descricao.value,
            providencia: providencia.value, observacoes: obs.value };
      const r = await API.chamar('os.pendencias.atualizar', dados, { escrita: true, idEnvio });
      d.close(); avisar(r.alterados.length ? 'Pendência atualizada.' : 'Nenhuma alteração a salvar.');
      if (dlgOS && dlgOS.open) await abrirOS(o.id);
      await atualizar();
    }, ok));
  }

  // ---------- Documentos ----------
  const lerArquivo = f => new Promise((ok, erro) => {
    const fr = new FileReader();
    fr.onload = () => ok(String(fr.result).split(',')[1] || '');
    fr.onerror = () => erro(new Error('Não foi possível ler o arquivo.'));
    fr.readAsDataURL(f);
  });

  function docModal(o, doc) {
    const idEnvio = API.novoIdEnvio();
    const tipo = el('select', { disabled: !!doc }, el('option', { value: 'RELATORIO_EMBARQUE' }, 'Relatório de embarque'),
      el('option', { value: 'OUTRO' }, 'Outro documento'));
    tipo.value = doc ? doc.tipo : 'RELATORIO_EMBARQUE';
    const ident = el('input', { maxlength: 60, value: doc ? doc.identificacao : (o.relatorioNumero || '') });
    const lista = ['NAO_INFORMADO', 'PENDENTE', 'INFORMADO', 'NAO_APLICAVEL'].concat(doc && doc.status === 'ANEXADO' ? ['ANEXADO'] : []);
    const status = el('select', {}, lista.map(s => el('option', { value: s }, rotulo('relatorio', s))));
    status.value = doc ? doc.status : 'INFORMADO';
    const arq = el('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png' });
    const obs = el('textarea', { rows: 2, maxlength: 300, value: doc ? doc.observacoes : '' });
    const ok = el('button', { type: 'button' }, 'Salvar');
    const d = modal('Relatório / documento · OS ' + o.numeroOs, el('form', { class: 'grade' },
      campo('Tipo', tipo), campo('Número ou identificação', ident), campo('Situação', status),
      campo('Anexar arquivo (PDF, JPG ou PNG, até 3 MB)', arq),
      el('p', { class: 'largo os-resumo-linha' }, 'Ao anexar um arquivo, a situação passa automaticamente para ANEXADO. O arquivo fica na pasta do sistema no Google Drive.'),
      campo('Observações', obs, true)), ok);
    ok.addEventListener('click', () => executar(async () => {
      const dados = { idOs: o.id, tipo: tipo.value, identificacao: ident.value, status: status.value, observacoes: obs.value };
      if (doc) dados.idDocumento = doc.id;
      const f = arq.files[0];
      if (f) {
        if (f.size > ANEXO_MAX) throw new Error('O arquivo deve ter até 3 MB.');
        dados.arquivo = { nome: f.name, base64: await lerArquivo(f) };
      }
      await API.chamar('os.documentos.salvar', dados, { escrita: true, idEnvio });
      d.close(); avisar('Documento registrado.');
      if (dlgOS && dlgOS.open) await abrirOS(o.id);
      await atualizar();
    }, ok));
  }

  async function baixarDoc(d) {
    const r = await API.chamar('os.documentos.baixar', { idDocumento: d.id });
    const bin = atob(r.base64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    baixar(r.nome, u8, r.tipo);
  }

  // ---------- Tabela de alertas (Painel e Pendências) ----------
  function tabelaAlertas(itens) {
    if (!itens.length) return UI.vazio('Nenhuma pendência operacional identificada', 'ok', 'Nada exige atenção no momento.');
    return el('div', { class: 'os-alertas' }, itens.map(i => el('article', { class: 'os-alerta cor-' + (i.cor || 'cinza') },
      el('div', {}, seloCor(i.situacao, i.cor), el('span', { class: 'os-meta' }, i.tipo)),
      el('div', {}, linkOS(i.idOs, i.numeroOs), el('span', { class: 'os-meta' }, dt(i.data))),
      el('div', {}, el('strong', {}, i.operacao), el('span', { class: 'os-meta' }, i.origem + ' → ' + i.destino)),
      el('div', {}, el('span', {}, resumir(i.descricao, 110) || '—')),
      el('div', {}, el('span', {}, i.responsavel || 'Sem responsável'), el('span', { class: 'os-meta' }, 'Prazo: ' + dt(i.prazo))))));
  }

  // ---------- 1. Painel ----------
  SEC.painel = async function () {
    const [r, todas] = await Promise.all([API.chamar('os.painel', {}),
      UI.buscarTodas('os.listar', { filtros: {}, ordem: 'data_desc' }, 'ordens').catch(() => null)]);
    const k = r.indicadores, mes = r.hoje.slice(0, 7);
    const est = todas ? UI.estatisticasOS(todas.lista) : null;
    const kp = (t, v, ic, cor, ir, apoio) => UI.kpi(t, v, ic, cor, apoio, ir);
    const semDados = () => UI.vazio('Não foi possível calcular', 'grafico', 'Os indicadores acima continuam válidos.');
    const rop = opc.rotulos.operacional, rdoc = opc.rotulos.documental;

    const grafOperacional = est ? UI.barras(Object.keys(rop).map(c => ({ rotulo: rop[c], valor: est.op[c] || 0, cor: COR_OP[c] || 'cinza',
      onclick: () => irPara('consulta', { operacional: c }) })), { vazio: 'Nenhuma OS cadastrada' }) : semDados();
    const grafDocumental = est ? UI.rosca(Object.keys(rdoc).map(c => ({ rotulo: rdoc[c], valor: est.doc[c] || 0, cor: COR_DOC[c] || 'cinza',
      onclick: () => irPara('consulta', { documental: c }) })), { centro: 'OS', vazio: 'Nenhuma OS cadastrada' }) : semDados();
    const grafModalidade = est ? UI.barras(Object.entries(est.mod).sort((a, b) => b[1] - a[1]).map(([m, n]) => ({ rotulo: m, valor: n, cor: 'verde',
      onclick: () => irPara('consulta', { modalidade: m }) })), { vazio: 'Nenhuma OS cadastrada' }) : semDados();
    const grafEvolucao = est ? UI.colunas(UI.serieMensal(est.mes, r.hoje), { destaque: mes,
      onclick: s => irPara('consulta', { mes: s.chave }), vazio: 'Nenhuma movimentação com data registrada' }) : semDados();

    $('#os-conteudo').replaceChildren(
      cabSecao('Painel de Ordens de Serviço', 'Indicadores calculados sobre os registros da missão selecionada. Clique em um indicador ou gráfico para ver a relação.'),
      el('div', { class: 'os-grade-kpis' },
        kp('Total de OS cadastradas', k.total, 'prancheta', 'verde', () => irPara('consulta', {})),
        kp('OS em andamento', est ? (est.op.EM_ANDAMENTO || 0) : null, 'andamento', 'laranja', () => irPara('consulta', { operacional: 'EM_ANDAMENTO' })),
        kp('Movimentações futuras', k.futuras, 'calendar', 'azul', () => irPara('consulta', { operacional: 'FUTURA' })),
        kp('Movimentações realizadas', k.realizadas, 'ok', 'verde', () => irPara('consulta', { operacional: 'REALIZADA' })),
        kp('OS registradas no mês', k.noMes, 'calendar', 'cinza', () => irPara('consulta', { mes }), 'Mês de ' + MESES[Number(mes.slice(5)) - 1]),
        kp('Relatórios de embarque pendentes', k.relatoriosPendentes, 'arquivo', 'laranja', () => irPara('consulta', { documental: 'RELATORIO_PENDENTE' })),
        kp('Documentação incompleta', k.documentacaoIncompleta, 'alerta', 'amarelo', () => irPara('consulta', { documental: 'INCOMPLETA' })),
        kp('Documentação completa', est ? (est.doc.COMPLETA || 0) : null, 'arquivoOk', 'verde', () => irPara('consulta', { documental: 'COMPLETA' })),
        kp('Pendências administrativas em aberto', k.pendenciasAbertas, 'prancheta', 'laranja', () => irPara('pendencias', { situacao: 'ABERTAS' }),
          k.pendenciasProximas ? k.pendenciasProximas + ' próxima(s) do vencimento' : ''),
        kp('Pendências atrasadas', k.pendenciasAtrasadas, 'relogio', 'vermelho', () => irPara('pendencias', { situacao: 'ATRASADAS' }))),
      el('div', { class: 'os-grade-2' },
        UI.cartao('OS por situação operacional', grafOperacional, { icone: 'andamento' }),
        UI.cartao('Situação documental', grafDocumental, { icone: 'arquivoOk' }),
        UI.cartao('OS por modalidade', grafModalidade, { icone: 'rota' }),
        UI.cartao('Movimentações por mês', grafEvolucao, { icone: 'grafico' })),
      UI.cartao('Alertas operacionais', el('div', {},
        el('p', { class: 'os-resumo-linha' }, r.totalAlertas
          ? `${r.totalAlertas} situação(ões) exigem atenção` + (r.totalAlertas > r.alertas.length ? ' (exibindo as ' + r.alertas.length + ' mais urgentes).' : '.')
          : 'Nenhuma situação exige atenção no momento.'),
        tabelaAlertas(r.alertas)), { icone: 'alerta', contagem: r.totalAlertas }));
  };

  // ---------- 2. Cadastrar ----------
  SEC.cadastrar = async function () {
    let idEnvio = API.novoIdEnvio();
    const m = montarForm(null);
    const salvar = el('button', { type: 'button' }, icone('mais', 16), 'Cadastrar OS');
    salvar.addEventListener('click', () => {
      if (!m.form.reportValidity()) return;
      executar(async () => {
        const r = await API.chamar('os.criar', m.dados(), { escrita: true, idEnvio });
        idEnvio = API.novoIdEnvio();
        avisar('OS ' + r.numeroOs + ' cadastrada.');
        opc = await API.chamar('os.opcoes');
        await mostrar('cadastrar');
        await abrirOS(r.id);
      }, salvar);
    });
    $('#os-conteudo').replaceChildren(cabSecao('Cadastrar ordem de serviço', 'O número da OS não pode se repetir na missão. O responsável pelo cadastro é registrado automaticamente.'),
      el('div', { class: 'painel' }, m.form, el('div', { class: 'botoes' }, salvar)));
  };

  // ---------- 3. Consultar ----------
  const CAMPOS_ORD = [['data', 'Data da operação'], ['numeroOs', 'Nº da OS'], ['sei', 'Nº SEI'], ['operacao', 'Operação'], ['modalidade', 'Modalidade'],
    ['origem', 'Origem'], ['destino', 'Destino'], ['operacional', 'Situação operacional'], ['documental', 'Situação documental'], ['pendencias', 'Pendências']];
  const COLUNAS = [['numeroOs', 'Nº OS'], ['operacao', 'Operação'], ['origem', 'Trecho'], ['data', 'Data'], ['operacional', 'Situação'], ['pendencias', 'Pendências'], [null, '']];

  function valorOrd(o, c) {
    if (c === 'pendencias') return (o.pendAtrasadas || 0) * 10000 + (o.pendAbertas || 0);
    if (c === 'operacional') return rotulo('operacional', o.operacional);
    if (c === 'documental') return rotulo('documental', o.documental);
    return o[c] == null ? '' : String(o[c]);
  }
  function ordenar(lista, ord) {
    const dir = ord.dir === 'asc' ? 1 : -1;
    const desempate = (a, b) => String(b.data || '').localeCompare(String(a.data || '')) || String(a.numeroOs).localeCompare(String(b.numeroOs), 'pt-BR', { numeric: true });
    return lista.slice().sort((a, b) => {
      const va = valorOrd(a, ord.campo), vb = valorOrd(b, ord.campo);
      if (va === '' && vb !== '') return 1;
      if (vb === '' && va !== '') return -1;
      const c = typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb), 'pt-BR', { numeric: true, sensitivity: 'base' });
      return c ? c * dir : desempate(a, b);
    });
  }

  function itemOS(o) {
    const critica = o.pendAtrasadas > 0;
    const cor = critica ? 'vermelho' : (COR_OP[o.operacional] || 'cinza');
    const mais = el('dl', { class: 'os-mais', hidden: true },
      [['Motivo', o.motivo || '—'], ['Nº SEI', o.sei || '—'], ['Dias', o.dias === '' || o.dias == null ? '—' : o.dias],
        ['Relatório de embarque', [seloRel(o), o.relatorioNumero ? ' ' + o.relatorioNumero : '']]]
        .map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v))));
    const exp = el('button', { type: 'button', class: 'btn-icone os-expandir', 'aria-expanded': 'false', 'aria-label': 'Mostrar detalhes', 'data-dica': 'Mostrar detalhes' },
      el('span', { class: 'chevron' }, icone('down', 17)));
    exp.addEventListener('click', () => {
      const abrir = mais.hidden;
      mais.hidden = !abrir;
      const t = abrir ? 'Ocultar detalhes' : 'Mostrar detalhes';
      exp.setAttribute('aria-expanded', String(abrir)); exp.setAttribute('aria-label', t); exp.setAttribute('data-dica', t);
    });
    return el('article', { class: 'os-item rail-' + cor + (selOS.has(String(o.id)) ? ' selecionado' : '') },
      el('div', { class: 'os-linha' },
        el('div', { class: 'os-c os-c-num' }, caixaOS(o), el('button', { type: 'button', class: 'os-num', onclick: () => verOS(o.id) }, o.numeroOs),
          el('span', { class: o.sei ? 'os-meta os-sei' : 'os-meta' }, o.sei ? 'SEI ' + o.sei : 'Sem nº SEI')),
        el('div', { class: 'os-c os-c-op' }, el('strong', {}, o.operacao), el('span', { class: 'os-meta' }, o.modalidade)),
        el('div', { class: 'os-c os-c-trecho' }, el('span', { class: 'os-trecho' }, o.origem, icone('seta', 14), o.destino)),
        el('div', { class: 'os-c os-c-data' }, el('strong', {}, dt(o.data)), o.dias !== '' && o.dias != null ? el('span', { class: 'os-meta' }, o.dias + ' dia(s)') : ''),
        el('div', { class: 'os-c os-c-selos' }, el('div', { class: 'os-selos' }, seloOp(o), seloDoc(o))),
        el('div', { class: 'os-c os-c-pend' }, o.pendAbertas
          ? el('div', { class: 'os-pend' }, seloCor(o.pendAbertas + ' aberta(s)', 'laranja'), o.pendAtrasadas ? seloCor(o.pendAtrasadas + ' atrasada(s)', 'vermelho') : '')
          : el('span', { class: 'os-sem' }, 'Sem pendências')),
        el('div', { class: 'os-acoes' }, exp, botaoIcone('eye', 'Visualizar OS', () => verOS(o.id)),
          pode('os.editar') && botaoIcone('pencil', 'Editar OS', () => executar(() => editarOS(o.id))))),
      mais);
  }

  SEC.consulta = async function () {
    const lista = paginador('cons', 'ordens de serviço', pagina => {
      if (!pagina.length) return UI.vazio('Nenhuma ordem de serviço encontrada', 'caixa', 'Ajuste ou limpe os filtros para ampliar a busca.');
      return el('div', { class: 'os-lista' },
        el('div', { class: 'os-colunas', 'aria-hidden': 'false' }, COLUNAS.map(([c, t]) => c
          ? el('button', { type: 'button', class: 'os-th' + (ordCons.campo === c ? ' ativa' : ''), onclick: () => definirOrdem(c) },
            t, ordCons.campo === c ? icone(ordCons.dir === 'asc' ? 'acima' : 'abaixo', 13) : '')
          : el('span', { class: 'os-th' }, t))),
        pagina.map(itemOS));
    });
    const total = el('span', { class: 'os-barra-total' });
    const selCampo = el('select', { 'aria-label': 'Ordenar por' }, CAMPOS_ORD.map(([v, t]) => el('option', { value: v }, t)));
    const btnDir = el('button', { type: 'button', class: 'secundario os-dir' });
    function pintarOrdem() {
      selCampo.value = ordCons.campo;
      btnDir.replaceChildren(icone(ordCons.dir === 'asc' ? 'acima' : 'abaixo', 15), ordCons.dir === 'asc' ? 'Crescente' : 'Decrescente');
      btnDir.setAttribute('aria-label', 'Ordem ' + (ordCons.dir === 'asc' ? 'crescente' : 'decrescente') + '; clique para inverter');
    }
    function aplicarOrdem() {
      pintarOrdem(); lista.pagina = 1;
      if (cache.cons) lista.mostrar(ordenar(cache.cons.lista, ordCons));
    }
    function definirOrdem(c) {
      ordCons = ordCons.campo === c ? { campo: c, dir: ordCons.dir === 'asc' ? 'desc' : 'asc' } : { campo: c, dir: c === 'data' || c === 'pendencias' ? 'desc' : 'asc' };
      aplicarOrdem();
    }
    selCampo.addEventListener('change', () => definirOrdem(selCampo.value));
    btnDir.addEventListener('click', () => { ordCons.dir = ordCons.dir === 'asc' ? 'desc' : 'asc'; aplicarOrdem(); });
    pintarOrdem();

    async function carregar() {
      const dados = await carregarLista('cons', 'os.listar', { filtros: filtroCons, ordem: 'data_desc' }, 'ordens');
      total.replaceChildren(el('strong', {}, UI.fmt(dados.lista.length)), ' ordem(ns) de serviço encontrada(s)');
      lista.mostrar(ordenar(dados.lista, ordCons));
      sincronizarCaixasOS();
    }
    const f = cartaoFiltros({ id: 'cons', valores: filtroCons,
      principais: [
        campo('Pesquisa geral', el('input', { name: 'q', placeholder: 'Digite para pesquisar' }), true),
        campo('Nº da OS', el('input', { name: 'numeroOs' })),
        campo('Operação', sel('operacao', opc.operacoes.map(v => [v, v]))),
        campo('Situação operacional', sel('operacional', Object.entries(opc.rotulos.operacional))),
        campo('Situação documental', sel('documental', [['INCOMPLETA', 'Documentação incompleta (qualquer)']].concat(Object.entries(opc.rotulos.documental))))],
      avancados: [
        campo('Nº SEI', el('input', { name: 'sei' })),
        campo('Modalidade', sel('modalidade', opc.modalidades.map(v => [v, v]))),
        campo('Origem', el('input', { name: 'origem', list: 'dl-cons-cid' })), campo('Destino', el('input', { name: 'destino', list: 'dl-cons-cid' })),
        campo('Data de', el('input', { name: 'de', type: 'date' })), campo('até', el('input', { name: 'ate', type: 'date' })),
        campo('Mês', el('input', { name: 'mes', type: 'month' })),
        campo('Situação administrativa', sel('administrativa', Object.entries(opc.rotulos.administrativa))),
        campo('Pendências', sel('pendencia', [['ABERTAS', 'Com pendência aberta'], ['ATRASADAS', 'Com pendência atrasada']]))],
      extras: [el('datalist', { id: 'dl-cons-cid' }, opc.cidades.map(v => el('option', { value: v })))],
      aoAplicar: v => { filtroCons = v; selOS.clear(); executar(carregar); },
      aoLimpar: () => { filtroCons = {}; selOS.clear(); executar(carregar); } });
    barraOS = el('div', { class: 'manut-barra os-no-print', hidden: true });

    $('#os-conteudo').replaceChildren(
      cabSecao('Consultar ordens de serviço', 'Pesquise, ordene e abra cada OS. Os filtros continuam aplicados ao trocar de página.'),
      f,
      el('div', { class: 'os-barra os-no-print' }, total,
        el('div', { class: 'os-ordenar' }, el('label', {}, 'Ordenar por', selCampo), btnDir)),
      barraOS,
      lista.alvo);
    await carregar();
  };

  // ---------- 4. Controle de pendências ----------
  SEC.pendencias = async function () {
    const painel = await API.chamar('os.painel', {});
    const lista = paginador('pend', 'pendências', pagina => tab(['Nº OS', 'Operação', 'Data', 'Origem', 'Destino', 'Tipo de pendência', 'Descrição', 'Responsável',
      'Prazo', 'Situação', 'Ações'],
    pagina.map(p => [linkOS(p.idOs, p.numeroOs), p.operacao, dt(p.data), p.origem, p.destino, p.tipo,
      el('span', { class: 'quebra' }, resumir(p.descricao, 140)), p.responsavel || '—', dt(p.prazo), seloCor(p.situacao, p.cor),
      el('div', { class: 'botoes-linha' }, botaoIcone('eye', 'Abrir OS', () => verOS(p.idOs)),
        pode('os.pendencias') && botaoIcone(p.aberta ? 'chave' : 'desfazer', p.aberta ? 'Tratar pendência' : 'Reabrir pendência',
          () => tratarPendencia(p, { id: p.idOs, numeroOs: p.numeroOs })))]),
    'Nenhuma pendência encontrada.'));
    async function carregar() {
      const dados = await carregarLista('pend', 'os.pendencias.listar', { filtros: filtroPend }, 'pendencias');
      lista.mostrar(dados.lista);
    }
    const f = cartaoFiltros({ id: 'pend', valores: filtroPend,
      principais: [
        campo('Situação', sel('situacao', [['ABERTAS', 'Em aberto'], ['ATRASADAS', 'Atrasadas'], ['PROXIMAS', 'Próximas do vencimento'],
          ['ABERTA', 'Aberta'], ['EM ANDAMENTO', 'Em andamento'], ['AGUARDANDO DOCUMENTAÇÃO', 'Aguardando documentação'],
          ['RESOLVIDA', 'Resolvida'], ['CANCELADA', 'Cancelada'], ['TODAS', 'Todas']], 'Em aberto')),
        campo('Nº da OS', el('input', { name: 'numeroOs' })),
        campo('Operação', sel('operacao', opc.operacoes.map(v => [v, v]))),
        campo('Tipo de pendência', sel('tipo', opc.tiposPendencia.map(v => [v, v])))],
      avancados: [
        campo('Nº SEI', el('input', { name: 'sei' })),
        campo('Responsável', el('input', { name: 'responsavel', list: 'dl-pend-resp' })),
        campo('Período de (prazo)', el('input', { name: 'de', type: 'date' })), campo('até', el('input', { name: 'ate', type: 'date' }))],
      extras: [el('datalist', { id: 'dl-pend-resp' }, opc.responsaveis.map(v => el('option', { value: v })))],
      aoAplicar: v => { filtroPend = v; executar(carregar); },
      aoLimpar: () => { filtroPend = { situacao: 'ABERTAS' }; executar(carregar); } });

    $('#os-conteudo').replaceChildren(
      cabSecao('Controle de pendências', 'Prioridade: atrasadas, próximas do vencimento, relatórios pendentes, documentação incompleta e aguardando providências.',
        pode('os.pendencias') && UI.botao('mais', 'Nova pendência', () => novaPendencia(null))),
      UI.cartao('Pendências que exigem atenção', tabelaAlertas(painel.alertas.slice(0, 15)), { icone: 'alerta', contagem: painel.totalAlertas, classe: 'os-no-print' }),
      el('h3', { class: 'os-bloco-titulo' }, 'Todas as pendências'), f, lista.alvo);
    await carregar();
  };

  // ---------- 5. Controle de documentação ----------
  SEC.documentacao = async function () {
    const lista = paginador('doc', 'ordens de serviço', pagina => tab(['Nº OS', 'Operação', 'Data', 'Modalidade', 'Relatório exigido', 'Situação do relatório', 'Nº do relatório',
      'Sit. documental', 'Ações'],
    pagina.map(o => [linkOS(o.id, o.numeroOs), o.operacao, dt(o.data), o.modalidade, sn(o.relatorioObrigatorio), seloRel(o),
      o.relatorioNumero || '—', seloDoc(o),
      el('div', { class: 'botoes-linha' }, pode('os.documentos') && botaoIcone('clipe', 'Registrar / anexar documento', () => docModal(o, null)),
        botaoIcone('eye', 'Abrir OS', () => verOS(o.id)))]),
    'Nenhuma OS nesta situação.'));
    async function carregar() {
      const dados = await carregarLista('doc', 'os.listar', { filtros: filtroDoc, ordem: 'data_asc' }, 'ordens');
      lista.mostrar(dados.lista);
    }
    const f = cartaoFiltros({ id: 'doc', valores: filtroDoc,
      principais: [
        campo('Situação documental', sel('documental', [['INCOMPLETA', 'Incompleta (relatório/documento pendente)']].concat(Object.entries(opc.rotulos.documental)), 'Todas')),
        campo('Operação', sel('operacao', opc.operacoes.map(v => [v, v]))),
        campo('Nº da OS', el('input', { name: 'numeroOs' }))],
      avancados: [
        campo('Modalidade', sel('modalidade', opc.modalidades.map(v => [v, v]))),
        campo('Nº SEI', el('input', { name: 'sei' }))],
      aoAplicar: v => { filtroDoc = v; executar(carregar); },
      aoLimpar: () => { filtroDoc = {}; executar(carregar); } });

    const nodes = [cabSecao('Controle de documentação e relatórios de embarque',
      'Documento não aplicável é diferente de documento obrigatório pendente. O relatório de embarque só é cobrado a partir da data da movimentação.'),
    f, lista.alvo];
    if (ctx.ativa && ctx.pode('config.editar')) nodes.push(painelParametros());
    $('#os-conteudo').replaceChildren(...nodes);
    await carregar();
  };

  function painelParametros() {
    const caixas = opc.modalidades.map(m => {
      const c = el('input', { type: 'checkbox' });
      c.checked = opc.parametros.relatorioModalidades.includes(m);
      return [m, c];
    });
    const dias = el('input', { type: 'number', min: 0, max: 60, value: opc.parametros.diasAlerta });
    const salvar = el('button', {}, 'Salvar parâmetros');
    salvar.addEventListener('click', () => executar(async () => {
      const r = await API.chamar('os.parametros.definir', { relatorioModalidades: caixas.filter(x => x[1].checked).map(x => x[0]),
        diasAlerta: dias.value }, { escrita: true });
      opc = await API.chamar('os.opcoes'); avisar('Parâmetros salvos.'); await atualizar(); return r;
    }, salvar));
    return el('div', { class: 'painel os-no-print' }, el('h3', {}, 'Obrigatoriedade do relatório de embarque (por modalidade)'),
      el('p', { class: 'os-resumo-linha' }, 'Marque as modalidades que exigem relatório. Cada OS também pode ser marcada como obrigatória ou dispensada no cadastro.'),
      caixas.map(([m, c]) => el('label', { class: 'linha' }, c, ' ' + m)),
      el('div', { class: 'grade' }, campo('Dias de antecedência para alertar vencimento de pendência', dias), salvar));
  }

  // ---------- 6. Calendário ----------
  SEC.calendario = async function () {
    if (!calAno) { const h = hojeISO(); calAno = Number(h.slice(0, 4)); calMes = Number(h.slice(5, 7)); }
    const saida = el('div', {});
    const selOp = el('select', { 'aria-label': 'Filtrar por operação' }, el('option', { value: '' }, 'Todas as operações'), opc.operacoes.map(v => el('option', { value: v }, v)));
    selOp.value = calOperacao;
    selOp.addEventListener('change', () => { calOperacao = selOp.value; executar(desenhar); });

    function detalheDia(iso, evs) {
      modal('OS em ' + dataBR(iso), tab(['Nº OS', 'Operação', 'Trecho', 'Modalidade', 'Situação', 'Documentação', 'Pendências', 'Ações'],
        evs.map(e => [linkOS(e.id, e.numeroOs), e.operacao, e.origem + ' → ' + e.destino, e.modalidade,
          seloCor(rotulo('operacional', e.operacional), COR_OP[e.operacional]),
          seloCor(rotulo('documental', e.documental), COR_DOC[e.documental]), e.pendAbertas ? e.pendAbertas + ' aberta(s)' : '—',
          botaoIcone('eye', 'Ver pendências e documentos', () => verOS(e.id))]),
        'Nenhuma OS nesta data.'));
    }

    async function desenhar() {
      const r = await API.chamar('os.calendario', { ano: calAno, mes: calMes, operacao: calOperacao });
      const grade = UI.calendario({ ano: calAno, mes: calMes, hoje: r.hoje, max: 3, nomeItem: 'OS',
        eventos: iso => r.eventos.filter(e => e.data <= iso && iso <= e.dataFim),
        marcador: e => { const i = el('span', { class: 'cal-evento', title: e.operacao }, 'OS ' + e.numeroOs); i.style.borderLeftColor = e.cor; return i; },
        rotulo: n => n + ' OS', aoClicar: detalheDia });
      const leg = el('div', { class: 'cal-legenda' }, Object.keys(r.cores).map(k => {
        const c = el('i', {}); c.style.background = r.cores[k];
        return el('span', { class: 'cal-legenda-item' }, c, r.rotulos[k] || k);
      }));
      saida.replaceChildren(
        UI.navCalendario({ ano: calAno, mes: calMes, extras: [selOp], ir: (a, m) => { calAno = a; calMes = m; executar(desenhar); } }),
        grade, leg, el('p', { class: 'cal-dica' }, 'Clique em uma data para ver as OS, suas pendências e documentos.'));
    }
    $('#os-conteudo').replaceChildren(cabSecao('Calendário operacional', 'Movimentações programadas e realizadas, por dia.'), el('div', { class: 'painel' }, saida));
    await desenhar();
  };

  // ---------- 7. Relatórios ----------
  const REL = [['OS_OPERACAO', 'Ordens de serviço por operação'], ['OS_PERIODO', 'Ordens de serviço por período'],
    ['OS_MODALIDADE', 'Ordens de serviço por modalidade'], ['MOV_CIDADE', 'Movimentações por cidade'],
    ['RELATORIOS_PENDENTES', 'Relatórios de embarque pendentes'], ['DOC_COMPLETA', 'Documentação completa'],
    ['DOC_INCOMPLETA', 'Documentação incompleta'], ['PEND_ABERTAS', 'Pendências abertas'], ['PEND_RESOLVIDAS', 'Pendências resolvidas'],
    ['PEND_ATRASADAS', 'Pendências atrasadas'], ['HIST_PROVIDENCIAS', 'Histórico de providências']];

  async function xlsxRelatorio(r) {
    await carregarScript('exceljs_min.js');
    const wb = new ExcelJS.Workbook(), h = r.cabecalhoInstitucional;
    const ws = wb.addWorksheet(r.titulo.replace(/[\\/*?:[\]]/g, ' ').slice(0, 31));
    [['FORÇA NACIONAL · FNSP — ORDENS DE SERVIÇO'], [r.titulo], ['Missão: ' + h.missao], ['Período: ' + h.periodo],
      ['Gerado em ' + h.geradoEm + ' por CIM ' + h.geradoPor], []].forEach(l => ws.addRow(l));
    ws.getRow(1).font = { bold: true, size: 13 }; ws.getRow(2).font = { bold: true };
    const cab = ws.addRow(r.cabecalhos); cab.font = { bold: true };
    r.linhas.forEach(l => ws.addRow(l));
    ws.columns.forEach(c => { c.width = 22; });
    return wb.xlsx.writeBuffer();
  }

  function mostrarRelatorio(r) {
    const h = r.cabecalhoInstitucional;
    relUltimo = r;
    $('#rel-saida').replaceChildren(el('div', { class: 'os-rel' },
      el('div', { class: 'os-rel-cab' }, el('strong', {}, 'FORÇA NACIONAL · FNSP — ORDENS DE SERVIÇO'), el('span', {}, r.titulo),
        el('small', {}, 'Missão: ' + h.missao + ' · Período: ' + h.periodo + (h.filtros.operacao ? ' · Operação: ' + h.filtros.operacao : '') +
          (h.filtros.modalidade ? ' · Modalidade: ' + h.filtros.modalidade : '')),
        el('small', {}, 'Gerado em ' + h.geradoEm + ' · CIM ' + h.geradoPor)),
      tab(r.cabecalhos, r.linhas, 'Nenhum registro para os filtros informados.'),
      el('p', { class: 'os-resumo-linha' }, r.resumo.registros + ' linha(s).')));
  }

  SEC.relatorios = async function () {
    const tipo = el('select', {}, REL.map(([v, t]) => el('option', { value: v }, t)));
    const de = el('input', { type: 'date' }), ate = el('input', { type: 'date' });
    const op = el('select', {}, el('option', { value: '' }, 'Todas'), opc.operacoes.map(v => el('option', { value: v }, v)));
    const mod = el('select', {}, el('option', { value: '' }, 'Todas'), opc.modalidades.map(v => el('option', { value: v }, v)));
    const pedido = formato => {
      const filtros = {};
      if (de.value) filtros.de = de.value;
      if (ate.value) filtros.ate = ate.value;
      if (op.value) filtros.operacao = op.value;
      if (mod.value) filtros.modalidade = mod.value;
      return { tipo: tipo.value, formato, filtros };
    };
    const bt = (t, fn, cls, ic) => { const b = el('button', { class: cls || '', type: 'button' }, icone(ic || 'eye', 16), t); b.addEventListener('click', () => executar(fn, b)); return b; };
    const nome = (r, ext) => r.nomeArquivo + '.' + ext;
    const exportar = formato => async () => {
      const r = await API.chamar('os.relatorios.gerar', pedido(formato));
      mostrarRelatorio(r);
      if (formato === 'XLSX') baixar(nome(r, 'xlsx'), await xlsxRelatorio(r), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      else baixar(nome(r, 'csv'), PLANILHA.gerarCSV(r.cabecalhos, r.linhas), 'text/csv;charset=utf-8');
      avisar(r.linhas.length + ' linha(s) exportada(s).');
    };
    const imprimir = async () => {
      const r = await API.chamar('os.relatorios.gerar', pedido('PDF'));
      mostrarRelatorio(r);
      document.body.classList.add('imprimindo-rel');
      window.addEventListener('afterprint', () => document.body.classList.remove('imprimindo-rel'), { once: true });
      setTimeout(() => window.print(), 200);
    };
    const exporta = ctx.pode('os.exportar');
    $('#os-conteudo').replaceChildren(
      cabSecao('Relatórios gerenciais', 'Escolha o relatório e os filtros; depois visualize, exporte ou imprima.'),
      el('div', { class: 'painel os-no-print' },
        el('div', { class: 'grade' }, campo('Relatório', tipo), campo('Data de', de), campo('até', ate), campo('Operação', op), campo('Modalidade', mod)),
        el('div', { class: 'botoes' },
          bt('Visualizar', async () => mostrarRelatorio(await API.chamar('os.relatorios.gerar', pedido('TELA'))), '', 'eye'),
          exporta && bt('Excel', exportar('XLSX'), 'secundario', 'download'), exporta && bt('CSV', exportar('CSV'), 'secundario', 'download'),
          exporta && bt('PDF (imprimir)', imprimir, 'secundario', 'impressora')),
        exporta ? '' : el('p', { class: 'os-resumo-linha' }, 'Seu perfil pode visualizar, mas não exportar relatórios.')),
      el('div', { id: 'rel-saida' }, relUltimo ? '' : UI.vazio('Nenhum relatório gerado', 'grafico', 'Escolha o relatório e clique em Visualizar.')));
    if (relUltimo) mostrarRelatorio(relUltimo);
  };

  // ---------- 8. Histórico ----------
  SEC.historico = async function () {
    const f = el('form', { class: 'filtros-card os-no-print' }, el('div', { class: 'filtros-grade' },
      campo('Nº da OS', el('input', { name: 'numeroOs' })),
      campo('Ação', el('input', { name: 'acao', list: 'dl-hist-acao', placeholder: 'Ex.: OS_EDITADA' })),
      campo('Quantidade', el('select', { name: 'limite' }, ['100', '200', '500'].map(v => el('option', { value: v }, v))))),
      botoesFiltro('Filtrar'),
      el('datalist', { id: 'dl-hist-acao' }, ['OS_CADASTRADA', 'OS_IMPORTADA', 'OS_EDITADA', 'OS_CANCELADA', 'OS_REATIVADA', 'PENDENCIA_CRIADA',
        'PENDENCIA_ATUALIZADA', 'PENDENCIA_STATUS_ALTERADO', 'PENDENCIA_RESOLVIDA', 'DOCUMENTO_REGISTRADO', 'DOCUMENTO_ANEXADO']
        .map(v => el('option', { value: v }))));
    const lista = el('div', {});
    async function carregar() {
      const v = lerForm(f);
      const r = await API.chamar('os.historico', { numeroOs: v.numeroOs, acao: v.acao, limite: v.limite });
      lista.replaceChildren(el('p', { class: 'os-resumo-linha' }, r.total + ' registro(s); exibindo os mais recentes.'),
        tab(['Data/hora', 'Nº OS', 'Usuário', 'Ação', 'Detalhe'], r.registros.map(h => [h.dataHora,
          h.numeroOs ? linkOS(h.idOs, h.numeroOs) : '—', 'CIM ' + h.usuario, h.acao, el('span', { class: 'quebra' }, resumir(h.detalhe, 400))]),
        'Nenhum registro.'));
    }
    f.addEventListener('submit', ev => { ev.preventDefault(); executar(carregar); });
    f.addEventListener('reset', () => setTimeout(() => executar(carregar)));
    $('#os-conteudo').replaceChildren(cabSecao('Histórico de alterações',
      'Registros de cadastro, edição, pendências, documentos e providências. Nenhuma OS é excluída: o histórico é permanente.'), f, lista);
    await carregar();
  };

  // ---------- 9. Importar planilha (Excel) ----------
  const nk = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');

  function valorXls(v) {
    if (v === null || v === undefined) return '';
    if (v instanceof Date) return v.getUTCFullYear() + '-' + p2(v.getUTCMonth() + 1) + '-' + p2(v.getUTCDate());
    if (typeof v === 'object') {
      if (v.richText) return v.richText.map(t => t.text).join('').trim();
      if ('result' in v) return valorXls(v.result);
      if ('text' in v) return valorXls(v.text);
      return '';
    }
    return typeof v === 'number' ? String(v) : String(v).trim();
  }

  /** Mapeia os títulos de cada aba (as 4 abas da planilha têm layouts diferentes). */
  function mapaColunas(ws, linhaCab) {
    const m = {};
    ws.getRow(linhaCab).eachCell({ includeEmpty: false }, (cel, c) => {
      const k = nk(valorXls(cel.value));
      const pos = (campo, ok) => { if (ok && m[campo] === undefined) m[campo] = c; };
      pos('operacao', k.startsWith('OPERACAO'));
      pos('modalidade', k === 'MODALIDADE');
      pos('motivo', k === 'MOTIVO');
      pos('origem', k.includes('ORIGEM'));
      pos('destino', k.includes('DESTINO'));
      pos('data', k.startsWith('DATA'));
      pos('numeroOs', /^N(DE)?OS$/.test(k));
      pos('sei', k === 'SEI');
      pos('dias', k === 'DIAS');
      pos('relatorio', k === 'RELATORIODEEMBARQUE');
      pos('obs', k.startsWith('OBSERVACAO'));
    });
    return m;
  }

  async function lerWorkbookOS(arquivo) {
    if (arquivo.size > 8 * 1024 * 1024) throw new Error('Arquivo maior que 8 MB.');
    if (!/\.xlsx$/i.test(arquivo.name)) throw new Error('Use um arquivo .xlsx (Excel).');
    await carregarScript('exceljs_min.js');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await arquivo.arrayBuffer());
    const abas = [];
    wb.worksheets.forEach(ws => {
      const nome = ws.name.trim();
      const erros = [];
      let linhaCab = 0;
      for (let r = 1; r <= Math.min(8, ws.rowCount) && !linhaCab; r++) {
        let achou = false;
        ws.getRow(r).eachCell({ includeEmpty: false }, cel => { if (nk(valorXls(cel.value)) === 'MODALIDADE') achou = true; });
        if (achou) linhaCab = r;
      }
      if (!linhaCab) { abas.push({ nomeAba: nome, origem: arquivo.name, linhas: [], erros: ['Aba sem cabeçalho reconhecido (coluna MODALIDADE).'] }); return; }
      const m = mapaColunas(ws, linhaCab);
      ['operacao', 'modalidade', 'origem', 'destino', 'data', 'numeroOs', 'sei'].forEach(c => { if (!m[c]) erros.push('Coluna não encontrada: ' + c); });
      const linhas = [];
      if (!erros.length) {
        for (let r = linhaCab + 1; r <= ws.rowCount; r++) {
          const row = ws.getRow(r), l = { linha: r };
          ['operacao', 'modalidade', 'motivo', 'origem', 'destino', 'data', 'numeroOs', 'sei', 'dias', 'obs', 'relatorio']
            .forEach(c => { l[c] = m[c] ? valorXls(row.getCell(m[c]).value) : ''; });
          if (Object.keys(l).every(k => k === 'linha' || l[k] === '')) continue;
          linhas.push(l);
        }
      }
      abas.push({ nomeAba: nome, origem: arquivo.name, linhas, erros });
    });
    if (!abas.length) throw new Error('O arquivo não tem planilhas.');
    return abas;
  }

  SEC.importar = async function () {
    const entrada = el('input', { type: 'file', accept: '.xlsx' });
    const saida = el('div', {});
    let pacotes = [], resultados = [];

    function cartaoAba(p, r) {
      const s = r ? r.resumo : null;
      const stat = (t, v, cls) => el('div', { class: cls || '' }, el('strong', {}, String(v)), el('span', {}, t));
      const vazios = r ? Object.entries(r.camposSemPreenchimento).filter(([, n]) => n > 0).map(([c, n]) => c + ': ' + n).join(' · ') : '';
      return el('div', { class: 'os-import-aba' }, el('h3', {}, p.nomeAba),
        p.erros.length ? el('p', { class: 'alerta erro' }, p.erros.join(' ')) : '',
        s ? el('div', { class: 'os-import-stats' }, stat('Registros identificados', s.identificados), stat('Registros válidos', s.validos),
          stat('Novos', s.novos, 'bom'), stat('Já cadastrados', s.jaCadastrados), stat('Com inconsistência', s.rejeitados, s.rejeitados ? 'ruim' : ''),
          stat('Erros de leitura', s.errosLeitura + p.erros.length, (s.errosLeitura + p.erros.length) ? 'ruim' : '')) : '',
        r && Object.keys(r.operacoes).length ? el('p', { class: 'os-resumo-linha' }, 'Operações: ' + Object.entries(r.operacoes).map(([o, n]) => o + ' (' + n + ')').join(' · ')) : '',
        vazios ? el('p', { class: 'os-resumo-linha' }, 'Campos sem preenchimento: ' + vazios) : '',
        r && r.avisos.length ? el('details', {}, el('summary', {}, r.avisos.length + ' aviso(s)'), el('ul', {}, r.avisos.map(a => el('li', {}, a)))) : '',
        r && r.rejeitados.length ? el('details', { open: true }, el('summary', {}, r.rejeitados.length + ' registro(s) com inconsistência (não serão importados)'),
          tab(['Linha', 'Nº OS', 'Motivos'], r.rejeitados.map(x => [x.linha, x.numeroOs || '—', x.motivos.join(' ')]))) : '',
        r && r.duplicados.length ? el('details', {}, el('summary', {}, r.duplicados.length + ' OS já cadastrada(s) (serão apenas identificadas, nunca sobrescritas)'),
          tab(['Linha', 'Nº OS', 'Diferenças em relação ao cadastro'], r.duplicados.map(x => [x.linha, x.numeroOs, x.diferencas.length ? x.diferencas.join(', ') : 'nenhuma']))) : '',
        r && r.novos.length ? el('details', {}, el('summary', {}, 'Pré-visualização das ' + r.novos.length + ' OS novas'),
          tab(['Linha', 'Nº OS', 'Operação', 'Modalidade (original)', 'Data', 'SEI', 'Relatório', 'Trecho', 'Observações'],
            r.novos.map(n => [n.linha, n.numeroOs, n.operacao, n.modalidade + (n.modalidadeOriginal !== n.modalidade ? ' (' + n.modalidadeOriginal + ')' : ''),
              dt(n.data), n.sei || '—', rotulo('relatorio', n.relatorioStatus) + (n.relatorioNumero ? ' ' + n.relatorioNumero : ''),
              n.origem + ' → ' + n.destino, el('span', { class: 'quebra' }, n.observacoes || '—')]))) : '');
    }

    async function analisar() {
      pacotes = await lerWorkbookOS(entrada.files[0]);
      resultados = [];
      for (const p of pacotes) {
        resultados.push(p.linhas.length ? await API.chamar('os.importar.analisar', p, { escrita: true }) : null);
      }
      const totalNovos = resultados.reduce((n, r) => n + (r ? r.resumo.novos : 0), 0);
      const confirmar = el('button', { type: 'button', disabled: !totalNovos }, 'Confirmar importação (' + totalNovos + ' OS novas)');
      confirmar.addEventListener('click', () => {
        if (!confirm('Importar ' + totalNovos + ' ordem(ns) de serviço nova(s) para a missão selecionada?')) return;
        executar(gravar, confirmar);
      });
      const cancelar = el('button', { type: 'button', class: 'secundario', onclick: () => { entrada.value = ''; pacotes = []; resultados = []; saida.replaceChildren(); avisar('Importação cancelada. Nada foi gravado.'); } }, 'Cancelar');
      saida.replaceChildren(el('h2', {}, 'Pré-visualização'),
        el('p', { class: 'os-resumo-linha' }, 'Nada foi gravado ainda. Confira as abas abaixo e confirme ou cancele.'),
        pacotes.map((p, i) => cartaoAba(p, resultados[i])), el('div', { class: 'botoes' }, confirmar, cancelar));
    }

    async function gravar() {
      const rel = { analisados: 0, importados: 0, jaCadastrados: 0, rejeitados: 0 };
      for (let i = 0; i < pacotes.length; i++) {
        if (!resultados[i] || !resultados[i].resumo.novos) continue;
        const r = await API.chamar('os.importar.confirmar', Object.assign({ confirmar: true }, pacotes[i]), { escrita: true, idEnvio: API.novoIdEnvio() });
        Object.keys(rel).forEach(k => { rel[k] += r.relatorio[k] || 0; });
      }
      entrada.value = ''; pacotes = []; resultados = [];
      opc = await API.chamar('os.opcoes');
      avisar('Importação concluída.');
      saida.replaceChildren(el('h2', {}, 'Relatório da importação'),
        el('div', { class: 'os-import-stats' }, [['Analisados', rel.analisados], ['Importados', rel.importados], ['Já cadastrados', rel.jaCadastrados], ['Rejeitados', rel.rejeitados]]
          .map(([t, v]) => el('div', {}, el('strong', {}, String(v)), el('span', {}, t)))),
        el('div', { class: 'botoes' }, el('button', { onclick: () => irPara('consulta', {}) }, 'Ver ordens de serviço'),
          el('button', { class: 'secundario', onclick: () => irPara('pendencias', { situacao: 'ABERTAS' }) }, 'Ver pendências')));
    }

    const ler = el('button', { type: 'button' }, icone('upload', 16), 'Ler e analisar planilha');
    ler.addEventListener('click', () => {
      if (!entrada.files[0]) { avisar('Escolha o arquivo .xlsx.', 'erro'); return; }
      executar(analisar, ler);
    });
    $('#os-conteudo').replaceChildren(cabSecao('Importar planilha de Ordens de Serviço'), el('div', { class: 'painel' },
      el('p', { class: 'os-resumo-linha' }, 'Arquivo Excel com as abas de cada operação (ARARIBÓIA, VALE DO ACARÁ, ALTO RIO GUAMÁ, BAFN). As colunas são reconhecidas pelo título, ' +
        'inclusive as diferenças entre as abas (MOTIVO, DATA INÍCIO, observação e relatório de embarque). Números de OS e SEI são preservados exatamente como estão. ' +
        'OS já cadastradas não são duplicadas nem sobrescritas.'),
      el('div', { class: 'grade' }, campo('Arquivo Excel (.xlsx)', entrada), ler)), saida);
  };

  // ---------- Início ----------
  const lerHash = () => { const o = {}; new URLSearchParams(location.hash.replace(/^#/, '')).forEach((v, k) => { o[k] = v; }); return o; };

  // Pede já, em paralelo com a moldura da página, as opções e (se a seção inicial for o painel) o painel de OS.
  API.pre('os.opcoes', {});
  { const h0 = new URLSearchParams(location.hash.replace(/^#/, '')); if (!h0.get('secao') || h0.get('secao') === 'painel') API.pre('os.painel', {}); }

  iniciarPagina('ordens.html', async c => {
    ctx = c;
    $('#pagina').replaceChildren(
      el('div', { class: 'pagina-cab' },
        el('div', {}, el('h1', {}, 'Ordens de Serviço'), el('p', {}, c.missao ? 'Missão: ' + c.missao.nome : 'Gestão operacional de ordens de serviço')),
        pode('os.editar') && UI.botao('mais', 'Nova OS', () => mostrar('cadastrar'))),
      el('nav', { id: 'os-abas', class: 'os-nav', role: 'tablist', 'aria-label': 'Seções de Ordens de Serviço' }),
      el('div', { id: 'os-conteudo' }));
    if (!c.pode('os.ver')) { $('#os-conteudo').replaceChildren(el('p', { class: 'alerta erro' }, 'Seu perfil não tem acesso ao módulo Ordens de Serviço.')); return; }
    try { opc = await API.chamar('os.opcoes'); }
    catch (e) { $('#os-conteudo').replaceChildren(el('p', { class: 'alerta erro' }, e.message)); return; }
    if (!c.ativa) $('#pagina').insertBefore(el('p', { class: 'alerta' }, 'Missão encerrada: somente consulta.'), $('#os-abas'));

    const h = lerHash();
    const validas = SECOES.filter(s => s[2]()).map(s => s[0]);
    secao = validas.includes(h.secao) ? h.secao : 'painel';
    if (secao === 'consulta') filtroCons = ['documental', 'pendencia', 'operacional', 'administrativa', 'mes', 'numeroOs', 'sei']
      .reduce((o, k) => { if (h[k]) o[k] = h[k]; return o; }, {});
    if (secao === 'pendencias') filtroPend = { situacao: h.situacao || 'ABERTAS' };
    await mostrar(secao);
    if (h.os) await executar(() => abrirOS(h.os));
  });
})();
