(function () {
  'use strict';
  const { $, el, campo, tabela, selo, dataBR, avisar, executar, modal, iniciarPagina } = APP;
  let ctx;
  const sn = v => v ? 'Sim' : 'Não';

  function selSimNao(v) { const s = el('select', {}, el('option', { value: 'SIM' }, 'Sim'), el('option', { value: 'NAO' }, 'Não')); s.value = v ? 'SIM' : 'NAO'; return s; }

  function editarRegra(r) {
    const lim = el('input', { type: 'number', min: 1, max: 366, value: r.limiteMaximoDias, placeholder: 'sem limite' });
    const conta = selSimNao(r.contaNoLimiteGeral), exc = selSimNao(r.permiteExcecao), ativo = selSimNao(r.ativo);
    const perfil = el('select', {}, ['OPERADOR', 'GESTOR', 'ADMINISTRADOR'].map(p => el('option', { value: p }, p)));
    perfil.value = r.perfilAutorizador || 'GESTOR';
    const vi = el('input', { type: 'date', value: r.vigenciaInicial }), vf = el('input', { type: 'date', value: r.vigenciaFinal });
    const just = el('textarea', { rows: 2, maxlength: 300 });
    const ok = el('button', { type: 'button' }, 'Salvar regra');
    const d = modal('Regra · ' + r.tipo + (r.modalidade ? ' ' + r.modalidade : ''), el('div', { class: 'grade' },
      campo('Limite máximo de dias (vazio = sem limite)', lim), campo('Conta no limite geral', conta), campo('Permite exceção', exc),
      campo('Perfil mínimo que autoriza exceção', perfil), campo('Vigência inicial', vi), campo('Vigência final', vf),
      campo('Ativa', ativo), campo('Justificativa da alteração (mín. 5 caracteres)', just, true)), ok);
    ok.addEventListener('click', () => executar(async () => {
      await API.chamar('regras.editar', { idRegra: r.idRegra, limiteMaximoDias: lim.value, contaNoLimiteGeral: conta.value === 'SIM',
        permiteExcecao: exc.value === 'SIM', ativo: ativo.value === 'SIM', perfilAutorizador: perfil.value,
        vigenciaInicial: vi.value, vigenciaFinal: vf.value, justificativa: just.value }, { escrita: true });
      d.close(); avisar('Regra atualizada.'); await carregar();
    }, ok));
  }

  function editarTipo(t) {
    const ativo = selSimNao(t.ativo), ordem = el('input', { type: 'number', min: 1, max: 99, value: t.ordem });
    const desc = el('textarea', { rows: 3, maxlength: 500, value: t.descricao });
    const ok = el('button', { type: 'button' }, 'Salvar tipo');
    const d = modal('Tipo · ' + t.sigla, el('div', { class: 'grade' }, campo('Ativo nesta missão', ativo), campo('Ordem', ordem), campo('Descrição', desc, true)), ok);
    ok.addEventListener('click', () => executar(async () => {
      await API.chamar('tipos.alterar', { idTipo: t.idTipo, ativo: ativo.value === 'SIM', ordem: ordem.value, descricao: desc.value }, { escrita: true });
      d.close(); avisar('Tipo atualizado.'); await carregar();
    }, ok));
  }

  function formParametros(p) {
    const f = {
      geral: el('input', { type: 'number', step: '0.01', min: 0.01, max: 100, value: p.percentualLimiteGeral }),
      dr30: el('input', { type: 'number', step: '0.01', min: 0, max: 100, value: p.percentualLimiteDR30 }),
      min: el('input', { type: 'number', min: 0, max: 365, value: p.antecedenciaMinDR }),
      max: el('input', { type: 'number', min: 0, max: 730, value: p.antecedenciaMaxDR }),
      tol: el('input', { type: 'number', min: 0, max: 30, value: p.toleranciaApresentacaoDias }),
      crit: el('select', {}, el('option', { value: 'MODALIDADE_III' }, 'Modalidade III'), el('option', { value: 'DURACAO_30' }, 'Duração de 30 dias ou mais'))
    };
    f.crit.value = p.dr30Criterio;
    const salvar = el('button', {}, 'Salvar parâmetros');
    salvar.addEventListener('click', () => executar(async () => {
      if (Number(f.geral.value) !== Number(p.percentualLimiteGeral)) await API.chamar('missoes.definirPercentual', { percentual: f.geral.value }, { escrita: true });
      await API.chamar('regras.definirParametros', { percentualDR30: f.dr30.value, antecedenciaMinDR: f.min.value, antecedenciaMaxDR: f.max.value,
        toleranciaApresentacaoDias: f.tol.value, dr30Criterio: f.crit.value }, { escrita: true });
      avisar('Parâmetros salvos.'); await carregar();
    }, salvar));
    const edita = ctx.ativa && ctx.pode('config.editar');
    return el('div', { class: 'painel' }, el('h2', {}, 'Parâmetros da missão'), el('div', { class: 'grade' },
      campo('Limite geral (% do total cadastrado)', f.geral), campo('Limite de DR de 30 dias (%)', f.dr30),
      campo('DR: antecedência mínima (dias)', f.min), campo('DR: antecedência máxima (dias)', f.max),
      campo('Tolerância da apresentação (dias)', f.tol), campo('Critério da DR de 30 dias', f.crit), edita ? salvar : ''));
  }

  async function carregar() {
    const [rg, tp, op] = await Promise.all([API.chamar('regras.listar'), API.chamar('tipos.listar'),
      ctx.pode('auditoria.ver') ? API.chamar('operacoes.listar', { limite: 50 }) : null]);
    const edita = ctx.ativa && ctx.pode('config.editar');
    const nodes = [
      formParametros(rg.parametros),
      el('h2', {}, 'Tipos de dispensa'),
      tabela(['Sigla', 'Tipo', 'Modalidades', 'Ativo', 'Ordem', 'Restrito', 'Ações'], tp.tipos.map(t => [t.sigla, t.tipo, t.modalidades.join(', '),
        selo(t.ativo ? 'ATIVO' : 'INATIVO'), t.ordem, sn(t.dadosRestritos), edita && el('button', { class: 'secundario', onclick: () => editarTipo(t) }, 'Editar')])),
      el('h2', {}, 'Regras'),
      tabela(['Tipo', 'Modalidade', 'Máx. dias', 'Conta no limite', 'Exceção', 'Autoriza', 'Vigência', 'Ativa', 'Ações'],
        rg.regras.map(r => [r.tipo, r.modalidade, r.limiteMaximoDias || 'sem limite', sn(r.contaNoLimiteGeral), sn(r.permiteExcecao),
          r.perfilAutorizador, (dataBR(r.vigenciaInicial) || '—') + ' a ' + (dataBR(r.vigenciaFinal) || '—'), sn(r.ativo),
          edita && el('button', { class: 'secundario', onclick: () => editarRegra(r) }, 'Editar')]))];
    if (ctx.pode('auditoria.ver')) {
      nodes.push(el('h2', {}, 'Operações administrativas recentes'),
        tabela(['Data/hora', 'Usuário', 'Tipo', 'Descrição', 'Status'], op.operacoes.map(o => [o.dataHora, o.usuario, o.tipo, o.descricao, o.status])));
    }
    $('#conteudo').replaceChildren(...nodes);
  }

  // Pede já, em paralelo com a moldura da página, o que carregar() vai usar.
  API.pre('regras.listar', {});
  API.pre('tipos.listar', {});

  iniciarPagina('regras.html', async c => {
    ctx = c;
    $('#pagina').replaceChildren(el('h1', {}, 'Regras e parâmetros'), el('div', { id: 'conteudo' }));
    await carregar();
  });
})();
