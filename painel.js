(function () {
  'use strict';
  const { $, el, campo, tabela, selo, dataBR, hojeISO, executar, modal, iniciarPagina } = APP;
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const p2 = n => String(n).padStart(2, '0');
  const card = (t, v) => el('div', { class: 'card' }, el('span', {}, t), el('strong', {}, v));

  function listaApres(titulo, lista) {
    return el('div', { class: 'painel' }, el('h3', {}, titulo + ' (' + lista.length + ')'),
      tabela(['Nome', 'CIM', 'Tipo', 'Término', 'Prevista', 'Status'],
        lista.map(a => [a.nome, a.cim, a.tipo, dataBR(a.dataTermino), dataBR(a.dataPrevista), selo(a.status)]), 'Nenhuma.'));
  }

  async function resumo(data) {
    const r = await API.chamar('dashboard.resumo', data ? { data } : {});
    const s = r.situacao, ap = r.apresentacoes;
    $('#resumo').replaceChildren(
      el('div', { class: 'cards' }, card('Total cadastrado', s.totalCadastrado), card('Em dispensa', s.emDispensa),
        card('Disponíveis', s.disponivel), card('Limite geral', s.limiteGeral), card('Contam no limite', s.contamNoLimite),
        card('Vagas restantes', s.restanteLimite)),
      el('p', { class: 'alerta' }, s.mensagem),
      el('h2', {}, 'Afastados em ' + dataBR(s.data)),
      tabela(['Nome', 'CIM', 'Cargo', 'Unidade', 'Dispensas', 'Sem retorno'],
        s.afastados.map(p => [p.nome, p.cim, p.cargo, [p.batalhao, p.companhia].filter(Boolean).join(' / '),
          p.registros.map(x => x.sigla + ' ' + dataBR(x.dataInicio) + '–' + dataBR(x.dataTermino)).join('; '), p.semRetorno ? 'Sim' : '']),
        'Ninguém afastado nesta data.'),
      r.porTipo.length ? el('p', {}, 'Por tipo: ' + r.porTipo.map(t => t.tipo + ' (' + t.quantidade + ')').join(' · ')) : '',
      listaApres('Apresentações previstas nos próximos ' + ap.janelaDias + ' dias', ap.previstas),
      listaApres('Apresentação pendente', ap.pendentes),
      listaApres('Atrasadas', ap.atrasadas));
  }

  function detalheDia(iso, evs) {
    modal('Afastados em ' + dataBR(iso), tabela(['Nome', 'CIM', 'Tipo', 'Período', 'Status'],
      evs.map(e => [e.nome, e.cim, e.sigla + (e.modalidade ? ' ' + e.modalidade : ''), dataBR(e.dataInicio) + ' a ' + dataBR(e.dataFimExibida), selo(e.status)]),
      'Ninguém afastado.'));
  }

  async function calendario(ano, mes) {
    const r = await API.chamar('calendario.consultar', { ano, mes });
    const total = new Date(Date.UTC(ano, mes, 0)).getUTCDate(), prim = new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay();
    const celulas = SEMANA.map(s => el('div', { class: 'sem' }, s));
    for (let i = 0; i < prim; i++) celulas.push(el('div', { class: 'dia vazio' }));
    for (let d = 1; d <= total; d++) {
      const iso = ano + '-' + p2(mes) + '-' + p2(d);
      const evs = r.eventos.filter(e => e.dataInicio <= iso && iso <= e.dataFimExibida);
      const chips = evs.slice(0, 6).map(e => { const c = el('i', { class: 'chip' }); c.style.background = e.cor; return c; });
      celulas.push(el('button', { type: 'button', class: 'dia' + (iso === r.hoje ? ' hoje' : ''), onclick: () => detalheDia(iso, evs) },
        el('b', {}, d), evs.length ? el('small', {}, evs.length + ' afastado(s)') : '', el('span', {}, chips)));
    }
    const leg = el('div', { class: 'legenda' }, Object.keys(r.cores).map(k => {
      const c = el('i', { class: 'chip' }); c.style.background = r.cores[k];
      return el('span', {}, c, k.replace('|', ' ').trim());
    }));
    $('#calendario').replaceChildren(el('div', { class: 'cal' }, celulas), leg);
  }

  iniciarPagina('painel.html', async c => {
    const hoje = hojeISO(), anoAtual = Number(hoje.slice(0, 4)), mesAtual = Number(hoje.slice(5, 7));
    const data = el('input', { type: 'date', value: hoje });
    const mes = el('select', {}, MESES.map((m, i) => el('option', { value: i + 1 }, m)));
    mes.value = mesAtual;
    const ano = el('input', { type: 'number', min: 2000, max: 2100, value: anoAtual });
    const ir = el('button', { class: 'secundario', onclick: () => executar(() => resumo(data.value)) }, 'Consultar data');
    const cal = el('button', { class: 'secundario', onclick: () => executar(() => calendario(Number(ano.value), Number(mes.value))) }, 'Atualizar calendário');
    $('#pagina').replaceChildren(el('h1', {}, 'Painel'),
      el('div', { class: 'painel' }, el('div', { class: 'grade' }, campo('Data de referência', data), ir)),
      el('div', { id: 'resumo' }),
      el('h2', {}, 'Calendário'),
      el('div', { class: 'painel' }, el('div', { class: 'grade' }, campo('Mês', mes), campo('Ano', ano), cal), el('div', { id: 'calendario' })));
    await Promise.all([resumo(''), calendario(anoAtual, mesAtual)]);
  });
})();
