// Painel do Comando: situação consolidada de todas as missões ativas.
// Dados vêm da rota 'comando.resumo' (COMANDO.gs). Nada é calculado aqui, só exibido.
// Dados do servidor sempre entram via textContent (el() com texto), nunca innerHTML.
(function () {
  'use strict';
  const { $, el, tabela, dataBR, avisar, executar, iniciarPagina } = APP;
  const AUTO_ATUALIZAR_MS = 300000;      // 5 min
  let filtro = '', ultimo = null, assinatura = '';
  const falerta = { grav: '', missao: '', tipo: '' };   // filtros da Central de alertas (só na tela)
  let pode = () => false;                // preenchido em iniciarPagina (mesma regra de permissão do menu)

  const num = v => Number(v || 0).toLocaleString('pt-BR');
  const dataHora = s => {
    const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(s || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] + ' ' + m[4] + ':' + m[5] : '';
  };
  const hora = s => String(s || '').substring(11, 16);
  const ROTULO = { NORMAL: 'Normal', ATENCAO: 'Atenção', CRITICO: 'Crítico', INDISPONIVEL: 'Indisponível' };

  // Origem do alerta (vem do servidor) → tipo exibido e página do registro (mesmas permissões do menu)
  const TIPO_ALERTA = { LIMITE: 'Limite de dispensas', APRESENTACAO: 'Apresentação', OS: 'Ordem de serviço' };
  const DESTINO_ALERTA = {
    LIMITE: ['dispensas.html', 'dispensas.ver'],
    APRESENTACAO: ['apresentacoes.html', 'dispensas.ver'],
    OS: ['ordens.html', 'os.ver']
  };

  // ---------- Peças ----------
  const kpi = (rotulo, valor, apoio, cor) =>
    el('div', { class: 'cmd-kpi ' + (cor || '') }, el('span', {}, rotulo), el('strong', {}, num(valor)), apoio ? el('small', {}, apoio) : '');

  // Agrupa indicadores por finalidade (apenas apresentação; os valores vêm de r.totais, sem recálculo)
  const grupoKpis = (titulo, classe, kpis) =>
    el('section', { class: 'cmd-grupo ' + classe }, el('h3', { class: 'cmd-grupo-t' }, titulo), el('div', { class: 'cmd-kpis' }, kpis));

  const mini = (rotulo, valor) => el('div', { class: 'cmd-mini' }, el('strong', {}, num(valor)), el('span', {}, rotulo));

  function barraLimite(l) {
    const cor = l.usado > l.maximo ? 'critico' : (l.maximo > 0 && l.uso >= 0.8 ? 'atencao' : '');
    const i = el('i', { class: cor });
    const barra = el('div', { class: 'cmd-barra', role: 'img', 'aria-label': 'Uso do limite de dispensas' }, i);
    i.style.width = Math.min(100, Math.round(l.uso * 100)) + '%';        // via CSSOM (a CSP não aceita style="")
    return [
      el('p', { class: 'cmd-limite-txt' }, el('span', {}, 'Limite de dispensas (' + l.percentual + '% do efetivo)'),
        el('strong', {}, l.usado + ' de ' + l.maximo)),
      barra];
  }

  function cartaoMissao(m) {
    const sem = m.semaforo.toLowerCase();
    // A) Identificação
    const cab = el('div', { class: 'cmd-missao-cab' },
      el('div', {}, el('h3', {}, m.nome),
        el('p', { class: 'cmd-meta' }, [m.localidade, m.estado].filter(Boolean).join(' · ') || ' ')),
      el('span', { class: 'cmd-sem ' + sem }, ROTULO[m.semaforo]));
    if (m.erro) {
      return el('article', { class: 'cmd-missao sem-' + sem }, cab, el('p', { class: 'cmd-aviso' }, m.mensagem || 'Dados indisponíveis no momento.'));
    }
    const a = m.apresentacoes, o = m.os;
    const linhas = [
      ['Apresentações atrasadas', a.atrasadas, a.atrasadas ? 'ruim' : ''],
      ['Apresentações aguardando confirmação', a.pendentes, a.pendentes ? 'medio' : ''],
      ['Apresentações previstas', a.previstas, '']];
    if (o && o.disponivel) {
      const k = o.indicadores;
      linhas.push(['Ordens de serviço em andamento / futuras', k.emAndamento + ' / ' + k.futuras, ''],
        ['Ordens de serviço realizadas / canceladas', k.realizadas + ' / ' + k.canceladas, ''],
        ['Ordens de serviço com pendência', k.osComPendencia, k.osComPendencia ? 'medio' : ''],
        ['Pendências de OS abertas / perto do prazo', k.pendenciasAbertas + ' / ' + k.pendenciasProximas, k.pendenciasProximas ? 'medio' : ''],
        ['Pendências de OS atrasadas', k.pendenciasAtrasadas, k.pendenciasAtrasadas ? 'ruim' : ''],
        ['Relatórios de embarque pendentes', k.relatoriosPendentes, k.relatoriosPendentes ? 'medio' : '']);
    }
    // D) Acesso
    const abrir = el('button', { class: 'secundario', type: 'button' }, 'Abrir esta missão');
    abrir.addEventListener('click', () => { API.sessao.missao = m.idMissao; location.href = 'painel.html'; });
    return el('article', { class: 'cmd-missao sem-' + sem }, cab,
      // B) Indicadores
      el('div', { class: 'cmd-bloco' },
        el('h4', { class: 'cmd-bloco-t' }, 'Indicadores'),
        el('div', { class: 'cmd-minis' }, mini('Efetivo', m.efetivo.total), mini('Em dispensa', m.efetivo.emDispensa), mini('Disponíveis', m.efetivo.disponivel)),
        el('div', { class: 'cmd-limite' }, barraLimite(m.limite))),
      // C) Situação administrativa
      el('div', { class: 'cmd-bloco' },
        el('h4', { class: 'cmd-bloco-t' }, 'Situação administrativa'),
        m.motivos.length
          ? el('ul', { class: 'cmd-motivos' }, m.motivos.map(x => el('li', { class: x.nivel === 'CRITICO' ? 'critico' : '' }, x.texto)))
          : el('p', { class: 'cmd-tudo-ok' }, 'Sem alertas nesta missão.'),
        el('dl', { class: 'cmd-linhas' }, linhas.flatMap(([t, v, c]) => [el('dt', {}, t), el('dd', { class: c }, String(v))])),
        o && !o.disponivel ? el('p', { class: 'cmd-aviso' }, o.mensagem) : ''),
      el('div', { class: 'cmd-acesso' }, abrir));
  }

  // Botão de acesso ao registro do alerta: seleciona a missão e abre a página do módulo (mesmo mecanismo de "Abrir esta missão")
  function acessoAlerta(i) {
    const d = DESTINO_ALERTA[i.origem];
    if (!d || !i.idMissao || !pode(d[1])) return '';
    const b = el('button', { type: 'button', class: 'secundario cmd-abrir', title: 'Abrir na missão ' + i.missao }, 'Abrir');
    b.addEventListener('click', () => { API.sessao.missao = i.idMissao; location.href = d[0]; });
    return b;
  }

  function listaProximos(itens, vazio, montar) {
    if (!itens.length) return el('p', { class: 'cmd-lista-vazia' }, vazio);
    return el('ul', { class: 'cmd-lista' }, itens.map(i => { const [titulo, apoio, data] = montar(i);
      return el('li', {}, el('div', {}, el('b', {}, titulo), el('span', {}, apoio)), el('time', {}, dataBR(data))); }));
  }

  function pilula(titulo, valor, apoio, cor) {
    return el('div', { class: 'cmd-pilula ' + (cor || '') }, el('span', {}, titulo), el('strong', {}, valor), apoio ? el('span', {}, apoio) : '');
  }

  // Central de alertas com filtros na tela (sobre os itens já carregados; não faz chamada ao servidor)
  function montarAlertas(a) {
    const itens = a.itens;
    const missoes = [...new Set(itens.map(i => i.missao))];
    const tipos = [...new Set(itens.map(i => i.origem))].filter(o => TIPO_ALERTA[o]);
    if (falerta.missao && !missoes.includes(falerta.missao)) falerta.missao = '';
    if (falerta.tipo && !tipos.includes(falerta.tipo)) falerta.tipo = '';
    const corpo = el('div'), contagem = el('span', { class: 'cmd-contagem' });
    const selects = [];
    const seletor = (rotulo, chave, opcoes) => {
      const s = el('select', { 'aria-label': rotulo }, el('option', { value: '' }, 'Todos'), opcoes.map(([v, t]) => el('option', { value: v }, t)));
      s.value = falerta[chave];
      s.addEventListener('change', () => { falerta[chave] = s.value; pintar(); });
      selects.push([chave, s]);
      return el('label', {}, rotulo, s);
    };
    const limpar = el('button', { type: 'button', class: 'secundario' }, 'Limpar filtros');
    limpar.addEventListener('click', () => { selects.forEach(([k, s]) => { falerta[k] = ''; s.value = ''; }); pintar(); });
    function pintar() {
      const vis = itens.filter(i => (!falerta.grav || i.gravidade === falerta.grav) &&
        (!falerta.missao || i.missao === falerta.missao) && (!falerta.tipo || i.origem === falerta.tipo));
      contagem.textContent = vis.length === itens.length ? '' : 'Exibindo ' + vis.length + ' de ' + itens.length + ' itens listados.';
      limpar.hidden = vis.length === itens.length && !falerta.grav && !falerta.missao && !falerta.tipo;
      corpo.replaceChildren(vis.length
        ? tabela(['Gravidade', 'Tipo', 'Missão', 'Assunto', 'Detalhe', 'Data / prazo', 'Atraso', 'Registro'],
            vis.map(i => [el('span', { class: 'cmd-sev ' + i.gravidade.toLowerCase() }, i.gravidade === 'CRITICO' ? 'Crítico' : (i.gravidade === 'ALTO' ? 'Alto' : 'Médio')),
              TIPO_ALERTA[i.origem] || '', i.missao, i.titulo, i.detalhe, dataBR(i.data), i.atraso ? i.atraso + ' dia(s)' : '', acessoAlerta(i)]), 'Nada exige atenção.')
        : el('p', { class: 'cmd-vazio-filtro' }, 'Nenhum alerta com os filtros escolhidos.'));
    }
    const barra = el('div', { class: 'cmd-filtros' },
      seletor('Gravidade', 'grav', [['CRITICO', 'Crítico'], ['ALTO', 'Alto'], ['MEDIO', 'Médio']]),
      seletor('Missão', 'missao', missoes.map(m => [m, m])),
      seletor('Tipo', 'tipo', tipos.map(o => [o, TIPO_ALERTA[o]])),
      limpar, contagem);
    pintar();
    return el('div', {}, barra, corpo,
      a.total > a.itens.length ? el('p', { class: 'cmd-nota' }, 'Mostrando os ' + a.itens.length + ' mais graves de ' + a.total + '. Abra a missão para ver o restante.') : '');
  }

  // ---------- Tela ----------
  function desenhar(r) {
    const t = r.totais;
    $('#cmd-sub').textContent = 'Hoje, ' + dataBR(r.hoje) + ' · ' + t.missoes + (t.missoes === 1 ? ' missão ativa' : ' missões ativas') +
      (t.semaforo.CRITICO ? ' · ' + t.semaforo.CRITICO + ' em situação crítica' : '');
    $('#cmd-atualizado').textContent = 'Dados de ' + dataHora(r.geradoEm);

    const sel = $('#cmd-missao');
    sel.replaceChildren(el('option', { value: '' }, 'Todas as missões ativas'),
      ...r.missoesAtivas.map(m => el('option', { value: m.idMissao }, m.nome)));
    sel.value = filtro;

    const a = r.atencao, sis = r.sistema, b = sis.backup;
    const bInd = b.status === 'INDISPONIVEL';
    const backupTxt = bInd ? 'Não foi possível verificar' : (b.status === 'NENHUM' ? 'Nenhum backup válido' : dataHora(b.ultimo));
    const backupApoio = bInd ? 'Falha ao consultar a lista de backups.'
      : (b.horas == null ? 'Crie um backup em Sistema.' : 'há ' + b.horas + (b.horas === 1 ? ' hora' : ' horas') + ' · ' + b.tipo.toLowerCase());
    const backupCor = b.status === 'OK' ? '' : ((b.status === 'ANTIGO' || bInd) ? 'atencao' : 'critico');
    const indisp = t.semaforo.INDISPONIVEL;

    $('#cmd-corpo').replaceChildren(...[
      el('h2', { class: 'cmd-secao' }, 'Situação geral'),
      el('div', { class: 'cmd-grupos' },
        grupoKpis('Indicadores operacionais', 'operacional', [
          kpi('Efetivo ativo', t.efetivo, t.missoes + (t.missoes === 1 ? ' missão' : ' missões'), 'azul'),
          kpi('Em dispensa hoje', t.emDispensa, num(t.disponivel) + ' disponíveis', t.limiteUsado > t.limiteMaximo ? 'critico' : 'ok'),
          kpi('Missões em situação crítica', t.semaforo.CRITICO, num(t.semaforo.ATENCAO) + ' em atenção', t.semaforo.CRITICO ? 'critico' : (t.semaforo.ATENCAO ? 'atencao' : 'ok'))]),
        grupoKpis('Indicadores administrativos', 'administrativo', [
          kpi('Apresentações previstas', t.apresPrevistas, 'nos próximos ' + r.janelaDias + ' dias', 'azul'),
          kpi('Ordens de serviço em andamento', t.osEmAndamento, num(t.osFuturas) + ' futuras nos próximos ' + r.janelaDias + ' dias', 'azul')]),
        grupoKpis('Indicadores de atenção', 'atencao', [
          kpi('Apresentações atrasadas', t.apresAtrasadas, num(t.apresPendentes) + ' aguardando confirmação', t.apresAtrasadas ? 'critico' : 'ok'),
          kpi('Pendências de OS atrasadas', t.osPendAtrasadas, num(t.osPendAbertas) + ' abertas', t.osPendAtrasadas ? 'critico' : 'ok'),
          kpi('Relatórios de embarque pendentes', t.osRelatoriosPendentes, t.osIndisponiveis ? 'OS indisponível em ' + t.osIndisponiveis + ' missão(ões)' : '', t.osRelatoriosPendentes ? 'atencao' : 'ok')])),

      el('h2', { class: 'cmd-secao' }, 'Missões'),
      el('div', { class: 'cmd-missoes' }, r.missoes.map(cartaoMissao)),

      el('h2', { class: 'cmd-secao' }, 'Central de alertas · exige atenção agora', el('small', {}, a.total + (a.total === 1 ? ' item' : ' itens'))),
      a.itens.length ? montarAlertas(a) : el('p', { class: 'cmd-vazio' }, 'Nada exige atenção agora.'),

      el('h2', { class: 'cmd-secao' }, 'Próximos ' + r.janelaDias + ' dias'),
      el('div', { class: 'cmd-duas' },
        el('div', { class: 'cmd-caixa' }, el('h3', {}, 'Apresentações previstas'),
          listaProximos(r.proximos.apresentacoes, 'Nenhuma apresentação prevista.', i => [i.nome, i.missao + ' · CIM ' + i.cim + (i.tipo ? ' · ' + i.tipo : ''), i.dataPrevista])),
        el('div', { class: 'cmd-caixa' }, el('h3', {}, 'Movimentações (ordens de serviço)'),
          listaProximos(r.proximos.os, 'Nenhuma movimentação prevista.', i => ['OS ' + i.numeroOs + ' · ' + i.operacao,
            i.missao + ' · ' + i.origem + ' → ' + i.destino, i.data]))),

      el('h2', { class: 'cmd-secao' }, 'Situação do sistema'),
      el('div', { class: 'cmd-sistema' },
        pilula('Último backup válido', backupTxt, backupApoio, backupCor),
        pilula('Leitura das missões', t.missoesLidas + ' de ' + t.missoes + ' lidas',
          indisp ? indisp + ' indisponível(is). Use "Atualizar agora".' : 'Todas as missões responderam.', indisp ? 'atencao' : ''),
        pilula('Usuários ativos', num(sis.usuarios.ativos), num(sis.usuarios.trocaPendente) + ' com senha temporária'),
        pilula('Contas bloqueadas', num(sis.usuarios.bloqueados), sis.usuarios.bloqueados ? 'Desbloqueie em Usuários.' : 'Nenhuma.', sis.usuarios.bloqueados ? 'atencao' : ''))].flat());
  }

  // silencioso = atualização automática: só redesenha se os dados mudaram (e se a missão filtrada não mudou no meio do caminho)
  async function carregar(fresco, silencioso) {
    const alvo = filtro;
    const r = await API.chamar('comando.resumo', { idMissao: alvo, atualizar: !!fresco });
    const ass = JSON.stringify(r);
    if (silencioso && (alvo !== filtro || (ultimo && ass === assinatura))) return;
    assinatura = ass; ultimo = r;
    desenhar(r);
  }

  iniciarPagina('comando.html', async c => {
    const raiz = $('#pagina');
    if (!c.pode('comando.ver')) {
      raiz.replaceChildren(el('h1', {}, 'Painel do Comando'), el('p', { class: 'alerta' }, 'Acesso restrito. Peça ao administrador a permissão de comando.'));
      return;
    }
    pode = c.pode;
    const sel = el('select', { id: 'cmd-missao', 'aria-label': 'Missão' });
    sel.addEventListener('change', () => { filtro = sel.value; executar(() => carregar(false)); });
    const atualizar = el('button', { type: 'button', class: 'secundario' }, 'Atualizar agora');
    atualizar.addEventListener('click', () => executar(async () => { await carregar(true); avisar('Painel atualizado.'); }, atualizar));
    raiz.replaceChildren(
      el('div', { class: 'cmd-topo' },
        el('div', {}, el('h1', {}, 'Painel do Comando'), el('p', { class: 'cmd-sub', id: 'cmd-sub' }, 'Carregando…')),
        el('div', { class: 'cmd-controles' }, el('label', {}, 'Missão', sel), atualizar, el('span', { class: 'cmd-atualizado', id: 'cmd-atualizado' }))),
      el('div', { id: 'cmd-corpo' }));
    await carregar(false);
    // Atualização automática silenciosa enquanto a aba estiver visível.
    setInterval(() => { if (!document.hidden) carregar(false, true).catch(() => {}); }, AUTO_ATUALIZAR_MS);
  }, { semMissao: true });
})();
