(function () {
  'use strict';
  const { $, el, campo, tabela, selo, dataBR, hojeISO, avisar, executar, modal, iniciarPagina } = APP;
  const STATUS = ['AGENDADA', 'EM DISPENSA', 'APRESENTAÇÃO PENDENTE', 'ATRASADO', 'RETORNOU'];
  let ctx, filtros = { status: 'PENDENTES' };

  async function carregar() {
    const r = await API.chamar('apresentacoes.listar', filtros);
    const linhas = r.apresentacoes.map(a => [a.nome, a.cim, a.tipo, dataBR(a.dataInicio), dataBR(a.dataTermino),
      dataBR(a.dataPrevista), dataBR(a.dataEfetiva), selo(a.status),
      a.status === 'ATRASADO' || a.status === 'APRESENTAÇÃO PENDENTE' ? a.diasAtraso + ' dia(s)' : '',
      [ctx.ativa && ['EM DISPENSA', 'APRESENTAÇÃO PENDENTE', 'ATRASADO'].includes(a.status) && ctx.pode('apresentacoes.confirmar') &&
          el('button', { onclick: () => confirmar(a) }, 'Confirmar retorno'),
        ctx.ativa && a.status === 'RETORNOU' && ctx.pode('apresentacoes.corrigir') && el('button', { class: 'secundario', onclick: () => corrigir(a) }, 'Corrigir'),
        ctx.ativa && a.status === 'RETORNOU' && ctx.pode('apresentacoes.corrigir') && el('button', { class: 'perigo', onclick: () => anular(a) }, 'Anular')]]);
    $('#tabela').replaceChildren(el('p', {}, 'Hoje: ' + dataBR(r.hoje) + ' · ' + r.apresentacoes.length + ' registro(s).'),
      tabela(['Nome', 'CIM', 'Tipo', 'Início', 'Término', 'Prevista', 'Efetiva', 'Status', 'Atraso', 'Ações'], linhas));
  }

  function confirmar(a) {
    const data = el('input', { type: 'date', value: hojeISO(), max: hojeISO(), required: true });
    const obs = el('textarea', { rows: 2, maxlength: 500 });
    const ok = el('button', { type: 'button' }, 'Confirmar retorno');
    const d = modal('Confirmar retorno · ' + a.nome, el('div', {},
      el('p', {}, `Apresentação prevista: ${dataBR(a.dataPrevista)}. O retorno vale para toda a cadeia (dispensa + prorrogações).`),
      campo('Data efetiva da apresentação', data), campo('Observações', obs)), ok);
    ok.addEventListener('click', () => executar(async () => {
      await API.chamar('apresentacoes.confirmar', { idDispensa: a.idDispensa, dataEfetiva: data.value, observacoes: obs.value }, { escrita: true });
      d.close(); avisar('Retorno confirmado.'); await carregar();
    }, ok));
  }

  function corrigir(a) {
    const data = el('input', { type: 'date', value: a.dataEfetiva, max: hojeISO() });
    const just = el('textarea', { rows: 2, maxlength: 300 });
    const ok = el('button', { type: 'button' }, 'Salvar correção');
    const d = modal('Corrigir retorno · ' + a.nome, el('div', {}, campo('Nova data efetiva', data), campo('Justificativa (mín. 5 caracteres)', just)), ok);
    ok.addEventListener('click', () => executar(async () => {
      await API.chamar('apresentacoes.corrigir', { idDispensa: a.idDispensa, dataEfetiva: data.value, justificativa: just.value }, { escrita: true });
      d.close(); avisar('Retorno corrigido.'); await carregar();
    }, ok));
  }

  function anular(a) {
    const just = el('textarea', { rows: 2, maxlength: 300 });
    const ok = el('button', { type: 'button', class: 'perigo' }, 'Anular retorno');
    const d = modal('Anular retorno · ' + a.nome, el('div', {},
      el('p', {}, 'A linha não é apagada: fica marcada como ANULADO e a pessoa volta à situação pendente.'),
      campo('Justificativa (mín. 5 caracteres)', just)), ok);
    ok.addEventListener('click', () => executar(async () => {
      await API.chamar('apresentacoes.anular', { idDispensa: a.idDispensa, justificativa: just.value, confirmar: true }, { escrita: true });
      d.close(); avisar('Retorno anulado.'); await carregar();
    }, ok));
  }

  API.pre('apresentacoes.listar', { status: 'PENDENTES' });   // filtro inicial de carregar()

  iniciarPagina('apresentacoes.html', async c => {
    ctx = c;
    const f = el('form', { class: 'painel' }, el('div', { class: 'grade' },
      campo('Situação', el('select', { name: 'status' }, el('option', { value: 'PENDENTES' }, 'Em aberto (não retornaram)'),
        el('option', { value: 'TODOS' }, 'Todas'), STATUS.map(s => el('option', { value: s }, s)))),
      campo('CIM', el('input', { name: 'cim', inputmode: 'numeric' })), campo('Nome', el('input', { name: 'nome' })),
      campo('Prevista de', el('input', { name: 'de', type: 'date' })), campo('até', el('input', { name: 'ate', type: 'date' }))),
      el('button', {}, 'Pesquisar'), ' ', el('button', { type: 'reset', class: 'secundario' }, 'Limpar'));
    f.addEventListener('submit', ev => {
      ev.preventDefault(); filtros = {};
      new FormData(f).forEach((v, k) => { if (String(v).trim()) filtros[k] = String(v).trim(); });
      executar(carregar);
    });
    f.addEventListener('reset', () => setTimeout(() => { filtros = { status: 'PENDENTES' }; executar(carregar); }));
    $('#pagina').replaceChildren(el('h1', {}, 'Apresentações e retornos'), f, el('div', { id: 'tabela' }));
    await carregar();
  });
})();
