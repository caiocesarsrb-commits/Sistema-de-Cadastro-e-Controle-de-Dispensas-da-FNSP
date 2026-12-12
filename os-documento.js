/* FNSP — impressão de uma Ordem de Serviço com o cabeçalho institucional (modelo SEI). */
(function () {
  'use strict';
  const { el, dataBR } = APP;

  // Ajuste aqui se o sistema for usado por outra Força Nacional estadual.
  const UNIDADE = 'Operações da Força Nacional - Maranhão';
  const SIGLA = 'FN-MA';
  const ORGAOS = ['Ministério da Segurança Pública', 'Secretaria Nacional de Segurança Pública',
    'Diretoria da Força Nacional de Segurança Pública', 'Coordenação-Geral de Operações da Força Nacional', UNIDADE];

  /** "435" + data de 2026 → 435/2026/FN-MA/... (aceita número já digitado como "435/2026"). */
  function numeroCompleto(o) {
    const m = String(o.numeroOs).trim().match(/^(.+?)\s*\/\s*(\d{4})$/);
    const numero = m ? m[1] : String(o.numeroOs).trim();
    const ano = m ? m[2] : String(o.data || '').slice(0, 4);
    return [numero, ano, SIGLA, 'CGOFN/DFNSP/SENASP'].filter(Boolean).join('/');
  }

  function montar(o, relatorio) {
    const data = (dataBR(o.data) || '—') + (o.dataFim && o.dataFim !== o.data ? ' a ' + dataBR(o.dataFim) : '');
    const linhas = [['Operação', o.operacao], ['Modalidade', o.modalidade], ['Motivo', o.motivo],
      ['Cidade de origem', o.origem], ['Cidade de destino', o.destino], ['Data', data], ['Dias', o.dias],
      ['Relatório de embarque', relatorio], ['Observações', o.observacoes]];
    return el('div', { id: 'os-doc' },
      el('header', { class: 'os-doc-cab' },
        el('img', { src: 'brasao.png', alt: 'Brasão da República' }),
        ORGAOS.map(t => el('div', {}, t))),
      el('h1', { class: 'os-doc-titulo' }, 'ORDEM DE SERVIÇO DFNSP N.º ' + numeroCompleto(o)),
      o.operacional === 'CANCELADA' ? el('p', { class: 'os-doc-cancelada' }, 'MOVIMENTAÇÃO CANCELADA') : '',
      el('table', { class: 'os-doc-dados' }, el('tbody', {}, linhas.map(([k, v]) =>
        el('tr', {}, el('th', {}, k), el('td', {}, v === '' || v == null ? '—' : String(v)))))),
      o.sei ? el('p', { class: 'os-doc-sei' }, 'SEI nº ' + o.sei) : '');
  }

  async function imprimir(o, relatorio) {
    const antigo = document.getElementById('os-doc');
    if (antigo) antigo.remove();
    const doc = montar(o, relatorio);
    document.body.append(doc);
    try { await doc.querySelector('img').decode(); } catch (e) { /* imprime mesmo sem o brasão */ }
    const titulo = document.title;                       // vira o nome sugerido do PDF
    document.title = 'Ordem de Servico DFNSP ' + String(o.numeroOs).replace(/[\\/]/g, '-');
    document.body.classList.add('imprimindo-os');
    window.addEventListener('afterprint', () => {
      document.body.classList.remove('imprimindo-os');
      document.title = titulo;
      doc.remove();
    }, { once: true });
    window.print();
  }

  window.OSDOC = { imprimir };
})();
