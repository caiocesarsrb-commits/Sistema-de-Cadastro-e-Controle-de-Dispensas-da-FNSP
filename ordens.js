(function () {
  'use strict';
  const { $, el, campo, tabela, dataBR, hojeISO, avisar, executar, modal, iniciarPagina, carregarScript,
    icone, estadoVazio, paginador, graficoBarras, graficoEvolucao } = APP;
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const p2 = n => String(n).padStart(2, '0');
  const ANEXO_MAX = 3000000;

  let ctx, opc = null, secao = 'painel', dlgOS = null;
  let filtroCons = {}, pagCons = 1, porPagCons = 10, ordemCons = 'data_desc', avancadoAberto = false;
  let filtroPend = { situacao: 'ABERTAS' }, pagPend = 1, porPagPend = 10;
  let filtroDoc = { documental: 'INCOMPLETA' }, pagDoc = 1, porPagDoc = 10;
  let calAno = 0, calMes = 0, calOperacao = '';
  let relUltimo = null;
  // Seleção para apagar / mover OS (MANUTENCAO_DADOS.gs). Vale entre páginas; nova pesquisa limpa.
  const selOS = new Set();
  let consEncontradas = 0, aoMudarSelecao = null;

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
  /** O servidor pagina com tamanho fixo; aqui buscamos todas as páginas e a paginação visual (10/15/20/50) é feita na tela. */
  async function buscarTodas(rota, dados, chave) {
    const todas = [];
    let pagina = 1, paginas = 1;
    do {
      const r = await API.chamar(rota, Object.assign({}, dados, { pagina }));
      (r[chave] || []).forEach(x => todas.push(x));
      paginas = r.paginas || 1;
      pagina = (r.pagina || pagina) + 1;
    } while (pagina <= paginas && pagina <= 100);
    return todas;
  }
  const acoesFiltro = rotuloBotao => el('div', { class: 'filtros-acoes' },
    el('button', { type: 'submit' }, icone('search', 16), rotuloBotao || 'Pesquisar'),
    el('button', { type: 'reset', class: 'secundario' }, 'Limpar'));
  /** Recorta a página atual de uma lista e garante que o número da página é válido. */
  function recortar(lista, pagina, porPagina) {
    const paginas = Math.max(1, Math.ceil(lista.length / porPagina));
    const pag = Math.min(Math.max(1, pagina), paginas);
    return { pagina: pag, itens: lista.slice((pag - 1) * porPagina, pag * porPagina) };
  }
  function baixar(nome, conteudo, tipo) {
    const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    const a = document.createElement('a'); a.href = url; a.download = nome;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  const pode = p => ctx.ativa && ctx.pode(p);
  const podeManutOS = () => pode('os.excluir') || pode('os.movimentar');

  // ---------- Navegação entre seções ----------
  const SECOES = [
    ['painel', 'Painel de OS', () => ctx.pode('os.ver')],
    ['cadastrar', 'Cadastrar OS', () => pode('os.editar')],
    ['consulta', 'Consultar OS', () => ctx.pode('os.ver')],
    ['pendencias', 'Controle de pendências', () => ctx.pode('os.ver')],
    ['documentacao', 'Controle de documentação', () => ctx.pode('os.ver')],
    ['calendario', 'Calendário operacional', () => ctx.pode('os.ver')],
    ['relatorios', 'Relatórios', () => ctx.pode('os.ver')],
    ['historico', 'Histórico de alterações', () => ctx.pode('os.ver')],
    ['importar', 'Importar planilha', () => pode('os.importar')]
  ];
  const SEC = {};
  const ICONE_ABA = { painel: 'dash', cadastrar: 'maisCirculo', consulta: 'search', pendencias: 'alerta', documentacao: 'checkLista',
    calendario: 'calendar', relatorios: 'grafico', historico: 'historico', importar: 'enviar' };

  function desenharAbas() {
    $('#os-abas').replaceChildren(...SECOES.filter(s => s[2]()).map(s =>
      el('button', { type: 'button', class: 'aba' + (s[0] === secao ? ' ativa' : ''), role: 'tab',
        'aria-selected': String(s[0] === secao), onclick: () => mostrar(s[0]) }, icone(ICONE_ABA[s[0]], 16), s[1])));
  }
  async function mostrar(id) {
    secao = id;
    try { history.replaceState(null, '', '#secao=' + id); } catch (e) { /* sem histórico */ }
    desenharAbas();
    await executar(() => SEC[id]());
  }
  const atualizar = () => mostrar(secao);
  const irPara = (id, filtros) => {
    if (id === 'consulta') { filtroCons = filtros || {}; pagCons = 1; }
    if (id === 'pendencias') { filtroPend = Object.assign({ situacao: 'ABERTAS' }, filtros || {}); pagPend = 1; }
    if (id === 'documentacao') { filtroDoc = filtros || {}; pagDoc = 1; }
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
      pode('os.pendencias') && el('button', { class: 'secundario', onclick: () => tratarPendencia(p, o) },
        p.aberta ? 'Tratar' : 'Reabrir')]);
    const docLinhas = r.documentos.map(d => [d.tipo === 'RELATORIO_EMBARQUE' ? 'Relatório de embarque' : 'Outro documento',
      d.identificacao || '—', seloCor(rotulo('relatorio', d.status), COR_REL[d.status]), d.nomeArquivo || '—',
      (d.dataInclusao || '—') + (d.usuarioInclusao ? ' · CIM ' + d.usuarioInclusao : ''), [
        d.temArquivo && el('button', { class: 'secundario', onclick: () => executar(() => baixarDoc(d)) }, 'Baixar'),
        pode('os.documentos') && el('button', { class: 'secundario', onclick: () => docModal(o, d) }, 'Atualizar')]]);
    const histLinhas = r.historico.map(h => [h.dataHora, 'CIM ' + h.usuario, h.acao, el('span', { class: 'quebra' }, resumir(h.detalhe, 300))]);

    const conteudo = el('div', {},
      el('div', { class: 'os-situacoes' }, seloOp(o), seloDoc(o), seloAdm(o)),
      el('dl', { class: 'detalhe' }, dl.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v === '' || v == null ? '—' : String(v))])),
      el('div', { class: 'os-bloco' }, el('h3', {}, 'Pendências (' + r.pendencias.length + ')'),
        tab(['Tipo', 'Descrição', 'Responsável', 'Prazo', 'Situação', 'Providência', 'Ações'], pendLinhas, 'Nenhuma pendência registrada.'),
        pode('os.pendencias') && el('button', { class: 'secundario', onclick: () => novaPendencia(o) }, 'Nova pendência')),
      el('div', { class: 'os-bloco' }, el('h3', {}, 'Relatório de embarque e documentos (' + r.documentos.length + ')'),
        tab(['Tipo', 'Identificação', 'Situação', 'Arquivo', 'Inclusão', 'Ações'], docLinhas, 'Nenhum documento registrado.'),
        pode('os.documentos') && el('button', { class: 'secundario', onclick: () => docModal(o, null) }, 'Registrar relatório / anexar documento')),
      el('div', { class: 'os-bloco' }, el('h3', {}, 'Histórico da OS'),
        tab(['Data/hora', 'Usuário', 'Ação', 'Detalhe'], histLinhas, 'Sem histórico.')));

    const cancelada = o.operacional === 'CANCELADA';
    const acoes = [
      pode('os.editar') && el('button', { onclick: () => executar(() => editarOS(o.id)) }, 'Editar'),
      pode('os.cancelar') && el('button', { class: cancelada ? 'secundario' : 'perigo', onclick: () => cancelarOS(o, cancelada) },
        cancelada ? 'Reativar movimentação' : 'Cancelar movimentação')];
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

  // ---------- Alertas (Painel e Pendências) em cartões ----------
  function tabelaAlertas(itens) {
    if (!itens.length) return estadoVazio('ok', 'Nenhuma pendência operacional identificada', 'Não há situações exigindo atenção neste momento.');
    return el('div', { class: 'os-alertas' }, itens.map(i => APP.cartaoAlerta(i, linkOS(i.idOs, i.numeroOs))));
  }

  // ---------- 1. Painel ----------
  const MES_ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const contar = (lista, chave) => { const m = {}; lista.forEach(o => { const k = chave(o) || '—'; m[k] = (m[k] || 0) + 1; }); return m; };
  const maiorPrimeiro = (a, b) => b.valor - a.valor;

  /** Gráficos calculados somente sobre as OS reais da missão (nenhum dado é inventado). */
  function graficosOS(todas) {
    const barrasOp = Object.entries(contar(todas, o => o.operacional)).map(([k, v]) => ({
      rotulo: rotulo('operacional', k), valor: v, cor: COR_OP[k] || 'cinza', onclick: () => irPara('consulta', { operacional: k }) })).sort(maiorPrimeiro);
    const barrasMod = Object.entries(contar(todas, o => o.modalidade)).map(([k, v]) => ({
      rotulo: k, valor: v, cor: 'verde', onclick: () => irPara('consulta', { modalidade: k }) })).sort(maiorPrimeiro);
    const barrasDoc = Object.entries(contar(todas, o => o.documental)).map(([k, v]) => ({
      rotulo: rotulo('documental', k), valor: v, cor: COR_DOC[k] || 'cinza', onclick: () => irPara('consulta', { documental: k }) })).sort(maiorPrimeiro);
    const meses = contar(todas.filter(o => o.data), o => String(o.data).slice(0, 7));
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
    const bloco = (t, conteudo) => el('section', { class: 'painel' }, el('h3', {}, t), conteudo);
    return el('div', { class: 'os-graficos' },
      bloco('OS por situação operacional', graficoBarras(barrasOp, 'Não há ordens de serviço cadastradas.')),
      bloco('OS por modalidade', graficoBarras(barrasMod, 'Não há ordens de serviço cadastradas.')),
      bloco('Evolução das movimentações por mês', graficoEvolucao(pontos, 'Não há movimentações com data registrada.')),
      bloco('Situação documental', graficoBarras(barrasDoc, 'Não há ordens de serviço cadastradas.')));
  }

  SEC.painel = async function () {
    const [r, todas] = await Promise.all([API.chamar('os.painel', {}),
      buscarTodas('os.listar', { filtros: {}, ordem: 'data_desc' }, 'ordens').catch(() => null)]);
    const k = r.indicadores, mes = r.hoje.slice(0, 7);
    const card = (t, v, cor, ir, ic, apoio) => el('button', { type: 'button', class: 'os-kpi k-' + cor, onclick: () => ir() },
      el('span', { class: 'os-kpi-topo' }, el('span', { class: 'os-kpi-ico', 'aria-hidden': 'true' }, icone(ic, 17)), t),
      el('strong', {}, String(v || 0)), apoio ? el('small', {}, apoio) : '');
    const emAndamento = todas ? todas.filter(o => o.operacional === 'EM_ANDAMENTO').length : null;
    const docCompleta = todas ? todas.filter(o => o.documental === 'COMPLETA').length : null;
    $('#os-conteudo').replaceChildren(
      el('p', { class: 'os-subtitulo' }, 'Indicadores calculados sobre os registros da missão selecionada. Clique em um indicador para ver a relação.'),
      el('div', { class: 'os-kpis' },
        card('Total de OS cadastradas', k.total, 'verde', () => irPara('consulta', {}), 'prancheta'),
        card('OS registradas no mês', k.noMes, 'verde', () => irPara('consulta', { mes }), 'calendar', 'Mês de ' + MESES[Number(mes.slice(5)) - 1]),
        emAndamento === null ? '' : card('OS em andamento', emAndamento, 'laranja', () => irPara('consulta', { operacional: 'EM_ANDAMENTO' }), 'andamento'),
        card('Movimentações futuras', k.futuras, 'azul', () => irPara('consulta', { operacional: 'FUTURA' }), 'calendarioRelogio'),
        card('Movimentações realizadas', k.realizadas, 'verde', () => irPara('consulta', { operacional: 'REALIZADA' }), 'ok'),
        card('Relatórios de embarque pendentes', k.relatoriosPendentes, 'laranja', () => irPara('consulta', { documental: 'RELATORIO_PENDENTE' }), 'arquivo'),
        card('Documentação incompleta', k.documentacaoIncompleta, 'amarelo', () => irPara('consulta', { documental: 'INCOMPLETA' }), 'alerta'),
        docCompleta === null ? '' : card('OS com documentação completa', docCompleta, 'verde', () => irPara('consulta', { documental: 'COMPLETA' }), 'checkLista'),
        card('Pendências administrativas em aberto', k.pendenciasAbertas, 'laranja', () => irPara('pendencias', { situacao: 'ABERTAS' }), 'relogio',
          k.pendenciasProximas ? k.pendenciasProximas + ' próxima(s) do vencimento' : ''),
        card('Pendências atrasadas', k.pendenciasAtrasadas, 'vermelho', () => irPara('pendencias', { situacao: 'ATRASADAS' }), 'alerta')),
      todas ? graficosOS(todas) : '',
      el('h2', { class: 'os-secao-titulo' }, 'Alertas operacionais'),
      el('p', { class: 'os-resumo-linha' }, r.totalAlertas
        ? `${r.totalAlertas} situação(ões) exigem atenção` + (r.totalAlertas > r.alertas.length ? ' (exibindo as ' + r.alertas.length + ' mais urgentes).' : '.')
        : ''),
      tabelaAlertas(r.alertas));
  };

  // ---------- 2. Cadastrar ----------
  SEC.cadastrar = async function () {
    let idEnvio = API.novoIdEnvio();
    const m = montarForm(null);
    const salvar = el('button', { type: 'button' }, 'Cadastrar OS');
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
    $('#os-conteudo').replaceChildren(el('div', { class: 'painel' }, el('h2', { class: 'os-secao-titulo' }, 'Cadastrar ordem de serviço'),
      el('p', { class: 'os-resumo-linha' }, 'O número da OS não pode se repetir na missão. O responsável pelo cadastro é registrado automaticamente.'),
      m.form, el('div', { class: 'botoes' }, salvar)));
  };

  // ---------- 3. Consultar ----------
  const ROT_FILTRO = { q: 'Pesquisa', numeroOs: 'Nº da OS', sei: 'Nº SEI', operacao: 'Operação', modalidade: 'Modalidade', origem: 'Origem',
    destino: 'Destino', de: 'Data de', ate: 'Até', mes: 'Mês', operacional: 'Sit. operacional', documental: 'Sit. documental',
    administrativa: 'Sit. administrativa', pendencia: 'Pendências' };
  const AVANCADOS = ['sei', 'modalidade', 'origem', 'destino', 'mes', 'documental', 'administrativa', 'pendencia'];
  const ORDENS = [['data_desc', 'Data: mais recentes primeiro'], ['data_asc', 'Data: mais antigas primeiro'],
    ['os_desc', 'Nº da OS: maior para menor'], ['os_asc', 'Nº da OS: menor para maior'],
    ['operacao', 'Operação (A–Z)'], ['modalidade', 'Modalidade (A–Z)'], ['situacao', 'Situação operacional']];
  const numOS = o => { const n = parseInt(String(o.numeroOs).replace(/\D/g, ''), 10); return Number.isFinite(n) ? n : -1; };
  const txt = (a, b) => String(a || '').localeCompare(String(b || ''), 'pt-BR');
  function ordenar(lista, ordem) {
    const l = lista.slice();
    const porData = (a, b) => txt(b.data, a.data) || (numOS(b) - numOS(a));
    const cmp = {
      data_desc: porData,
      data_asc: (a, b) => txt(a.data, b.data) || (numOS(a) - numOS(b)),
      os_desc: (a, b) => numOS(b) - numOS(a) || txt(b.numeroOs, a.numeroOs),
      os_asc: (a, b) => numOS(a) - numOS(b) || txt(a.numeroOs, b.numeroOs),
      operacao: (a, b) => txt(a.operacao, b.operacao) || porData(a, b),
      modalidade: (a, b) => txt(a.modalidade, b.modalidade) || porData(a, b),
      situacao: (a, b) => txt(rotulo('operacional', a.operacional), rotulo('operacional', b.operacional)) || porData(a, b)
    }[ordem] || porData;
    return l.sort(cmp);
  }

  /** Cor da faixa lateral do cartão: crítico (vermelho) > pendente (laranja) > situação operacional. */
  function faixaOS(o) {
    if (o.pendAtrasadas) return 'vermelho';
    if (o.pendAbertas || o.documental === 'RELATORIO_PENDENTE' || o.documental === 'DOCUMENTO_PENDENTE') return 'laranja';
    return COR_OP[o.operacional] || 'cinza';
  }

  function cartaoOS(o) {
    const botVer = el('button', { type: 'button', class: 'btn-icone ver', 'data-dica': 'Ver detalhes', 'aria-label': 'Ver detalhes da OS ' + o.numeroOs,
      onclick: () => verOS(o.id) }, icone('olho', 17));
    const botEditar = pode('os.editar') && el('button', { type: 'button', class: 'btn-icone editar', 'data-dica': 'Editar OS',
      'aria-label': 'Editar a OS ' + o.numeroOs, onclick: () => executar(() => editarOS(o.id)) }, icone('lapis', 17));
    const card = el('article', { class: 'os-card est-' + faixaOS(o) + (selOS.has(o.id) ? ' selecionado' : '') });
    let caixaSel = '';
    if (podeManutOS()) {
      const c = el('input', { type: 'checkbox', 'aria-label': 'Selecionar a OS ' + o.numeroOs });
      c.checked = selOS.has(o.id);
      c.addEventListener('change', () => {
        if (c.checked) selOS.add(o.id); else selOS.delete(o.id);
        card.classList.toggle('selecionado', c.checked);
        if (aoMudarSelecao) aoMudarSelecao();
      });
      caixaSel = el('label', { class: 'os-card-sel' }, c, 'Selecionar');
    }
    const toggle = el('button', { type: 'button', class: 'os-card-toggle', 'aria-expanded': 'false', onclick: () => {
      const aberto = card.classList.toggle('aberto');
      toggle.setAttribute('aria-expanded', String(aberto));
      toggle.firstChild.textContent = aberto ? 'Menos detalhes' : 'Mais detalhes';
    } }, el('span', {}, 'Mais detalhes'), icone('baixo', 14));
    card.append(
      el('div', { class: 'os-card-id' },
        caixaSel,
        el('span', { class: 'os-rotulo' }, 'Nº da OS'),
        el('button', { type: 'button', class: 'link os-numero', onclick: () => verOS(o.id) }, o.numeroOs),
        el('span', { class: 'os-card-data' }, icone('calendar', 14), dt(o.data))),
      el('div', { class: 'os-card-main' },
        el('div', { class: 'os-card-titulo' }, o.operacao, el('span', { class: 'os-card-mod' }, o.modalidade)),
        el('div', { class: 'os-card-rota' }, icone('pino', 14), o.origem || '—', el('span', { class: 'seta-rota' }, icone('seta', 14)), o.destino || '—'),
        o.motivo ? el('div', { class: 'os-card-motivo os-card-extra' }, o.motivo) : ''),
      el('div', { class: 'os-card-status' },
        el('div', { class: 'os-card-badges' }, seloOp(o)),
        el('div', { class: 'os-card-badges os-card-extra' },
          el('span', { class: 'os-badge-grupo' }, el('small', {}, 'Doc.'), seloDoc(o)),
          el('span', { class: 'os-badge-grupo' }, el('small', {}, 'Relatório'), seloRel(o), o.relatorioNumero ? el('small', {}, o.relatorioNumero) : ''),
          o.pendAbertas ? seloCor(o.pendAbertas + ' pendência(s) aberta(s)', 'laranja') : '',
          o.pendAtrasadas ? seloCor(o.pendAtrasadas + ' atrasada(s)', 'vermelho') : ''),
        el('div', { class: 'os-card-meta os-card-extra' },
          el('span', {}, 'SEI ', el('b', {}, o.sei || '—')),
          el('span', {}, 'Dias ', el('b', {}, o.dias === '' || o.dias == null ? '—' : o.dias)))),
      el('div', { class: 'os-card-acoes' }, botVer, botEditar),
      toggle);
    return card;
  }

  SEC.consulta = async function () {
    const principais = el('div', { class: 'filtros-grade' },
      campo('Pesquisa geral', el('input', { name: 'q' })),
      campo('Nº da OS', el('input', { name: 'numeroOs' })),
      campo('Operação', sel('operacao', opc.operacoes.map(v => [v, v]))),
      campo('Situação operacional', sel('operacional', Object.entries(opc.rotulos.operacional))),
      campo('Data de', el('input', { name: 'de', type: 'date' })),
      campo('até', el('input', { name: 'ate', type: 'date' })));
    const avancados = el('div', { class: 'filtros-avancados', id: 'filtros-avancados' },
      el('p', { class: 'grupo' }, 'Documentos e pendências'),
      el('div', { class: 'filtros-grade' },
        campo('Nº SEI', el('input', { name: 'sei' })),
        campo('Situação documental', sel('documental', [['INCOMPLETA', 'Documentação incompleta (qualquer)']].concat(Object.entries(opc.rotulos.documental)))),
        campo('Situação administrativa', sel('administrativa', Object.entries(opc.rotulos.administrativa))),
        campo('Pendências', sel('pendencia', [['ABERTAS', 'Com pendência aberta'], ['ATRASADAS', 'Com pendência atrasada']]))),
      el('p', { class: 'grupo' }, 'Trajeto e período'),
      el('div', { class: 'filtros-grade' },
        campo('Modalidade', sel('modalidade', opc.modalidades.map(v => [v, v]))),
        campo('Origem', el('input', { name: 'origem', list: 'dl-cons-cid' })),
        campo('Destino', el('input', { name: 'destino', list: 'dl-cons-cid' })),
        campo('Mês', el('input', { name: 'mes', type: 'month' }))));
    const btnAv = el('button', { type: 'button', class: 'btn-avancado', 'aria-controls': 'filtros-avancados', 'aria-expanded': 'false' });
    const chips = el('div', { class: 'filtros-chips', hidden: true });
    const f = el('form', { class: 'painel filtros-card os-no-print' },
      el('div', { class: 'filtros-cab' }, el('h3', {}, icone('filtro', 17), 'Filtros de pesquisa'), btnAv),
      principais, avancados,
      el('div', { class: 'filtros-acoes' },
        el('button', { type: 'submit' }, icone('search', 16), 'Pesquisar'),
        el('button', { type: 'reset', class: 'secundario' }, 'Limpar')),
      chips,
      el('datalist', { id: 'dl-cons-cid' }, opc.cidades.map(v => el('option', { value: v }))));
    preencher(f, filtroCons);

    const ativosAv = () => AVANCADOS.filter(k => filtroCons[k]).length;
    function abrirAvancado(aberto) {
      avancadoAberto = aberto; avancados.hidden = !aberto;
      btnAv.setAttribute('aria-expanded', String(aberto));
    }
    function pintarBotaoAvancado() {
      const n = ativosAv(), seta = icone('baixo', 14);
      seta.setAttribute('class', 'seta');
      btnAv.replaceChildren(icone('ajustes', 15), 'Filtros avançados', n ? el('span', { class: 'badge-contagem' }, String(n)) : '', seta);
    }
    function legivel(k, v) {
      const c = f.elements[k];
      if (c && c.tagName === 'SELECT') { const op = [...c.options].find(x => x.value === v); return op ? op.textContent : v; }
      if (k === 'de' || k === 'ate') return dataBR(v);
      if (k === 'mes' && /^\d{4}-\d{2}$/.test(v)) return v.slice(5) + '/' + v.slice(0, 4);
      return v;
    }
    function removerFiltro(k) {
      delete filtroCons[k]; if (f.elements[k]) f.elements[k].value = '';
      pagCons = 1; selOS.clear(); executar(carregar);
    }
    function desenharChips() {
      const ks = Object.keys(filtroCons).filter(k => filtroCons[k]);
      chips.hidden = !ks.length;
      chips.replaceChildren(el('span', { class: 'rotulo' }, 'Filtros ativos:'), ...ks.map(k =>
        el('button', { type: 'button', class: 'chip-filtro', 'aria-label': 'Remover filtro ' + (ROT_FILTRO[k] || k), onclick: () => removerFiltro(k) },
          el('span', {}, el('b', {}, (ROT_FILTRO[k] || k) + ': '), legivel(k, filtroCons[k])), icone('fechar', 13))));
      pintarBotaoAvancado();
    }

    const lista = el('div', {});
    let todas = [], idsPagina = [];
    const barraManut = el('div', { class: 'manut-barra os-no-print', hidden: true });
    const opcoesManut = () => ({
      selecionados: [...selOS], filtros: Object.assign({}, filtroCons), encontrados: consEncontradas, operacoes: opc.operacoes,
      depois: async () => {
        selOS.clear();
        try { opc = await API.chamar('os.opcoes'); } catch (e) { /* mantém as opções anteriores */ }
        await executar(carregar);
      }
    });
    function pintarBarraManut() {
      if (!podeManutOS()) { barraManut.hidden = true; return; }
      const n = selOS.size, todosPagina = idsPagina.length && idsPagina.every(id => selOS.has(id));
      barraManut.hidden = false;
      barraManut.classList.toggle('tem-selecao', n > 0);
      barraManut.replaceChildren(
        el('span', { class: 'manut-contagem' }, icone('checkLista', 16), n ? n + ' OS marcada(s)' : 'Marque OS na lista ou use a pesquisa'),
        idsPagina.length ? el('button', { type: 'button', class: 'secundario', onclick: () => {
          idsPagina.forEach(id => { if (todosPagina) selOS.delete(id); else selOS.add(id); }); desenhar();
        } }, todosPagina ? 'Desmarcar esta página' : 'Marcar esta página') : '',
        n ? el('button', { type: 'button', class: 'secundario', onclick: () => { selOS.clear(); desenhar(); } }, 'Limpar seleção') : '',
        el('span', { class: 'manut-espaco' }),
        pode('os.movimentar') && el('button', { type: 'button', class: 'secundario', onclick: ev => executar(() => MANUT.moverOS(opcoesManut()), ev.currentTarget) },
          icone('mover', 16), 'Mover para outra missão'),
        pode('os.excluir') && el('button', { type: 'button', class: 'perigo', onclick: () => MANUT.apagarOS(opcoesManut()) },
          icone('lixeira', 16), 'Apagar'));
    }
    aoMudarSelecao = pintarBarraManut;
    function desenhar() {
      const ordenadas = ordenar(todas, ordemCons), total = ordenadas.length;
      const rec = recortar(ordenadas, pagCons, porPagCons);
      pagCons = rec.pagina;
      idsPagina = rec.itens.map(o => o.id);
      pintarBarraManut();
      const seletorOrdem = el('select', { 'aria-label': 'Ordenar por', onchange: ev => { ordemCons = ev.target.value; pagCons = 1; desenhar(); } },
        ORDENS.map(([v, t]) => el('option', { value: v }, t)));
      seletorOrdem.value = ordemCons;
      const barra = el('div', { class: 'resultados-barra' },
        el('span', { class: 'total' }, total + (total === 1 ? ' ordem de serviço encontrada' : ' ordens de serviço encontradas')),
        el('label', {}, 'Ordenar por', seletorOrdem));
      lista.replaceChildren(barra, barraManut,
        total ? el('div', { class: 'os-lista' }, rec.itens.map(cartaoOS))
          : estadoVazio('caixa', 'Nenhuma ordem de serviço encontrada', 'Ajuste ou limpe os filtros para ampliar a pesquisa.'),
        total ? paginador({ total, pagina: pagCons, porPagina: porPagCons, rotulo: 'ordens de serviço',
          aoPagina: n => { pagCons = n; desenhar(); barra.scrollIntoView({ block: 'start' }); },
          aoTamanho: n => { porPagCons = n; pagCons = 1; desenhar(); } }) : '');
    }
    async function carregar() {
      todas = await buscarTodas('os.listar', { filtros: filtroCons, ordem: 'data_desc' }, 'ordens');
      consEncontradas = todas.length;
      desenharChips(); desenhar();
    }
    f.addEventListener('submit', ev => { ev.preventDefault(); filtroCons = lerForm(f); pagCons = 1; selOS.clear(); executar(carregar); });
    f.addEventListener('reset', () => setTimeout(() => { filtroCons = {}; ordemCons = 'data_desc'; pagCons = 1; selOS.clear(); executar(carregar); }));
    btnAv.addEventListener('click', () => abrirAvancado(avancados.hidden));
    abrirAvancado(avancadoAberto || ativosAv() > 0);
    pintarBotaoAvancado();
    $('#os-conteudo').replaceChildren(f, lista);
    await carregar();
  };

  // ---------- 4. Controle de pendências ----------
  SEC.pendencias = async function () {
    const painel = await API.chamar('os.painel', {});
    const f = el('form', { class: 'painel filtros-card os-no-print' }, el('div', { class: 'filtros-grade' },
      campo('Situação', sel('situacao', [['ABERTAS', 'Em aberto'], ['ATRASADAS', 'Atrasadas'], ['PROXIMAS', 'Próximas do vencimento'],
        ['ABERTA', 'Aberta'], ['EM ANDAMENTO', 'Em andamento'], ['AGUARDANDO DOCUMENTAÇÃO', 'Aguardando documentação'],
        ['RESOLVIDA', 'Resolvida'], ['CANCELADA', 'Cancelada'], ['TODAS', 'Todas']], 'Em aberto')),
      campo('Nº da OS', el('input', { name: 'numeroOs' })), campo('Nº SEI', el('input', { name: 'sei' })),
      campo('Operação', sel('operacao', opc.operacoes.map(v => [v, v]))),
      campo('Tipo de pendência', sel('tipo', opc.tiposPendencia.map(v => [v, v]))),
      campo('Responsável', el('input', { name: 'responsavel', list: 'dl-pend-resp' })),
      campo('Período de (prazo)', el('input', { name: 'de', type: 'date' })), campo('até', el('input', { name: 'ate', type: 'date' }))),
      acoesFiltro(),
      el('datalist', { id: 'dl-pend-resp' }, opc.responsaveis.map(v => el('option', { value: v }))));
    preencher(f, filtroPend);
    const lista = el('div', {});

    let todasPend = [];
    function desenhar() {
      const rec = recortar(todasPend, pagPend, porPagPend);
      pagPend = rec.pagina;
      lista.replaceChildren(
        todasPend.length ? tab(['Nº OS', 'Operação', 'Data', 'Origem', 'Destino', 'Tipo de pendência', 'Descrição', 'Responsável',
          'Prazo', 'Situação', 'Ações'],
        rec.itens.map(p => [linkOS(p.idOs, p.numeroOs), p.operacao, dt(p.data), p.origem, p.destino, p.tipo,
          el('span', { class: 'quebra' }, resumir(p.descricao, 140)), p.responsavel || '—', dt(p.prazo), seloCor(p.situacao, p.cor),
          [el('button', { class: 'secundario', onclick: () => verOS(p.idOs) }, 'Abrir OS'),
            pode('os.pendencias') && el('button', { class: 'secundario', onclick: () => tratarPendencia(p, { id: p.idOs, numeroOs: p.numeroOs }) },
              p.aberta ? 'Tratar' : 'Reabrir')]]), '')
          : estadoVazio('ok', 'Nenhuma pendência encontrada', 'Não há pendências para os filtros informados.'),
        todasPend.length ? paginador({ total: todasPend.length, pagina: pagPend, porPagina: porPagPend, rotulo: 'pendências',
          aoPagina: n => { pagPend = n; desenhar(); }, aoTamanho: n => { porPagPend = n; pagPend = 1; desenhar(); } }) : '');
    }
    async function carregar() {
      todasPend = await buscarTodas('os.pendencias.listar', { filtros: filtroPend }, 'pendencias');
      desenhar();
    }
    f.addEventListener('submit', ev => { ev.preventDefault(); filtroPend = lerForm(f); pagPend = 1; executar(carregar); });
    f.addEventListener('reset', () => setTimeout(() => { filtroPend = { situacao: 'ABERTAS' }; pagPend = 1; executar(carregar); }));

    $('#os-conteudo').replaceChildren(
      el('div', { class: 'os-cabecalho-secao' }, el('h2', {}, 'Pendências que exigem atenção'),
        pode('os.pendencias') && el('button', { onclick: () => novaPendencia(null) }, 'Nova pendência')),
      el('p', { class: 'os-resumo-linha' }, 'Prioridade: atrasadas, próximas do vencimento, relatórios pendentes, documentação incompleta e aguardando providências.'),
      tabelaAlertas(painel.alertas.slice(0, 15)),
      el('h2', { class: 'os-secao-titulo' }, 'Todas as pendências'), f, lista);
    await carregar();
  };

  // ---------- 5. Controle de documentação ----------
  SEC.documentacao = async function () {
    const f = el('form', { class: 'painel filtros-card os-no-print' }, el('div', { class: 'filtros-grade' },
      campo('Situação documental', sel('documental', [['INCOMPLETA', 'Incompleta (relatório/documento pendente)']].concat(Object.entries(opc.rotulos.documental)), 'Todas')),
      campo('Operação', sel('operacao', opc.operacoes.map(v => [v, v]))),
      campo('Modalidade', sel('modalidade', opc.modalidades.map(v => [v, v]))),
      campo('Nº da OS', el('input', { name: 'numeroOs' })), campo('Nº SEI', el('input', { name: 'sei' }))),
      acoesFiltro());
    preencher(f, filtroDoc);
    const lista = el('div', {});

    let todasDoc = [];
    function desenhar() {
      const rec = recortar(todasDoc, pagDoc, porPagDoc);
      pagDoc = rec.pagina;
      lista.replaceChildren(
        todasDoc.length ? tab(['Nº OS', 'Operação', 'Data', 'Modalidade', 'Relatório exigido', 'Situação do relatório', 'Nº do relatório',
          'Sit. documental', 'Ações'],
        rec.itens.map(o => [linkOS(o.id, o.numeroOs), o.operacao, dt(o.data), o.modalidade, sn(o.relatorioObrigatorio), seloRel(o),
          o.relatorioNumero || '—', seloDoc(o),
          [pode('os.documentos') && el('button', { class: 'secundario', onclick: () => docModal(o, null) }, 'Registrar / anexar'),
            el('button', { class: 'secundario', onclick: () => verOS(o.id) }, 'Abrir')]]), '')
          : estadoVazio('ok', 'Nenhuma OS nesta situação', 'Não há ordens de serviço para os filtros informados.'),
        todasDoc.length ? paginador({ total: todasDoc.length, pagina: pagDoc, porPagina: porPagDoc, rotulo: 'ordens de serviço',
          aoPagina: n => { pagDoc = n; desenhar(); }, aoTamanho: n => { porPagDoc = n; pagDoc = 1; desenhar(); } }) : '');
    }
    async function carregar() {
      todasDoc = await buscarTodas('os.listar', { filtros: filtroDoc, ordem: 'data_asc' }, 'ordens');
      desenhar();
    }
    f.addEventListener('submit', ev => { ev.preventDefault(); filtroDoc = lerForm(f); pagDoc = 1; executar(carregar); });
    f.addEventListener('reset', () => setTimeout(() => { filtroDoc = {}; pagDoc = 1; executar(carregar); }));

    const nodes = [el('h2', { class: 'os-secao-titulo' }, 'Controle de documentação e relatórios de embarque'),
      el('p', { class: 'os-resumo-linha' }, 'Documento não aplicável é diferente de documento obrigatório pendente. O relatório de embarque só é cobrado a partir da data da movimentação.'),
      f, lista];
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
    return el('div', { class: 'painel' }, el('h3', {}, 'Obrigatoriedade do relatório de embarque (por modalidade)'),
      el('p', { class: 'os-resumo-linha' }, 'Marque as modalidades que exigem relatório. Cada OS também pode ser marcada como obrigatória ou dispensada no cadastro.'),
      caixas.map(([m, c]) => el('label', { class: 'linha' }, c, ' ' + m)),
      el('div', { class: 'grade' }, campo('Dias de antecedência para alertar vencimento de pendência', dias), salvar));
  }

  // ---------- 6. Calendário ----------
  SEC.calendario = async function () {
    if (!calAno) { const h = hojeISO(); calAno = Number(h.slice(0, 4)); calMes = Number(h.slice(5, 7)); }
    const saida = el('div', {});
    const selOp = el('select', {}, el('option', { value: '' }, 'Todas as operações'), opc.operacoes.map(v => el('option', { value: v }, v)));
    selOp.value = calOperacao;
    selOp.addEventListener('change', () => { calOperacao = selOp.value; executar(desenhar); });
    const mover = dm => { calMes += dm; if (calMes < 1) { calMes = 12; calAno--; } if (calMes > 12) { calMes = 1; calAno++; } executar(desenhar); };
    const nav = el('div', { class: 'os-cal-controles' },
      el('button', { class: 'secundario', type: 'button', onclick: () => mover(-1) }, icone('esq', 16), 'Mês anterior'),
      el('button', { class: 'secundario', type: 'button', onclick: () => { const h = hojeISO(); calAno = Number(h.slice(0, 4)); calMes = Number(h.slice(5, 7)); executar(desenhar); } }, 'Hoje'),
      el('button', { class: 'secundario', type: 'button', onclick: () => mover(1) }, 'Próximo mês', icone('dir', 16)),
      campo('Operação', selOp));

    function detalheDia(iso, evs) {
      modal('OS em ' + dataBR(iso), tab(['Nº OS', 'Operação', 'Trecho', 'Modalidade', 'Situação', 'Documentação', 'Pendências', 'Ações'],
        evs.map(e => [linkOS(e.id, e.numeroOs), e.operacao, e.origem + ' → ' + e.destino, e.modalidade,
          seloCor(rotulo('operacional', e.operacional), COR_OP[e.operacional]),
          seloCor(rotulo('documental', e.documental), COR_DOC[e.documental]), e.pendAbertas ? e.pendAbertas + ' aberta(s)' : '—',
          el('button', { class: 'secundario', onclick: () => verOS(e.id) }, 'Pendências e documentos')]),
        'Nenhuma OS nesta data.'));
    }

    async function desenhar() {
      const r = await API.chamar('os.calendario', { ano: calAno, mes: calMes, operacao: calOperacao });
      const total = new Date(Date.UTC(calAno, calMes, 0)).getUTCDate();
      const prim = new Date(Date.UTC(calAno, calMes - 1, 1)).getUTCDay();
      const celulas = SEMANA.map(s => el('div', { class: 'sem' }, s));
      for (let i = 0; i < prim; i++) celulas.push(el('div', { class: 'dia vazio', 'aria-hidden': 'true' }));
      for (let d = 1; d <= total; d++) {
        const iso = calAno + '-' + p2(calMes) + '-' + p2(d);
        const evs = r.eventos.filter(e => e.data <= iso && iso <= e.dataFim);
        const itens = evs.slice(0, 3).map(e => {
          const i = el('span', { class: 'os-cal-item' }, 'OS ' + e.numeroOs);
          const cor = e.cor || '#6b7280';
          i.style.background = cor; i.style.borderLeftColor = cor;
          // texto branco ou escuro conforme a luminosidade da cor de fundo
          const m = /^#?([0-9a-f]{6})$/i.exec(cor);
          const lum = m ? (0.299 * parseInt(m[1].slice(0, 2), 16) + 0.587 * parseInt(m[1].slice(2, 4), 16) + 0.114 * parseInt(m[1].slice(4, 6), 16)) : 0;
          i.style.color = lum > 170 ? '#1f2937' : '#fff';
          return i;
        });
        celulas.push(el('button', { type: 'button', class: 'dia' + (iso === r.hoje ? ' hoje' : ''), onclick: () => detalheDia(iso, evs),
          'aria-label': d + ' de ' + MESES[calMes - 1] + ', ' + evs.length + ' OS' },
        el('b', {}, d), evs.length ? el('small', {}, evs.length + ' OS') : '', itens,
        evs.length > 3 ? el('span', { class: 'os-cal-mais' }, '+' + (evs.length - 3)) : ''));
      }
      const leg = el('div', { class: 'legenda' }, Object.keys(r.cores).map(k => {
        const c = el('i', { class: 'chip' }); c.style.background = r.cores[k];
        return el('span', {}, c, (r.rotulos[k] || k));
      }));
      saida.replaceChildren(el('h3', { class: 'os-cal-titulo' }, MESES[calMes - 1] + ' de ' + calAno),
        el('div', { class: 'cal os-cal' }, celulas), leg,
        el('p', { class: 'os-resumo-linha' }, 'Clique em uma data para ver as OS, suas pendências e documentos.'));
    }
    $('#os-conteudo').replaceChildren(el('h2', { class: 'os-secao-titulo' }, 'Calendário operacional'), nav, saida);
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
    const bt = (t, fn, cls) => { const b = el('button', { class: cls || '', type: 'button' }, t); b.addEventListener('click', () => executar(fn, b)); return b; };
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
      el('div', { class: 'painel os-no-print' }, el('h2', {}, 'Relatórios gerenciais'),
        el('div', { class: 'grade' }, campo('Relatório', tipo), campo('Data de', de), campo('até', ate), campo('Operação', op), campo('Modalidade', mod)),
        el('div', { class: 'botoes' },
          bt('Visualizar', async () => mostrarRelatorio(await API.chamar('os.relatorios.gerar', pedido('TELA')))),
          exporta && bt('Excel', exportar('XLSX'), 'secundario'), exporta && bt('CSV', exportar('CSV'), 'secundario'),
          exporta && bt('PDF (imprimir)', imprimir, 'secundario')),
        exporta ? '' : el('p', { class: 'os-resumo-linha' }, 'Seu perfil pode visualizar, mas não exportar relatórios.')),
      el('div', { id: 'rel-saida' }, relUltimo ? '' : el('p', { class: 'os-vazio os-no-print' }, 'Escolha o relatório e clique em Visualizar.')));
    if (relUltimo) mostrarRelatorio(relUltimo);
  };

  // ---------- 8. Histórico ----------
  SEC.historico = async function () {
    const f = el('form', { class: 'painel filtros-card os-no-print' }, el('div', { class: 'filtros-grade' },
      campo('Nº da OS', el('input', { name: 'numeroOs' })),
      campo('Ação', el('input', { name: 'acao', list: 'dl-hist-acao', placeholder: 'Ex.: OS_EDITADA' })),
      campo('Quantidade', el('select', { name: 'limite' }, ['100', '200', '500'].map(v => el('option', { value: v }, v))))),
      acoesFiltro('Filtrar'),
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
    $('#os-conteudo').replaceChildren(el('h2', { class: 'os-secao-titulo' }, 'Histórico de alterações'),
      el('p', { class: 'os-resumo-linha' }, 'Registros de cadastro, edição, pendências, documentos e providências. Nenhuma OS é excluída: o histórico é permanente.'), f, lista);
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

  // Sugere a missão de destino de cada aba pelo nome da aba, pela coluna OPERAÇÃO e pelo nome/localidade da missão.
  const PALAVRAS_COMUNS = new Set(['OPERACAO', 'TI', 'TIS', 'DE', 'DO', 'DA', 'DOS', 'DAS', 'E', 'MA', 'PA', 'UF', 'BASE', 'FORCA', 'NACIONAL', 'ADMINISTRATIVA', 'MUNICIPIOS']);
  const SEM_SIGLA = new Set(['DA', 'DE', 'DO', 'DAS', 'DOS', 'E', 'OPERACAO', 'TI', 'TIS']);
  const palavras = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);

  function sugerirMissao(p, lista) {
    const tab = new Set(palavras([p.nomeAba].concat(p.linhas.slice(0, 5).map(l => l.operacao)).join(' ')).filter(w => !PALAVRAS_COMUNS.has(w)));
    let melhor = '', pontos = 0, segundo = 0;
    lista.forEach(m => {
      const alvo = new Set(palavras([m.nome, m.localidade, m.uf].join(' ')));
      const sigla = palavras(m.nome).filter(w => !SEM_SIGLA.has(w)).map(w => w[0]).join('');      // ex.: BAFNM
      for (let n = 3; n <= sigla.length; n++) alvo.add(sigla.slice(0, n));                         // BAF, BAFN, BAFNM
      let sc = 0; tab.forEach(w => { if (alvo.has(w)) sc += w.length; });
      if (sc > pontos) { segundo = pontos; pontos = sc; melhor = m.idMissao; } else if (sc > segundo) segundo = sc;
    });
    return pontos > 0 && pontos > segundo ? melhor : '';
  }

  SEC.importar = async function () {
    const entrada = el('input', { type: 'file', accept: '.xlsx' });
    const saida = el('div', {});
    const ativas = (ctx.missoes || []).filter(m => m.status === 'ATIVA');
    const nomeMissao = id => ((ctx.missoes || []).find(m => m.idMissao === id) || {}).nome || '';
    let pacotes = [], resultados = [], destinos = [];

    function cartaoAba(p, r, i) {
      const s = r ? r.resumo : null;
      const stat = (t, v, cls) => el('div', { class: cls || '' }, el('strong', {}, String(v)), el('span', {}, t));
      const vazios = r ? Object.entries(r.camposSemPreenchimento).filter(([, n]) => n > 0).map(([c, n]) => c + ': ' + n).join(' · ') : '';
      const sel = el('select', { 'aria-label': 'Missão de destino da aba ' + p.nomeAba },
        el('option', { value: '' }, '— escolha a missão —'), ativas.map(m => el('option', { value: m.idMissao }, m.nome)));
      sel.value = destinos[i] || '';
      sel.addEventListener('change', () => executar(async () => { destinos[i] = sel.value; await analisarAba(i); desenhar(); }));
      return el('div', { class: 'os-import-aba' }, el('h3', {}, p.nomeAba),
        campo('Importar esta aba para a missão', sel, true),
        p.linhas.length && !destinos[i] ? el('p', { class: 'alerta' }, 'Escolha a missão de destino. Sem ela, esta aba não será importada.') : '',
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

    /** Pacote da aba com a OPERAÇÃO de todas as linhas trocada pelo nome da missão de destino. */
    function pacoteDaMissao(i) {
      const nome = nomeMissao(destinos[i]);
      return Object.assign({}, pacotes[i], { linhas: pacotes[i].linhas.map(l => Object.assign({}, l, { operacao: nome })) });
    }

    async function analisarAba(i) {
      const p = pacotes[i];
      resultados[i] = (p.linhas.length && destinos[i]) ? await API.chamar('os.importar.analisar', pacoteDaMissao(i), { escrita: true, missao: destinos[i] }) : null;
    }

    function desenhar() {
      const novosDe = i => (resultados[i] ? resultados[i].resumo.novos : 0);
      const totalNovos = pacotes.reduce((n, p, i) => n + novosDe(i), 0);
      const resumo = pacotes.map((p, i) => novosDe(i) ? '• ' + p.nomeAba + ' → ' + nomeMissao(destinos[i]) + ': ' + novosDe(i) + ' OS' : '').filter(Boolean).join('\n');
      const semDestino = pacotes.filter((p, i) => p.linhas.length && !destinos[i]).length;
      const confirmar = el('button', { type: 'button', disabled: !totalNovos }, 'Confirmar importação (' + totalNovos + ' OS novas)');
      confirmar.addEventListener('click', () => {
        if (!confirm('Importar ' + totalNovos + ' ordem(ns) de serviço nova(s)?\n\n' + resumo)) return;
        executar(gravar, confirmar);
      });
      const cancelar = el('button', { type: 'button', class: 'secundario', onclick: () => { entrada.value = ''; pacotes = []; resultados = []; destinos = []; saida.replaceChildren(); avisar('Importação cancelada. Nada foi gravado.'); } }, 'Cancelar');
      saida.replaceChildren(el('h2', {}, 'Pré-visualização'),
        el('p', { class: 'os-resumo-linha' }, 'Nada foi gravado ainda. Cada aba vai para a missão indicada abaixo (sugerida pelo nome da aba; você pode trocar). Confira e confirme ou cancele.'),
        semDestino ? el('p', { class: 'alerta' }, semDestino + ' aba(s) sem missão escolhida não serão importadas.') : '',
        pacotes.map((p, i) => cartaoAba(p, resultados[i], i)), el('div', { class: 'botoes' }, confirmar, cancelar));
    }

    async function analisar() {
      pacotes = await lerWorkbookOS(entrada.files[0]);
      resultados = [];
      destinos = pacotes.map(p => sugerirMissao(p, ativas));
      for (let i = 0; i < pacotes.length; i++) await analisarAba(i);
      desenhar();
    }

    async function gravar() {
      const rel = { analisados: 0, importados: 0, jaCadastrados: 0, rejeitados: 0 };
      const porAba = [];
      for (let i = 0; i < pacotes.length; i++) {
        if (!resultados[i] || !resultados[i].resumo.novos || !destinos[i]) continue;
        const r = await API.chamar('os.importar.confirmar', Object.assign({ confirmar: true }, pacoteDaMissao(i)),
          { escrita: true, idEnvio: API.novoIdEnvio(), missao: destinos[i] });
        Object.keys(rel).forEach(k => { rel[k] += r.relatorio[k] || 0; });
        porAba.push([pacotes[i].nomeAba, nomeMissao(destinos[i]), r.relatorio.importados || 0]);
      }
      entrada.value = ''; pacotes = []; resultados = []; destinos = [];
      opc = await API.chamar('os.opcoes');
      avisar('Importação concluída.');
      saida.replaceChildren(el('h2', {}, 'Relatório da importação'),
        el('div', { class: 'os-import-stats' }, [['Analisados', rel.analisados], ['Importados', rel.importados], ['Já cadastrados', rel.jaCadastrados], ['Rejeitados', rel.rejeitados]]
          .map(([t, v]) => el('div', {}, el('strong', {}, String(v)), el('span', {}, t)))),
        tab(['Aba', 'Missão de destino', 'OS importadas'], porAba),
        el('p', { class: 'os-resumo-linha' }, 'Para ver as OS de outra missão, troque a missão no topo da página.'),
        el('div', { class: 'botoes' }, el('button', { onclick: () => irPara('consulta', {}) }, 'Ver ordens de serviço'),
          el('button', { class: 'secundario', onclick: () => irPara('pendencias', { situacao: 'ABERTAS' }) }, 'Ver pendências')));
    }

    const ler = el('button', { type: 'button' }, 'Ler e analisar planilha');
    ler.addEventListener('click', () => {
      if (!entrada.files[0]) { avisar('Escolha o arquivo .xlsx.', 'erro'); return; }
      executar(analisar, ler);
    });
    $('#os-conteudo').replaceChildren(el('div', { class: 'painel' }, el('h2', {}, 'Importar planilha de Ordens de Serviço'),
      el('p', { class: 'os-resumo-linha' }, 'Arquivo Excel com uma aba por operação (ARARIBÓIA, VALE DO ACARÁ, ALTO RIO GUAMÁ, BAFN). Cada aba é enviada para a sua própria missão: ' +
        'o sistema sugere a missão pelo nome da aba e você confirma ou troca antes de gravar. A Operação de cada OS passa a ser o nome da missão escolhida (a coluna OPERAÇÃO da planilha é substituída). As colunas são reconhecidas pelo título, ' +
        'inclusive as diferenças entre as abas. Números de OS e SEI são preservados exatamente como estão. OS já cadastradas não são duplicadas nem sobrescritas.'),
      el('div', { class: 'grade' }, campo('Arquivo Excel (.xlsx)', entrada), ler)), saida);
  };

  // ---------- Início ----------
  const lerHash = () => { const o = {}; new URLSearchParams(location.hash.replace(/^#/, '')).forEach((v, k) => { o[k] = v; }); return o; };

  iniciarPagina('ordens.html', async c => {
    ctx = c;
    $('#pagina').replaceChildren(el('h1', {}, 'Ordens de Serviço'), el('div', { id: 'os-abas', class: 'os-abas', role: 'tablist' }), el('div', { id: 'os-conteudo' }));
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
