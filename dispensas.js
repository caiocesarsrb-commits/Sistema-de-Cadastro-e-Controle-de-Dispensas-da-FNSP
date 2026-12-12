// dispensas.js — v1.3 (botão Excluir + diagnóstico de versão/permissão)
(function () {
  'use strict';
  const VERSAO = '1.3';
  const { $, el, campo, tabela, selo, dataBR, avisar, executar, modal, iniciarPagina } = APP;
  const STATUS = ['AGENDADA', 'EM DISPENSA', 'APRESENTAÇÃO PENDENTE', 'ATRASADO', 'RETORNOU', 'CANCELADO'];
  let ctx, tipos = [], filtros = {}, pagina = 1;
  const tipoDe = s => tipos.find(t => t.sigla === s) || {};

  // Descrição de cada modalidade, por sigla do tipo. O valor enviado ao servidor continua sendo só "I", "II" ou "III".
  const TEXTO_MODALIDADE = {
    DR: {
      I: 'até 05 (cinco) dias ininterruptos',
      II: 'até 10 (dez) dias ininterruptos',
      III: '30 (trinta) dias consecutivos no mesmo exercício financeiro'
    }
  };
  const rotuloModalidade = (sigla, m) => {
    const txt = (TEXTO_MODALIDADE[sigla] || {})[m];
    return txt ? m + ' - ' + txt : m;
  };

  async function carregar(pre) {
    const r = await (pre || API.chamar('pesquisa.dispensas', { filtros, pagina }));
    pagina = r.pagina;
    const linhas = r.dispensas.map(d => {
      const aberta = !['CANCELADO', 'RETORNOU'].includes(d.status);
      return [d.nome, d.cim, d.sigla + (d.modalidade ? ' ' + d.modalidade : ''), dataBR(d.dataInicio), dataBR(d.dataTermino),
        d.quantidadeDias, dataBR(d.dataApresentacao), selo(d.status), [
          el('button', { class: 'secundario', onclick: () => executar(() => ver(d.id)) }, 'Ver'),
          ctx.ativa && aberta && ctx.pode('dispensas.editar') && el('button', { onclick: () => formulario(d) }, 'Editar'),
          ctx.ativa && aberta && ['DE', 'PDE'].includes(d.sigla) && ctx.pode('dispensas.criar') &&
            el('button', { class: 'secundario', onclick: () => formulario(null, d) }, 'Prorrogar'),
          ctx.ativa && aberta && ctx.pode('dispensas.cancelar') && el('button', { class: 'perigo', onclick: () => cancelar(d) }, 'Cancelar'),
          ctx.ativa && d.status !== 'RETORNOU' && ctx.pode('dispensas.excluir') && el('button', { class: 'perigo', onclick: () => excluir(d) }, 'Excluir')]];
    });
    $('#tabela').replaceChildren(tabela(['Nome', 'CIM', 'Tipo', 'Início', 'Término', 'Dias', 'Apresentação', 'Status', 'Ações'], linhas));
    $('#paginacao').replaceChildren(
      el('button', { class: 'secundario', disabled: r.pagina <= 1, onclick: () => { pagina--; executar(carregar); } }, 'Anterior'),
      el('span', {}, `${r.encontrados} encontrada(s) · página ${r.pagina} de ${r.paginas}`),
      el('button', { class: 'secundario', disabled: r.pagina >= r.paginas, onclick: () => { pagina++; executar(carregar); } }, 'Próxima'));
  }

  async function ver(id) {
    const r = await API.chamar('pesquisa.detalhar', { id });
    const d = r.dispensa;
    const linhas = [['Nome', d.nome], ['CIM', d.cim], ['Tipo', d.tipo + (d.modalidade ? ' · modalidade ' + d.modalidade : '')],
      ['Período', dataBR(d.dataInicio) + ' a ' + dataBR(d.dataTermino) + ' (' + d.quantidadeDias + ' dia(s))'],
      ['Apresentação prevista', dataBR(d.dataApresentacao)], ['Retorno', dataBR(d.dataRetorno)], ['Status', d.status],
      ['Nº SEI', d.numeroSei], ['Autorizador', d.autorizador], ['Justificativa', d.dadosOcultos ? '(restrito)' : d.justificativa],
      ['Observações', d.dadosOcultos ? '(restrito)' : d.observacoes], ['Solicitada em', d.dataHoraSolicitacao],
      ['Exceção às regras', d.excecao === 'SIM' ? 'Sim — ' + d.justificativaExcecao + ' (autorizada por CIM ' + d.autorizadorExcecao + ')' : 'Não']];
    const medico = r.podeVerDadosMedicos && tipoDe(d.sigla).dadosRestritos
      ? el('button', { class: 'secundario', onclick: () => executar(() => dadosMedicos(id)) }, 'Dados médicos') : null;
    const conteudo = el('div', {},
      el('dl', { class: 'detalhe' }, linhas.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v || '—')])),
      r.cadeia.length > 1 ? el('div', {}, el('h3', {}, 'Cadeia de prorrogações'),
        tabela(['Tipo', 'Início', 'Término', 'Status'], r.cadeia.map(x => [x.sigla, dataBR(x.dataInicio), dataBR(x.dataTermino), selo(x.status)]))) : '',
      r.apresentacoes.length ? el('div', {}, el('h3', {}, 'Apresentações'),
        tabela(['Prevista', 'Efetiva', 'Situação', 'Responsável', 'Confirmada em'],
          r.apresentacoes.map(a => [dataBR(a.dataPrevista), dataBR(a.dataEfetiva), a.status, a.responsavel, a.dataConfirmacao]))) : '');
    modal('Dispensa · ' + d.nome, conteudo, [medico,
      el('button', { class: 'secundario', onclick: () => executar(() => historico(d.cim)) }, 'Histórico do profissional')]);
  }

  async function dadosMedicos(id) {
    const r = await API.chamar('dispensas.medico', { id });
    modal('Dados médicos (restrito)', el('dl', { class: 'detalhe' },
      el('dt', {}, 'CID'), el('dd', {}, r.cid || '—'), el('dt', {}, 'Detalhe'), el('dd', {}, r.detalhe || '—')));
  }

  async function historico(cim) {
    const r = await API.chamar('pesquisa.historico', { cim });
    modal('Histórico · ' + r.pessoa.nome, el('div', {},
      el('p', {}, `${r.totais.dispensas} dispensa(s) válida(s), ${r.totais.dias} dia(s), ${r.totais.canceladas} cancelada(s).`),
      tabela(['Tipo', 'Início', 'Término', 'Dias', 'Status'],
        r.dispensas.map(x => [x.sigla + (x.modalidade ? ' ' + x.modalidade : ''), dataBR(x.dataInicio), dataBR(x.dataTermino), x.quantidadeDias, selo(x.status)]))));
  }

  function cancelar(d) {
    const motivo = el('textarea', { rows: 3, maxlength: 300 });
    const ok = el('button', { type: 'button', class: 'perigo' }, 'Confirmar cancelamento');
    const dlg = modal('Cancelar dispensa de ' + d.nome, el('div', {}, el('p', {}, 'A dispensa não é apagada: apenas muda para CANCELADO.'),
      campo('Motivo (mín. 5 caracteres)', motivo)), ok);
    ok.addEventListener('click', () => executar(async () => {
      await API.chamar('dispensas.cancelar', { id: d.id, motivo: motivo.value, confirmar: true }, { escrita: true });
      dlg.close(); avisar('Dispensa cancelada.'); await carregar();
    }, ok));
  }

  function excluir(d) {
    const motivo = el('textarea', { rows: 3, maxlength: 300 });
    const ok = el('button', { type: 'button', class: 'perigo' }, 'Excluir definitivamente');
    const dlg = modal('Excluir dispensa de ' + d.nome,
      el('div', {},
        el('p', { class: 'alerta' }, 'Atenção: a exclusão é DEFINITIVA. A dispensa será apagada da lista (um backup automático é feito antes). ' +
          'Se você só quer encerrar a dispensa, use "Cancelar".'),
        el('p', {}, `${d.sigla}${d.modalidade ? ' ' + d.modalidade : ''} · ${dataBR(d.dataInicio)} a ${dataBR(d.dataTermino)} · CIM ${d.cim}`),
        campo('Motivo da exclusão (mín. 5 caracteres)', motivo)),
      ok);
    ok.addEventListener('click', () => {
      const m = motivo.value.trim();
      if (m.length < 5) { avisar('Informe o motivo da exclusão (mínimo de 5 caracteres).', 'erro'); return; }
      executar(async () => {
        await API.chamar('dispensas.excluir', { id: d.id, motivo: m, confirmar: true }, { escrita: true, prazoMs: 180000 });
        dlg.close(); avisar('Dispensa excluída.'); await carregar();
      }, ok);
    });
  }

  /** reg = dispensa para editar; base = dispensa original (prorrogação). */
  function formulario(reg, base) {
    const edicao = !!reg, pror = !!base, idEnvio = API.novoIdEnvio();
    const ativos = tipos.filter(t => t.ativo && t.sigla !== 'RET');
    const sel = el('select', { disabled: edicao || pror }, ativos.map(t => el('option', { value: t.sigla }, t.sigla + ' — ' + t.tipo)));
    sel.value = pror ? 'PDE' : (edicao ? reg.sigla : ativos[0] ? ativos[0].sigla : '');
    const mod = el('select', {});
    const cim = el('input', { inputmode: 'numeric', value: reg ? reg.cim : '', disabled: edicao || pror });
    const ini = el('input', { type: 'date', value: reg ? reg.dataInicio : '', disabled: pror || (edicao && !!reg.idOriginal) });
    const fim = el('input', { type: 'date', value: reg ? reg.dataTermino : '' });
    const dias = el('input', { type: 'number', min: 1, max: 366 });
    const just = el('textarea', { rows: 2, maxlength: 500, value: reg ? reg.justificativa : '' });
    const obs = el('textarea', { rows: 2, maxlength: 500, value: reg ? reg.observacoes : '' });
    const sei = el('input', { maxlength: 40, value: reg ? reg.numeroSei : '' });
    const aut = el('input', { maxlength: 80, value: reg ? reg.autorizador : '' });
    const cid = el('input', { maxlength: 20 }), det = el('textarea', { rows: 3, maxlength: 2000 });
    const modL = campo('Modalidade', mod), cimL = campo('CIM', cim), diasL = campo('ou Quantidade de dias', dias);
    const txtL = [campo('Justificativa', just, true), campo('Observações', obs, true)];
    const medL = [campo('CID', cid), campo('Detalhe médico (restrito)', det, true)];
    const aviso = el('p', { class: 'alerta largo', hidden: true });
    const exc = el('input', { type: 'checkbox' }), jex = el('textarea', { rows: 2, maxlength: 500 });
    const excBox = el('div', { class: 'largo', hidden: true },
      el('label', { class: 'linha' }, exc, ' Autorizar exceção às regras (fica registrada com o meu CIM)'),
      campo('Justificativa da exceção (mín. 10 caracteres)', jex));
    const form = el('form', { class: 'grade' }, campo('Tipo', sel), modL, cimL, campo('Início', ini), campo('Término', fim), diasL,
      txtL, campo('Nº SEI', sei), campo('Autorizador', aut), medL, aviso, excBox);

    // Mostra o texto completo da modalidade escolhida ao passar o mouse sobre o campo.
    function atualizarDicaModalidade() {
      mod.title = mod.value ? rotuloModalidade(sel.value, mod.value) : '';
    }

    function atualizar() {
      const t = tipoDe(sel.value), mods = t.modalidades || [];
      mod.replaceChildren(...mods.map(m => el('option', { value: m }, rotuloModalidade(sel.value, m))));
      if (edicao && reg.modalidade) mod.value = reg.modalidade;
      atualizarDicaModalidade();
      modL.hidden = !mods.length; mod.required = mods.length > 0;
      const restrito = !!t.dadosRestritos;
      txtL.forEach(l => { l.hidden = restrito; });
      medL.forEach(l => { l.hidden = !(restrito && ctx.pode('dispensas.medico')); });
      cimL.hidden = pror; cim.required = !pror; ini.required = !pror;
      diasL.hidden = edicao;
    }
    sel.addEventListener('change', atualizar);
    mod.addEventListener('change', atualizarDicaModalidade);
    atualizar();

    function dados() {
      const t = tipoDe(sel.value), d = {};
      if (edicao) { d.id = reg.id; d.versao = reg.versao; }
      else { d.tipo = sel.value; if (pror) d.idDispensaOriginal = base.id; else d.cim = cim.value.trim(); }
      if ((t.modalidades || []).length) d.modalidade = mod.value;
      if (!pror && ini.value) d.dataInicio = ini.value;
      if (fim.value) d.dataTermino = fim.value; else if (dias.value) d.quantidadeDias = dias.value;
      if (!t.dadosRestritos) { d.justificativa = just.value; d.observacoes = obs.value; }
      d.numeroSei = sei.value; d.autorizador = aut.value;
      if (t.dadosRestritos && ctx.pode('dispensas.medico')) {
        if (cid.value || !edicao) d.cid = cid.value;
        if (det.value || !edicao) d.detalheMedico = det.value;
      }
      if (exc.checked) { d.excecao = true; d.justificativaExcecao = jex.value; d.confirmarExcecao = true; }
      return d;
    }
    function mostrar(msg, excecaoPossivel) {
      aviso.textContent = msg; aviso.hidden = false;
      if (excecaoPossivel && ctx.pode('dispensas.excecao')) excBox.hidden = false;
    }

    const verificar = el('button', { type: 'button', class: 'secundario', hidden: edicao }, 'Verificar regras');
    verificar.addEventListener('click', () => {
      if (!form.reportValidity()) return;
      executar(async () => {
        const r = await API.chamar('dispensas.validar', dados());
        if (r.valido) { aviso.hidden = true; avisar(`Dentro das regras: ${dataBR(r.dataInicio)} a ${dataBR(r.dataTermino)}, ${r.quantidadeDias} dia(s). Apresentação em ${dataBR(r.dataApresentacao)}.`); }
        else mostrar(r.violacoes.map(v => v.mensagem).join(' ') + (r.podeExcecao ? '' : ' Seu perfil não pode autorizar exceção.'), r.podeExcecao);
      }, verificar);
    });
    const salvar = el('button', { type: 'button' }, 'Salvar');
    const dlg = modal(edicao ? 'Editar dispensa' : (pror ? 'Prorrogar dispensa emergencial' : 'Nova dispensa'), form, [verificar, salvar]);
    salvar.addEventListener('click', () => {
      if (!form.reportValidity()) return;
      if (!edicao && !fim.value && !dias.value) { avisar('Informe a data de término ou a quantidade de dias.', 'erro'); return; }
      if (exc.checked && jex.value.trim().length < 10) { avisar('Justificativa da exceção: mínimo de 10 caracteres.', 'erro'); return; }
      executar(async () => {
        try { await API.chamar(edicao ? 'dispensas.editar' : 'dispensas.criar', dados(), { escrita: true, idEnvio }); }
        catch (e) { if (e.codigo === 'REGRA') { mostrar(e.message, true); return; } throw e; }
        dlg.close(); avisar('Dispensa salva.'); await carregar();
      }, salvar);
    });
  }

  // Pede já, em paralelo com a moldura da página, o que a tela vai usar (o código abaixo recebe a resposta em andamento).
  API.pre('pesquisa.dispensas', { filtros: {}, pagina: 1 });
  API.pre('tipos.listar', {});

  iniciarPagina('dispensas.html', async c => {
    ctx = c;
    // Diagnóstico: confirma no console (F12) qual versão está carregada e se a sessão tem a permissão de excluir.
    try {
      console.info('[dispensas.js v' + VERSAO + '] missão ativa:', !!c.ativa,
        '| dispensas.excluir:', !!c.pode('dispensas.excluir'));
    } catch (e) { console.warn('[dispensas.js v' + VERSAO + '] não foi possível verificar permissões.', e); }
    const pre = API.chamar('pesquisa.dispensas', { filtros, pagina });
    pre.catch(() => {});
    tipos = (await API.chamar('tipos.listar')).tipos;
    const f = el('form', { class: 'painel' }, el('div', { class: 'grade' },
      campo('CIM', el('input', { name: 'cim', inputmode: 'numeric' })), campo('Nome', el('input', { name: 'nome' })),
      campo('Tipo', el('select', { name: 'tipo' }, el('option', { value: '' }, 'Todos'), tipos.map(t => el('option', { value: t.sigla }, t.sigla)))),
      campo('Status', el('select', { name: 'status' }, el('option', { value: '' }, 'Todos'), STATUS.map(s => el('option', { value: s }, s)))),
      campo('Período de', el('input', { name: 'periodoDe', type: 'date' })), campo('até', el('input', { name: 'periodoAte', type: 'date' })),
      campo('Nº SEI', el('input', { name: 'numeroSei' }))),
      el('button', {}, 'Pesquisar'), ' ', el('button', { type: 'reset', class: 'secundario' }, 'Limpar'));
    f.addEventListener('submit', ev => {
      ev.preventDefault(); filtros = {};
      new FormData(f).forEach((v, k) => { if (String(v).trim()) filtros[k] = String(v).trim(); });
      pagina = 1; executar(carregar);
    });
    f.addEventListener('reset', () => setTimeout(() => { filtros = {}; pagina = 1; executar(carregar); }));
    $('#pagina').replaceChildren(
      el('div', { class: 'cabecalho' }, el('h1', {}, 'Dispensas'),
        c.ativa && c.pode('dispensas.criar') && el('button', { onclick: () => formulario(null) }, 'Nova dispensa')),
      f, el('div', { id: 'tabela' }), el('div', { id: 'paginacao', class: 'botoes' }));
    await carregar(pre);
  });
})();
