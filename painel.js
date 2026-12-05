(function () {
  'use strict';

  const { $, el, campo, tabela, selo, dataBR, hojeISO, executar, modal, iniciarPagina } = APP;
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const p2 = n => String(n).padStart(2, '0');
  const numero = v => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };

  function bloco(titulo, conteudo, classe) {
    return el('section', { class: 'painel painel-dashboard ' + (classe || '') },
      el('div', { class: 'dashboard-titulo' }, el('h2', {}, titulo)),
      conteudo);
  }

  function card(titulo, valor, icone, classe, apoio) {
    return el('article', { class: 'kpi-card ' + (classe || '') },
      el('div', { class: 'kpi-topo' },
        el('span', { class: 'kpi-icone', 'aria-hidden': 'true' }, icone),
        el('span', { class: 'kpi-legenda' }, titulo)),
      el('strong', { class: 'kpi-valor' }, String(valor ?? 0)),
      apoio ? el('span', { class: 'kpi-apoio' }, apoio) : '');
  }

  function listaApres(titulo, lista, classe) {
    const conteudo = tabela(
      ['Nome', 'CIM', 'Tipo', 'Término', 'Prevista', 'Status'],
      lista.map(a => [
        a.nome,
        a.cim,
        a.tipo,
        dataBR(a.dataTermino),
        dataBR(a.dataPrevista),
        selo(a.status)
      ]),
      'Nenhum registro nesta categoria.'
    );
    return bloco(titulo, conteudo, 'lista-apresentacoes ' + (classe || ''));
  }

  function painelLimites(s) {
    const limite = numero(s.limiteGeral);
    const utilizado = numero(s.contamNoLimite);
    const restante = numero(s.restanteLimite);
    const percentual = limite > 0 ? Math.min(100, Math.max(0, (utilizado / limite) * 100)) : 0;
    const estado = limite > 0 && utilizado >= limite ? 'limite-critico' :
      (limite > 0 && percentual >= 80 ? 'limite-atencao' : 'limite-normal');

    const barra = el('div', { class: 'limite-barra', role: 'progressbar',
      'aria-label': 'Utilização do limite geral',
      'aria-valuemin': '0',
      'aria-valuemax': String(limite || 100),
      'aria-valuenow': String(Math.min(utilizado, limite || 0)) },
      el('span', { class: 'limite-preenchimento ' + estado }));
    if (limite > 0) barra.firstChild.style.width = percentual + '%';

    return bloco('Controle do limite geral',
      el('div', { class: 'limite-conteudo' },
        el('div', { class: 'limite-numeros' },
          el('div', {}, el('span', { class: 'dado-legenda' }, 'Utilizado'),
            el('strong', {}, String(utilizado))),
          el('div', {}, el('span', { class: 'dado-legenda' }, 'Limite permitido'),
            el('strong', {}, limite ? String(limite) : 'Não definido')),
          el('div', {}, el('span', { class: 'dado-legenda' }, 'Vagas restantes'),
            el('strong', {}, String(restante)))),
        barra,
        el('div', { class: 'limite-rodape' },
          limite > 0 ? (percentual.toFixed(0) + '% do limite utilizado') : 'Não há limite geral numérico configurado.')),
      'secao-limites');
  }

  function graficosResumo(s) {
    const disponivel = numero(s.disponivel);
    const emDispensa = numero(s.emDispensa);
    const total = disponivel + emDispensa;
    const percentualDisp = total > 0 ? (disponivel / total) * 100 : 0;
    const percentualAfast = total > 0 ? (emDispensa / total) * 100 : 0;

    const distribuicao = el('div', { class: 'grafico-distribuicao' },
      el('div', { class: 'grafico-linha' },
        el('div', { class: 'grafico-legenda' },
          el('span', { class: 'ponto ponto-verde' }),
          el('span', {}, 'Disponíveis'),
          el('strong', {}, String(disponivel))),
        el('div', { class: 'grafico-trilho' },
          el('span', { class: 'grafico-preenchimento preenchimento-verde' }))),
      el('div', { class: 'grafico-linha' },
        el('div', { class: 'grafico-legenda' },
          el('span', { class: 'ponto ponto-azul' }),
          el('span', {}, 'Em dispensa'),
          el('strong', {}, String(emDispensa))),
        el('div', { class: 'grafico-trilho' },
          el('span', { class: 'grafico-preenchimento preenchimento-azul' }))));

    distribuicao.querySelector('.preenchimento-verde').style.width = percentualDisp + '%';
    distribuicao.querySelector('.preenchimento-azul').style.width = percentualAfast + '%';

    return bloco('Situação do efetivo', distribuicao, 'grafico-card');
  }

  function graficoTipos(porTipo) {
    const dados = Array.isArray(porTipo) ? porTipo : [];
    if (!dados.length) {
      return bloco('Dispensas por modalidade',
        el('p', { class: 'estado-vazio' }, 'Não há dispensas registradas para apresentar neste resumo.'),
        'grafico-card');
    }

    const maior = Math.max(1, ...dados.map(x => numero(x.quantidade)));
    const linhas = dados.map(item => {
      const quantidade = numero(item.quantidade);
      const linha = el('div', { class: 'tipo-linha' },
        el('div', { class: 'tipo-cabecalho' },
          el('span', {}, item.tipo || 'Não informado'),
          el('strong', {}, String(quantidade))),
        el('div', { class: 'grafico-trilho' },
          el('span', { class: 'grafico-preenchimento preenchimento-verde' })));
      linha.querySelector('.grafico-preenchimento').style.width = (quantidade / maior * 100) + '%';
      return linha;
    });

    return bloco('Dispensas por modalidade', el('div', { class: 'tipos-grafico' }, linhas), 'grafico-card');
  }
    async function resumo(data) {
    const r = await API.chamar('dashboard.resumo', data ? { data } : {});
    const s = r.situacao, ap = r.apresentacoes;

    const indicadores = el('div', { class: 'dashboard-kpis' },
      card('Total cadastrado', s.totalCadastrado, 'US', 'kpi-total', 'Efetivo da missão'),
      card('Em dispensa', s.emDispensa, 'AF', 'kpi-afastado', 'Afastamentos na data'),
      card('Disponíveis', s.disponivel, 'OK', 'kpi-disponivel', 'Fora de dispensa'),
      card('Limite geral', s.limiteGeral, 'LG', 'kpi-limite', 'Limite regulamentar'),
      card('Contam no limite', s.contamNoLimite, 'CL', 'kpi-contam', 'Ocupação atual'),
      card('Vagas restantes', s.restanteLimite, 'VR', 'kpi-vagas', 'Disponibilidade do limite'));

    const afastados = tabela(
      ['Nome', 'CIM', 'Cargo', 'Unidade', 'Dispensas', 'Sem retorno'],
      s.afastados.map(p => [
        p.nome,
        p.cim,
        p.cargo,
        [p.batalhao, p.companhia].filter(Boolean).join(' / '),
        p.registros.map(x => x.sigla + ' ' + dataBR(x.dataInicio) + '–' + dataBR(x.dataTermino)).join('; '),
        p.semRetorno ? 'Sim' : '—'
      ]),
      'Ninguém afastado nesta data.'
    );

    const aviso = el('div', { class: 'alerta dashboard-aviso' }, s.mensagem || 'Resumo atualizado.');
    const resumoTopo = el('div', { class: 'dashboard-resumo-topo' },
      el('div', {}, el('span', { class: 'dashboard-overline' }, 'VISÃO GERAL DA MISSÃO'),
        el('h2', {}, 'Situação do efetivo'),
        el('p', {}, 'Dados consolidados para a data de referência selecionada.')),
      el('span', { class: 'data-referencia' }, 'Referência: ' + dataBR(s.data)));

    const graficos = el('div', { class: 'dashboard-graficos' },
      graficosResumo(s),
      graficoTipos(r.porTipo));

    const afastadosSecao = bloco('Profissionais afastados em ' + dataBR(s.data), afastados, 'secao-afastados');

    $('#resumo').replaceChildren(
      resumoTopo,
      indicadores,
      aviso,
      painelLimites(s),
      graficos,
      afastadosSecao,
      listaApres('Apresentações previstas nos próximos ' + ap.janelaDias + ' dias', ap.previstas, 'previstas'),
      listaApres('Apresentações pendentes', ap.pendentes, 'pendentes'),
      listaApres('Apresentações atrasadas', ap.atrasadas, 'atrasadas')
    );
  }

  function detalheDia(iso, evs) {
    modal('Afastados em ' + dataBR(iso), tabela(
      ['Nome', 'CIM', 'Tipo', 'Período', 'Status'],
      evs.map(e => [
        e.nome,
        e.cim,
        e.sigla + (e.modalidade ? ' ' + e.modalidade : ''),
        dataBR(e.dataInicio) + ' a ' + dataBR(e.dataFimExibida),
        selo(e.status)
      ]),
      'Ninguém afastado.'
    ));
  }

  async function calendario(ano, mes) {
    const r = await API.chamar('calendario.consultar', { ano, mes });
    const total = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
    const prim = new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay();
    const celulas = SEMANA.map(s => el('div', { class: 'sem' }, s));

    for (let i = 0; i < prim; i++) {
      celulas.push(el('div', { class: 'dia vazio', 'aria-hidden': 'true' }));
    }

    for (let d = 1; d <= total; d++) {
      const iso = ano + '-' + p2(mes) + '-' + p2(d);
      const evs = r.eventos.filter(e => e.dataInicio <= iso && iso <= e.dataFimExibida);
      const chips = evs.slice(0, 5).map(e => {
        const c = el('i', { class: 'chip' });
        c.style.background = e.cor;
        c.setAttribute('title', e.nome || 'Afastamento');
        return c;
      });
      const botao = el('button', {
        type: 'button',
        class: 'dia' + (iso === r.hoje ? ' hoje' : '') + (evs.length ? ' com-evento' : ''),
        onclick: () => detalheDia(iso, evs),
        'aria-label': d + ' de ' + MESES[mes - 1] + ', ' + evs.length + ' afastamento(s)'
      },
        el('b', { class: 'dia-numero' }, d),
        evs.length ? el('small', {}, evs.length + (evs.length === 1 ? ' afastado' : ' afastados')) : '',
        el('span', { class: 'dia-chips' }, chips)
      );
      celulas.push(botao);
    }

    const leg = el('div', { class: 'legenda' }, Object.keys(r.cores).map(k => {
      const c = el('i', { class: 'chip' });
      c.style.background = r.cores[k];
      return el('span', { class: 'legenda-item' }, c, k.replace('|', ' ').trim());
    }));

    $('#calendario').replaceChildren(
      el('div', { class: 'cal' }, celulas),
      leg
    );
  }

  iniciarPagina('painel.html', async c => {
    const hoje = hojeISO();
    const anoAtual = Number(hoje.slice(0, 4));
    const mesAtual = Number(hoje.slice(5, 7));

    const data = el('input', { type: 'date', value: hoje, 'aria-label': 'Data de referência' });
    const mes = el('select', {}, MESES.map((m, i) => el('option', { value: i + 1 }, m)));
    mes.value = mesAtual;
    const ano = el('input', { type: 'number', min: 2000, max: 2100, value: anoAtual, 'aria-label': 'Ano do calendário' });

    const ir = el('button', {
      class: 'secundario',
      onclick: () => executar(() => resumo(data.value))
    }, 'Consultar data');

    const cal = el('button', {
      class: 'secundario',
      onclick: () => executar(() => calendario(Number(ano.value), Number(mes.value)))
    }, 'Atualizar calendário');

    const filtro = el('section', { class: 'painel painel-dashboard filtro-dashboard' },
      el('div', { class: 'filtro-campos' },
        campo('Data de referência', data),
        ir));

    const calendarioControles = el('div', { class: 'calendario-controles' },
      campo('Mês', mes),
      campo('Ano', ano),
      cal);

    $('#pagina').replaceChildren(
      el('div', { class: 'pagina-dashboard-cabecalho' },
        el('div', {}, el('span', { class: 'dashboard-overline' }, 'FNSP • GESTÃO DE EFETIVO'),
          el('h1', {}, 'Painel operacional'),
          el('p', {}, 'Acompanhamento de dispensas, apresentações e disponibilidade do efetivo.'))),
      filtro,
      el('div', { id: 'resumo', class: 'resumo-dashboard' }),
      bloco('Calendário de dispensas',
        el('div', { class: 'calendario-wrapper' },
          calendarioControles,
          el('div', { id: 'calendario' })),
        'secao-calendario')
    );

    await Promise.all([
      resumo(''),
      calendario(anoAtual, mesAtual)
    ]);
  });
})();
