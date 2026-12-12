(function () {
  'use strict';
  const { $, el, campo, tabela, hojeISO, avisar, executar, iniciarPagina, carregarScript } = APP;
  const PARAMS = { EFETIVO_DISPONIVEL: ['data'], DISPENSAS_PERIODO: ['ini', 'fim', 'status', 'tdisp', 'canc'] };

  API.pre('relatorios.listar', {});

  iniciarPagina('relatorios.html', async c => {
    const { relatorios } = await API.chamar('relatorios.listar');
    const sel = el('select', {}, relatorios.map(r => el('option', { value: r.tipo }, r.titulo)));
    const data = el('input', { type: 'date', value: hojeISO() });
    const ini = el('input', { type: 'date', value: hojeISO() }), fim = el('input', { type: 'date', value: hojeISO() });
    const status = el('select', {}, el('option', { value: '' }, 'Todos'),
      ['AGENDADA', 'EM DISPENSA', 'APRESENTAÇÃO PENDENTE', 'ATRASADO', 'RETORNOU', 'CANCELADO'].map(s => el('option', { value: s }, s)));
    const tdisp = el('select', {}, el('option', { value: '' }, 'Todos'), ['DR', 'DE', 'PDE', 'DPF', 'MED'].map(s => el('option', { value: s }, s)));
    const canc = el('input', { type: 'checkbox' });
    const campos = { data: campo('Data', data), ini: campo('Período de', ini), fim: campo('até', fim), status: campo('Status', status),
      tdisp: campo('Tipo de dispensa', tdisp), canc: el('label', { class: 'linha' }, canc, ' Incluir canceladas') };
    const atualizar = () => Object.keys(campos).forEach(k => { campos[k].hidden = !(PARAMS[sel.value] || []).includes(k); });
    sel.addEventListener('change', atualizar); atualizar();

    function pedido(formato) {
      const d = { tipo: sel.value, formato }, p = PARAMS[sel.value] || [];
      if (p.includes('data') && data.value) d.data = data.value;
      if (p.includes('ini')) {
        if (ini.value) d.dataInicial = ini.value;
        if (fim.value) d.dataFinal = fim.value;
        if (status.value) d.status = status.value;
        if (tdisp.value) d.tipoDispensa = tdisp.value;
        d.incluirCanceladas = canc.checked;
      }
      return d;
    }
    const mostrar = async imprimir => {
      const r = await API.chamar('relatorios.gerar', pedido('TELA'));
      $('#resultado').replaceChildren(el('h2', {}, r.titulo),
        el('p', {}, Object.keys(r.resumo).map(k => k + ': ' + r.resumo[k]).join(' · ')),
        tabela(r.cabecalhos, r.linhas, 'Nenhum registro.'));
      if (imprimir) setTimeout(() => window.print(), 200);
    };
    const exportar = formato => async () => {
      const r = await API.chamar('relatorios.gerar', pedido(formato));
      if (formato === 'XLSX') await carregarScript('exceljs_min.js');
      await PLANILHA.exportar({ nomeArquivo: sel.value.toLowerCase() + '_' + hojeISO() + '.' + formato.toLowerCase(),
        cabecalhos: r.cabecalhos, linhas: r.linhas }, formato);
      avisar(r.linhas.length + ' linha(s) exportada(s).');
    };
    const bt = (t, fn, cls) => { const b = el('button', { class: cls || '' }, t); b.addEventListener('click', () => executar(fn, b)); return b; };
    $('#pagina').replaceChildren(el('h1', {}, 'Relatórios'),
      el('div', { class: 'painel' }, el('div', { class: 'grade' }, campo('Relatório', sel), Object.values(campos)),
        el('div', { class: 'botoes' }, bt('Visualizar', () => mostrar(false)),
          c.pode('relatorios.exportar') && bt('Excel', exportar('XLSX'), 'secundario'),
          c.pode('relatorios.exportar') && bt('CSV', exportar('CSV'), 'secundario'),
          bt('Imprimir / PDF', () => mostrar(true), 'secundario'))),
      el('div', { id: 'resultado' }));
  });
})();
