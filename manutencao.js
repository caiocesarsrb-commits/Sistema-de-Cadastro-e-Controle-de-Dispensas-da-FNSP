// ============================================================================
// manutencao.js — Telas de APAGAR e MOVIMENTAR efetivo e ordens de serviço.
// Usa as rotas de MANUTENCAO_DADOS.gs (API v1.3):
//   efetivo.excluir(.previa) · efetivo.movimentar(.previa)
//   os.excluir(.previa) · os.movimentar(.opcoes/.previa)
// Fluxo de toda operação: opções → PRÉVIA (não grava) → confirmação → execução.
//   • Apagar exige digitar APAGAR + senha do usuário (o servidor confere de novo).
//   • O mesmo envio usa sempre o mesmo idEnvio: clicar de novo após uma queda de
//     conexão NÃO repete a operação (o servidor devolve o resultado guardado).
//   • Se o servidor responder "NÃO repita a operação", a janela é travada.
// Carregar depois de app.js. Dados do servidor sempre entram como texto.
// ============================================================================
(function () {
  'use strict';
  const { el, campo, dataBR, avisar, modal } = APP;
  const { icone, ICONES } = UI;   // UI vem do componentes.js (carregar antes deste arquivo)
  const PRAZO_MS = 360000;   // o servidor cria um backup completo antes: pode levar alguns minutos
  const MAX_GRUPOS = 20;

  // Ícones extras (Lucide), textos fixos.
  ICONES.lixeira = [['path', { d: 'M3 6h18' }], ['path', { d: 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6' }], ['path', { d: 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' }],
    ['line', { x1: 10, x2: 10, y1: 11, y2: 17 }], ['line', { x1: 14, x2: 14, y1: 11, y2: 17 }]];
  ICONES.mover = [['path', { d: 'm16 3 4 4-4 4' }], ['path', { d: 'M20 7H4' }], ['path', { d: 'm8 21-4-4 4-4' }], ['path', { d: 'M4 17h16' }]];
  ICONES.bandeira = [['path', { d: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z' }], ['line', { x1: 4, x2: 4, y1: 22, y2: 15 }]];
  ICONES.checkLista = [['path', { d: 'm3 17 2 2 4-4' }], ['path', { d: 'm3 7 2 2 4-4' }], ['path', { d: 'M13 6h8' }], ['path', { d: 'M13 12h8' }], ['path', { d: 'M13 18h8' }]];
  if (!ICONES.olho) ICONES.olho = ICONES.eye;

  // ---------- Peças visuais ----------
  function kpis(pares) {
    return el('div', { class: 'manut-kpis' }, pares.filter(Boolean).map(([t, v, cls]) =>
      el('div', { class: 'manut-kpi ' + (cls || '') }, el('strong', {}, String(v == null ? 0 : v)), el('span', {}, t))));
  }

  function listaBloqueados(lista, total, formatar, titulo) {
    if (!total) return '';
    return el('details', { class: 'manut-bloq', open: true },
      el('summary', {}, total + ' ' + (titulo || 'registro(s) bloqueado(s) — não serão processados')),
      el('ul', {}, (lista || []).map(b => el('li', {}, formatar(b)))),
      total > (lista || []).length ? el('p', { class: 'manut-dica' }, 'Mostrando os primeiros ' + lista.length + '.') : '');
  }

  /** Grupo de opções (radio). opcoes: [[valor, texto, desabilitado]] */
  function escolha(rotulo, opcoes, padrao) {
    const nome = 'esc' + Math.random().toString(36).slice(2);
    const itens = opcoes.map(([v, t, des]) => {
      const r = el('input', { type: 'radio', name: nome, value: v, disabled: !!des });
      r.checked = v === padrao && !des;
      return el('label', { class: 'manut-opcao' + (des ? ' desabilitada' : '') }, r, el('span', {}, t));
    });
    if (!itens.some(l => l.querySelector('input').checked)) {
      const livre = itens.map(l => l.querySelector('input')).find(i => !i.disabled);
      if (livre) livre.checked = true;
    }
    return {
      node: el('fieldset', { class: 'manut-escopo' }, el('legend', {}, rotulo), itens),
      valor: () => { const i = itens.map(l => l.querySelector('input')).find(x => x.checked); return i ? i.value : ''; }
    };
  }

  function seletorMissao(missoes, padrao) {
    const s = el('select', {}, el('option', { value: '' }, '— escolha a missão —'),
      missoes.map(m => el('option', { value: m.idMissao }, m.nome)));
    s.value = padrao && missoes.some(m => m.idMissao === padrao) ? padrao : '';
    return s;
  }

  /** Nome da operação no destino (OS): manter, usar o nome da missão de destino ou renomear. */
  function seletorNome() {
    const modo = el('select', { 'aria-label': 'Nome da operação no destino' },
      el('option', { value: 'manter' }, 'Manter o nome atual'),
      el('option', { value: 'destino' }, 'Usar o nome da missão de destino'),
      el('option', { value: 'novo' }, 'Renomear para…'));
    const novo = el('input', { maxlength: 80, placeholder: 'Novo nome da operação', hidden: true, 'aria-label': 'Novo nome da operação' });
    modo.addEventListener('change', () => { novo.hidden = modo.value !== 'novo'; if (!novo.hidden) novo.focus(); });
    return {
      node: el('div', { class: 'manut-nome' }, modo, novo),
      ler() {
        if (modo.value === 'destino') return { usarNomeDestino: true };
        if (modo.value === 'novo') {
          const v = novo.value.trim();
          if (!v) throw new Error('Informe o novo nome da operação.');
          if (v.length > 80) throw new Error('O nome da operação deve ter no máximo 80 caracteres.');
          return { novaOperacao: v };
        }
        return {};
      }
    };
  }

  function resultado(pares, idBackup, extra) {
    return el('div', { class: 'manut-resultado' },
      el('p', { class: 'alerta ok manut-ok' }, icone('ok', 16), 'Operação concluída.'),
      kpis(pares),
      idBackup ? el('p', { class: 'manut-dica' }, 'Backup de segurança criado antes da operação: ', el('code', {}, idBackup),
        ' (pode ser restaurado em Sistema → Backups).') : '',
      extra || '');
  }

  // ---------- Motor comum: opções → prévia → confirmação → execução ----------
  /**
   * cfg: { titulo, apagar, corpo, lerDados(), rotaPrevia, rotaFinal, rotuloConfirmar,
   *        desenharPrevia(r, dados) → {node, aptos}, pergunta(previa), desenharResultado(r),
   *        sucesso(r) → texto, depois() }
   */
  function operacao(cfg) {
    const areaPrevia = el('div', { class: 'manut-previa' },
      el('p', { class: 'manut-dica' }, 'Clique em "Ver prévia" para conferir exatamente o que será feito. A prévia não grava nada.'));
    const texto = el('input', { autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'APAGAR' });
    const senha = el('input', { type: 'password', autocomplete: 'current-password', maxlength: 128 });
    const confirmacao = el('div', { class: 'manut-confirmacao', hidden: true },
      cfg.apagar
        ? [el('p', { class: 'alerta erro' }, 'Exclusão DEFINITIVA: as linhas saem da planilha. Para confirmar, digite APAGAR e a sua senha.'),
          el('div', { class: 'grade' }, campo('Digite APAGAR', texto), campo('Sua senha', senha))]
        : el('p', { class: 'alerta' }, 'Os registros são copiados para o destino, conferidos e só então removidos desta missão. ' +
          'Um backup completo desta missão é criado antes.'));
    const status = el('div', { class: 'manut-status', 'aria-live': 'polite' });
    const btPrevia = el('button', { type: 'button', class: 'secundario' }, icone('olho', 16), 'Ver prévia');
    const btOk = el('button', { type: 'button', class: cfg.apagar ? 'perigo' : '', disabled: true },
      icone(cfg.apagar ? 'lixeira' : 'mover', 16), cfg.rotuloConfirmar);

    const d = modal(cfg.titulo, el('div', { class: 'manut' }, cfg.corpo, areaPrevia, confirmacao, status), [btPrevia, btOk]);
    d.classList.add('manut-dialog');
    const fechar = d.querySelector('.acoes > button');

    let previa = null, dadosPrevia = null, versao = 0, ocupado = false, travado = false;
    const ids = {};
    const idEnvio = dados => { const k = JSON.stringify(dados); return (ids[k] = ids[k] || API.novoIdEnvio()); };

    const podeConfirmar = () => !travado && !ocupado && !!previa && previa.aptos > 0 &&
      (!cfg.apagar || (texto.value.trim().toUpperCase() === 'APAGAR' && senha.value.length > 0));
    function atualizarBotoes() {
      btOk.disabled = !podeConfirmar();
      btPrevia.disabled = travado || ocupado;
      if (fechar) fechar.disabled = ocupado;
    }
    function invalidar() {
      versao++;
      if (!previa) return;
      previa = null; dadosPrevia = null; confirmacao.hidden = true;
      areaPrevia.replaceChildren(el('p', { class: 'manut-dica' }, 'As opções mudaram. Gere a prévia novamente.'));
      atualizarBotoes();
    }
    cfg.corpo.addEventListener('change', invalidar);
    cfg.corpo.addEventListener('input', invalidar);
    texto.addEventListener('input', atualizarBotoes);
    senha.addEventListener('input', atualizarBotoes);
    d.addEventListener('cancel', ev => { if (ocupado) ev.preventDefault(); });

    async function trabalhar(fn) {
      ocupado = true; atualizarBotoes(); document.body.classList.add('carregando');
      try { await fn(); } finally { ocupado = false; document.body.classList.remove('carregando'); atualizarBotoes(); }
    }

    btPrevia.addEventListener('click', () => trabalhar(async () => {
      let dados;
      try { dados = cfg.lerDados(); } catch (e) { avisar(e.message, 'erro'); return; }
      const v = versao;
      areaPrevia.replaceChildren(el('p', { class: 'manut-dica' }, 'Calculando a prévia…'));
      try {
        const r = await API.chamar(cfg.rotaPrevia, dados);
        if (v !== versao) return;                       // as opções mudaram durante a consulta
        const p = cfg.desenharPrevia(r, dados);
        previa = p; dadosPrevia = dados;
        areaPrevia.replaceChildren(p.node);
        confirmacao.hidden = !(p.aptos > 0);
        if (p.aptos > 0 && cfg.apagar) texto.focus();
      } catch (e) {
        areaPrevia.replaceChildren(el('p', { class: 'alerta erro' }, e.message));
      }
    }));

    btOk.addEventListener('click', () => {
      if (!podeConfirmar()) return;
      if (!confirm(cfg.pergunta(previa))) return;
      trabalhar(async () => {
        const dados = Object.assign({}, dadosPrevia, { confirmar: true });
        const id = idEnvio(dados);                       // a senha não entra na assinatura do envio
        if (cfg.apagar) { dados.textoConfirmacao = texto.value.trim().toUpperCase(); dados.senha = senha.value; }
        status.replaceChildren(el('p', { class: 'alerta' }, icone('relogio', 15),
          ' Processando… Primeiro é criado um backup completo da missão; isso pode levar alguns minutos. Não feche esta janela.'));
        try {
          const r = await API.chamar(cfg.rotaFinal, dados, { escrita: true, idEnvio: id, prazoMs: PRAZO_MS });
          travado = true; senha.value = '';
          btPrevia.hidden = true; btOk.hidden = true; confirmacao.hidden = true;
          status.replaceChildren(cfg.desenharResultado(r));
          avisar(cfg.sucesso(r));
          if (cfg.depois) Promise.resolve(cfg.depois()).catch(() => {});
        } catch (e) {
          if (/N[ÃA]O repita/i.test(e.message)) {
            travado = true; senha.value = ''; btOk.hidden = true; btPrevia.hidden = true;
            status.replaceChildren(el('p', { class: 'alerta erro' }, e.message));
            if (cfg.depois) Promise.resolve(cfg.depois()).catch(() => {});
            return;
          }
          if (e.codigo === 'REDE' || e.codigo === 'EM_ANDAMENTO') {
            status.replaceChildren(el('p', { class: 'alerta erro' },
              (e.codigo === 'REDE' ? 'A resposta do servidor não chegou. ' : 'A operação ainda está em processamento. ') +
              'Aguarde 1 a 2 minutos e clique de novo em "' + cfg.rotuloConfirmar + '": o sistema reconhece o mesmo envio e NÃO repete a operação.'));
            return;
          }
          if (e.codigo === 'CREDENCIAIS') { senha.value = ''; senha.focus(); }
          status.replaceChildren(el('p', { class: 'alerta erro' }, e.message));
        }
      });
    });
    return d;
  }

  // ============================================================================
  // EFETIVO
  // o = { selecionados:[ID_EFETIVO], filtros:{...}, encontrados:N, missoes:[{idMissao,nome}], depois() }
  // ============================================================================
  function escopoEfetivo(o, verbo) {
    const n = o.selecionados.length;
    return escolha('Quais profissionais ' + verbo + '?', [
      ['sel', 'Profissionais marcados na lista (' + n + ')', !n],
      ['filtros', 'Resultado da pesquisa atual (' + (o.encontrados || 0) + ' registro(s))', !o.encontrados],
      ['todos', 'TODO o efetivo da missão (ativos e inativos)']
    ], n ? 'sel' : 'filtros');
  }
  function selecaoEfetivo(valor, o) {
    if (valor === 'sel') return { ids: o.selecionados.slice() };
    if (valor === 'filtros') return { filtros: Object.assign({}, o.filtros) };
    if (valor === 'todos') return { todos: true };
    throw new Error('Escolha quais profissionais.');
  }
  function previaEfetivo(r, verbo) {
    const s = r.resumo || {};
    return {
      aptos: s.aptos || 0,
      node: el('div', {},
        r.destino ? el('p', { class: 'manut-destino' }, icone('bandeira', 15), 'Destino: ', el('b', {}, r.destino.nome)) : '',
        kpis([['Selecionados', s.selecionados], [verbo, s.aptos, 'destaque'], ['Ativos', s.ativos], ['Inativos', s.inativos],
          ['Dispensas', s.dispensas], ['Apresentações', s.apresentacoes], ['Registros médicos', s.registrosMedicos],
          ['Bloqueados', s.bloqueados, s.bloqueados ? 'atencao' : '']]),
        s.naoEncontrados ? el('p', { class: 'alerta' }, s.naoEncontrados + ' registro(s) marcado(s) não foram encontrados (podem ter sido alterados). Atualize a lista.') : '',
        !s.aptos ? el('p', { class: 'alerta erro' }, 'Nenhum profissional pode ser processado com estas opções.') : '',
        listaBloqueados(s.listaBloqueados, s.bloqueados, b => 'CIM ' + b.cim + ' · ' + b.nome + ' — ' + b.motivo))
    };
  }

  function apagarEfetivo(o) {
    if (!o.selecionados.length && !o.encontrados) { avisar('Não há profissionais na lista para apagar.', 'erro'); return; }
    const esc = escopoEfetivo(o, 'apagar');
    const disp = el('input', { type: 'checkbox' });
    const corpo = el('div', {},
      el('p', { class: 'alerta erro' }, 'Os registros saem DEFINITIVAMENTE da planilha da missão. Antes, é criado um backup completo e validado; se o backup falhar, nada é apagado.'),
      esc.node,
      el('label', { class: 'linha manut-check' }, disp, ' Apagar também as dispensas, apresentações e registros médicos desses profissionais'),
      el('p', { class: 'manut-dica' }, 'Sem esta opção, quem tiver dispensa registrada fica bloqueado e não é apagado.'));
    operacao({
      titulo: 'Apagar efetivo', apagar: true, corpo,
      rotaPrevia: 'efetivo.excluir.previa', rotaFinal: 'efetivo.excluir', rotuloConfirmar: 'Apagar definitivamente',
      lerDados: () => Object.assign(selecaoEfetivo(esc.valor(), o), { apagarDispensas: disp.checked }),
      desenharPrevia: r => previaEfetivo(r, 'Serão apagados'),
      pergunta: p => 'Apagar DEFINITIVAMENTE ' + p.aptos + ' profissional(is)?\n\nA exclusão só pode ser desfeita restaurando o backup.',
      desenharResultado: r => resultado([['Apagados', r.apagados, 'destaque'], ['Dispensas apagadas', r.dispensasApagadas],
        ['Bloqueados', r.totalBloqueados], ['Não encontrados', r.naoEncontrados]], r.idBackup,
        listaBloqueados(r.bloqueados, r.totalBloqueados, b => 'CIM ' + b.cim + ' · ' + b.nome + ' — ' + b.motivo, 'registro(s) não apagado(s)')),
      sucesso: r => r.apagados + ' profissional(is) apagado(s).',
      depois: o.depois
    });
  }

  function moverEfetivo(o) {
    if (!o.missoes.length) { avisar('Não há outra missão ATIVA para receber o efetivo.', 'erro'); return; }
    if (!o.selecionados.length && !o.encontrados) { avisar('Não há profissionais na lista para mover.', 'erro'); return; }
    const esc = escopoEfetivo(o, 'mover');
    const destino = seletorMissao(o.missoes);
    const disp = el('input', { type: 'checkbox' });
    const corpo = el('div', {},
      esc.node,
      el('div', { class: 'grade' }, campo('Missão de destino', destino, true)),
      el('label', { class: 'linha manut-check' }, disp, ' Levar junto as dispensas, apresentações e registros médicos'),
      el('p', { class: 'manut-dica' }, 'Sem esta opção, quem tiver dispensa registrada fica bloqueado. CIM que já existe no destino nunca é movido.'));
    operacao({
      titulo: 'Mover efetivo para outra missão', apagar: false, corpo,
      rotaPrevia: 'efetivo.movimentar.previa', rotaFinal: 'efetivo.movimentar', rotuloConfirmar: 'Mover agora',
      lerDados: () => {
        if (!destino.value) throw new Error('Escolha a missão de destino.');
        return Object.assign(selecaoEfetivo(esc.valor(), o), { idMissaoDestino: destino.value, levarDispensas: disp.checked });
      },
      desenharPrevia: r => previaEfetivo(r, 'Serão movidos'),
      pergunta: p => 'Mover ' + p.aptos + ' profissional(is) para outra missão?\n\nEles deixarão de aparecer nesta missão.',
      desenharResultado: r => resultado([['Movidos', r.movidos, 'destaque'], ['Dispensas movidas', r.dispensasMovidas],
        ['Bloqueados', r.totalBloqueados], ['Não encontrados', r.naoEncontrados]], r.idBackup,
        el('div', {},
          r.destino ? el('p', { class: 'manut-destino' }, icone('bandeira', 15), 'Destino: ', el('b', {}, r.destino.nome)) : '',
          listaBloqueados(r.bloqueados, r.totalBloqueados, b => 'CIM ' + b.cim + ' · ' + b.nome + ' — ' + b.motivo, 'registro(s) não movido(s)'))),
      sucesso: r => r.movidos + ' profissional(is) movido(s)' + (r.destino ? ' para ' + r.destino.nome : '') + '.',
      depois: o.depois
    });
  }

  // ============================================================================
  // ORDENS DE SERVIÇO
  // o = { selecionados:[ID_OS], filtros:{...}, encontrados:N, operacoes:[nome], depois() }
  // ============================================================================
  function previaResumoOS(s, verbo) {
    return el('div', {},
      kpis([['Selecionadas', s.selecionadas], [verbo, s.aptas, 'destaque'], ['Pendências', s.pendencias], ['Documentos', s.documentos],
        ['Arquivos no Drive', s.arquivosNoDrive], ['Histórico', s.historico], ['Bloqueadas', s.bloqueadas, s.bloqueadas ? 'atencao' : '']]),
      s.naoEncontradas ? el('p', { class: 'alerta' }, s.naoEncontradas + ' OS marcada(s) não foram encontradas. Atualize a lista.') : '',
      (s.porOperacao || []).length ? el('p', { class: 'manut-dica' }, 'Por operação: ' +
        s.porOperacao.map(x => (x.operacao || '(sem operação)') + ' (' + x.quantidade + ')').join(' · ')) : '',
      (s.amostra || []).length ? el('details', { class: 'manut-amostra' },
        el('summary', {}, 'Ver ' + (s.aptas > s.amostra.length ? 'as primeiras ' + s.amostra.length : 'as ' + s.amostra.length) + ' OS'),
        el('ul', {}, s.amostra.map(a => el('li', {}, 'OS ' + a.numeroOs + ' · ' + (a.operacao || '—') + ' · ' + (dataBR(a.data) || '—'))))) : '',
      listaBloqueados(s.listaBloqueadas, s.bloqueadas, b => 'OS ' + b.numeroOs + ' — ' + b.motivo, 'OS bloqueada(s) — não serão processadas'));
  }

  function apagarOS(o) {
    const n = o.selecionados.length, ops = (o.operacoes || []).filter(Boolean);
    const opSel = el('select', { 'aria-label': 'Operação' }, el('option', { value: '' }, '— escolha a operação —'), ops.map(v => el('option', { value: v }, v)));
    const esc = escolha('Quais ordens de serviço apagar?', [
      ['sel', 'OS marcadas na lista (' + n + ')', !n],
      ['filtros', 'Resultado da pesquisa atual (' + (o.encontrados || 0) + ' OS)', !o.encontrados],
      ['operacao', 'Todas as OS de uma operação', !ops.length],
      ['todos', 'TODAS as ordens de serviço da missão']
    ], n ? 'sel' : 'filtros');
    const blocoOp = el('div', { class: 'grade', hidden: true }, campo('Operação', opSel, true));
    esc.node.addEventListener('change', () => { blocoOp.hidden = esc.valor() !== 'operacao'; });
    blocoOp.hidden = esc.valor() !== 'operacao';
    const corpo = el('div', {},
      el('p', { class: 'alerta erro' }, 'As OS, suas pendências, documentos e histórico saem DEFINITIVAMENTE da planilha. ' +
        'Os arquivos anexados no Drive são preservados. Um backup completo e validado é criado antes.'),
      esc.node, blocoOp);
    operacao({
      titulo: 'Apagar ordens de serviço', apagar: true, corpo,
      rotaPrevia: 'os.excluir.previa', rotaFinal: 'os.excluir', rotuloConfirmar: 'Apagar definitivamente',
      lerDados: () => {
        const v = esc.valor();
        if (v === 'sel') return { ids: o.selecionados.slice() };
        if (v === 'filtros') return { filtros: Object.assign({}, o.filtros) };
        if (v === 'operacao') { if (!opSel.value) throw new Error('Escolha a operação.'); return { operacao: opSel.value }; }
        if (v === 'todos') return { todos: true };
        throw new Error('Escolha quais ordens de serviço.');
      },
      desenharPrevia: r => ({ aptos: (r.resumo || {}).aptas || 0, node: el('div', {}, previaResumoOS(r.resumo || {}, 'Serão apagadas'),
        !(r.resumo || {}).aptas ? el('p', { class: 'alerta erro' }, 'Nenhuma ordem de serviço encontrada com estes critérios.') : '') }),
      pergunta: p => 'Apagar DEFINITIVAMENTE ' + p.aptos + ' ordem(ns) de serviço?\n\nA exclusão só pode ser desfeita restaurando o backup.',
      desenharResultado: r => resultado([['OS apagadas', r.apagadas, 'destaque'], ['Pendências apagadas', r.pendenciasApagadas],
        ['Documentos apagados', r.documentosApagados], ['Arquivos preservados no Drive', r.arquivosPreservadosNoDrive],
        ['Não encontradas', r.naoEncontradas]], r.idBackup),
      sucesso: r => r.apagadas + ' ordem(ns) de serviço apagada(s).',
      depois: o.depois
    });
  }

  /** Carrega as opções no servidor; chamar dentro de APP.executar. */
  async function moverOS(o) {
    const op = await API.chamar('os.movimentar.opcoes', {});
    if (!op.missoes.length) { avisar('Não há outra missão ATIVA para receber as ordens de serviço.', 'erro'); return; }
    if (!op.operacoes.length) { avisar('Não há ordens de serviço nesta missão.', 'erro'); return; }
    const n = o.selecionados.length;
    const nomeMissao = id => (op.missoes.find(m => m.idMissao === id) || {}).nome || '';

    const esc = escolha('Quais ordens de serviço mover?', [
      ['oper', 'Por operação (cada operação pode ir para uma missão diferente)'],
      ['sel', 'OS marcadas na lista (' + n + ')', !n],
      ['filtros', 'Resultado da pesquisa atual (' + (o.encontrados || 0) + ' OS)', !o.encontrados]
    ], n ? 'sel' : 'oper');

    // Bloco simples: um único destino
    const destino = seletorMissao(op.missoes);
    const nome = seletorNome();
    const blocoSimples = el('div', { class: 'grade' }, campo('Missão de destino', destino), campo('Nome da operação no destino', nome.node));

    // Bloco por operação: uma linha por operação
    const linhas = op.operacoes.map(x => {
      const semNome = !x.operacao;
      const chk = el('input', { type: 'checkbox', disabled: semNome, 'aria-label': 'Mover a operação ' + (x.operacao || '(sem operação)') });
      const dest = seletorMissao(op.missoes, x.sugestao && x.sugestao.idMissao);
      const nm = seletorNome();
      const tr = el('tr', {},
        el('td', { 'data-label': 'Mover' }, chk),
        el('td', { 'data-label': 'Operação' }, el('b', {}, x.operacao || '(sem operação)'),
          x.daMissaoAtual ? el('small', { class: 'manut-tag' }, 'operação desta missão') : '',
          x.sugestao ? el('small', { class: 'manut-tag sug' }, 'sugestão: ' + x.sugestao.nome) : '',
          semNome ? el('small', { class: 'manut-tag' }, 'use a seleção na lista') : ''),
        el('td', { 'data-label': 'OS' }, String(x.quantidade)),
        el('td', { 'data-label': 'Destino' }, dest),
        el('td', { 'data-label': 'Nome no destino' }, nm.node));
      return { x, chk, dest, nm, tr };
    });
    const marcar = filtro => { linhas.forEach(l => { if (!l.chk.disabled) l.chk.checked = filtro(l); }); corpo.dispatchEvent(new Event('change')); };
    const blocoOper = el('div', { class: 'manut-operacoes' },
      el('div', { class: 'botoes' },
        el('button', { type: 'button', class: 'secundario', onclick: () => marcar(l => !!l.x.sugestao) }, 'Marcar as que têm sugestão'),
        el('button', { type: 'button', class: 'secundario', onclick: () => marcar(() => false) }, 'Desmarcar todas')),
      el('div', { class: 'rolagem' }, el('table', { class: 'tabela-cartao manut-tabela' },
        el('thead', {}, el('tr', {}, ['Mover', 'Operação', 'OS', 'Destino', 'Nome no destino'].map(t => el('th', {}, t)))),
        el('tbody', {}, linhas.map(l => l.tr)))),
      el('p', { class: 'manut-dica' }, 'A sugestão de destino vem do nome da operação. Máximo de ' + MAX_GRUPOS + ' operações por vez.'));

    const mostrarBlocos = () => { const v = esc.valor(); blocoOper.hidden = v !== 'oper'; blocoSimples.hidden = v === 'oper'; };
    esc.node.addEventListener('change', mostrarBlocos);

    const corpo = el('div', {},
      el('p', { class: 'manut-dica' }, 'Missão atual: ', el('b', {}, op.missaoAtual.nome), '. As OS vão com suas pendências, documentos e histórico. ' +
        'Número de OS que já existe no destino não é movido.'),
      esc.node, blocoSimples, blocoOper);
    mostrarBlocos();

    operacao({
      titulo: 'Mover ordens de serviço para outra missão', apagar: false, corpo,
      rotaPrevia: 'os.movimentar.previa', rotaFinal: 'os.movimentar', rotuloConfirmar: 'Mover agora',
      lerDados: () => {
        const v = esc.valor();
        if (v === 'oper') {
          const marc = linhas.filter(l => l.chk.checked);
          if (!marc.length) throw new Error('Marque ao menos uma operação.');
          if (marc.length > MAX_GRUPOS) throw new Error('Máximo de ' + MAX_GRUPOS + ' operações por vez.');
          return { grupos: marc.map(l => {
            if (!l.dest.value) throw new Error('Escolha o destino da operação ' + l.x.operacao + '.');
            return Object.assign({ operacao: l.x.operacao, idMissaoDestino: l.dest.value }, l.nm.ler());
          }) };
        }
        if (!destino.value) throw new Error('Escolha a missão de destino.');
        const base = v === 'sel' ? { ids: o.selecionados.slice() } : { filtros: Object.assign({}, o.filtros) };
        return { grupos: [Object.assign(base, { idMissaoDestino: destino.value }, nome.ler())] };
      },
      desenharPrevia: (r, dados) => {
        const grupos = r.grupos || [];
        const aptos = grupos.reduce((s, g) => s + ((g.resumo || {}).aptas || 0), 0);
        return {
          aptos,
          node: el('div', {},
            grupos.map((g, i) => {
              const pedido = dados.grupos[i] || {};
              const novoNome = pedido.usarNomeDestino ? g.destino.nome : (pedido.novaOperacao || '');
              return el('section', { class: 'manut-grupo' },
                el('h3', {}, pedido.operacao ? pedido.operacao : (pedido.ids ? 'OS marcadas' : 'Resultado da pesquisa'),
                  el('span', { class: 'manut-seta' }, icone('seta', 14)), g.destino.nome),
                novoNome ? el('p', { class: 'manut-dica' }, 'A operação passará a se chamar: ', el('b', {}, novoNome)) : '',
                previaResumoOS(g.resumo || {}, 'Serão movidas'));
            }),
            !aptos ? el('p', { class: 'alerta erro' }, 'Nenhuma ordem de serviço pode ser movida com estas opções.') : '')
        };
      },
      pergunta: p => 'Mover ' + p.aptos + ' ordem(ns) de serviço para outra missão?\n\nElas deixarão de aparecer nesta missão.',
      desenharResultado: r => {
        const grupos = r.grupos || [];
        const erros = grupos.filter(g => g.erro);
        return resultado([['OS movidas', r.movidas, 'destaque'], ['Grupos', grupos.length], ['Grupos com erro', erros.length, erros.length ? 'atencao' : '']],
          r.idBackup,
          el('ul', { class: 'manut-lista-grupos' }, grupos.map(g => el('li', { class: g.erro ? 'erro' : '' },
            g.erro ? (nomeMissao(g.idMissaoDestino) || 'Destino') + ': ' + g.erro
              : (g.nomeDestino || nomeMissao(g.idMissaoDestino)) + ': ' + g.movidas + ' OS movida(s), ' + (g.pendencias || 0) + ' pendência(s), ' +
                (g.documentos || 0) + ' documento(s)' + (g.totalBloqueadas ? ', ' + g.totalBloqueadas + ' bloqueada(s)' : '')))));
      },
      sucesso: r => r.movidas + ' ordem(ns) de serviço movida(s).',
      depois: o.depois
    });
  }

  window.MANUT = { apagarEfetivo, moverEfetivo, apagarOS, moverOS };
})();
