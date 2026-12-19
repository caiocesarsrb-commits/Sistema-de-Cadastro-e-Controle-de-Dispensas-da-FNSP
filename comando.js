// Painel do Comando: situação consolidada de todas as missões ativas. v2
// Dados vêm das rotas de COMANDO.gs. Dados do servidor sempre entram via textContent (el() com texto), nunca innerHTML.
//
// v2 (velocidade):
//   • cada missão é pedida em uma chamada própria, todas ao mesmo tempo ('comando.missao'),
//     junto com 'comando.lista' e 'comando.sistema';
//   • os totais, "exige atenção" e "próximos dias" são somados aqui (totaisDe/atencaoDe/proximosDe
//     espelham cmdTotais_/cmdAtencao_/cmdProximos_ de COMANDO.gs: se mudar lá, mude aqui);
//   • o último resultado fica em sessionStorage e é mostrado na hora ao abrir; depois atualiza por trás;
//   • se as rotas novas não existirem no servidor (ainda não publicado), cai em 'comando.resumo'.
(function () {
  'use strict';
  const { $, el, tabela, dataBR, hojeISO, avisar, executar, iniciarPagina } = APP;
  const AUTO_ATUALIZAR_MS = 300000;      // 5 min
  const CONCORRENCIA = 6;                // chamadas de missão simultâneas (o Apps Script aceita ~30 por script)
  const CACHE_LOCAL = true;              // false = não guarda o último resultado no navegador
  const CACHE_CHAVE = 'fnsp_c_comando_ultimo';   // prefixo fnsp_c_: o api.js apaga no login e no logout
  const CACHE_VALIDADE_MS = 30 * 60000;  // snapshot mais velho que isto não é mostrado
  const LIMITES_PADRAO = { maxMissoes: 12, maxAtencao: 40, maxProximos: 30 };   // o servidor manda os reais em comando.lista

  let filtro = '', ultimo = null, usuarioId = '', ultimaCarga = 0;
  let conhecidas = [];                   // missões ativas já conhecidas (começam em c.missoes)
  let limites = LIMITES_PADRAO;
  let emCurso = null;                    // {p, filtro}

  const num = v => Number(v || 0).toLocaleString('pt-BR');
  const dataHora = s => {
    const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(s || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] + ' ' + m[4] + ':' + m[5] : '';
  };
  const ROTULO = { NORMAL: 'Normal', ATENCAO: 'Atenção', CRITICO: 'Crítico', INDISPONIVEL: 'Indisponível' };

  // ---------- Busca em paralelo ----------
  let ativos = 0; const fila = [];
  function comLimite(fn) {
    return new Promise((ok, erro) => {
      const rodar = () => { ativos++; fn().then(ok, erro).finally(() => { ativos--; if (fila.length) fila.shift()(); }); };
      ativos < CONCORRENCIA ? rodar() : fila.push(rodar);
    });
  }

  const indisponivel = (m, msg) => ({ idMissao: m.idMissao, nome: m.nome, localidade: m.localidade || '', estado: m.estado || '',
    erro: true, semaforo: 'INDISPONIVEL', mensagem: msg || 'Dados indisponíveis no momento.' });

  /** Nunca rejeita: devolve {r, hoje, janelaDias} ou {r: indisponível, falha: erro}. Tenta de novo uma vez. */
  async function buscarMissao(m, fresco) {
    let ultimoErro;
    for (let i = 0; i < 2; i++) {
      try {
        const d = await API.chamar('comando.missao', { idMissao: m.idMissao, atualizar: !!fresco });
        return { r: d.missao, hoje: d.hoje, janelaDias: d.janelaDias };
      } catch (e) {
        ultimoErro = e;
        // Só repete falha de rede/transitória; erro de permissão, sessão ou rota não melhora com nova tentativa.
        if (['SEM_PERMISSAO', 'SESSAO_INVALIDA', 'ROTA_INVALIDA', 'NAO_ENCONTRADO', 'LIMITE', 'TROCAR_SENHA'].includes(e && e.codigo)) break;
      }
    }
    return { r: indisponivel(m), falha: ultimoErro };
  }

  const sistemaIndisponivel = () => ({ backup: { status: 'INDISPONIVEL', ultimo: '', tipo: '', horas: null },
    usuarios: { ativos: 0, bloqueados: 0, trocaPendente: 0 } });

  // ---------- Consolidação (espelha COMANDO.gs) ----------
  function totaisDe(res) {
    const t = { missoes: res.length, missoesLidas: 0, efetivo: 0, emDispensa: 0, disponivel: 0, limiteUsado: 0, limiteMaximo: 0,
      apresAtrasadas: 0, apresPendentes: 0, apresPrevistas: 0,
      osTotal: 0, osEmAndamento: 0, osFuturas: 0, osPendAbertas: 0, osPendAtrasadas: 0, osRelatoriosPendentes: 0, osIndisponiveis: 0,
      semaforo: { NORMAL: 0, ATENCAO: 0, CRITICO: 0, INDISPONIVEL: 0 } };
    res.forEach(r => {
      if (r.erro) { t.semaforo.INDISPONIVEL++; return; }
      t.missoesLidas++;
      t.semaforo[r.semaforo]++;
      t.efetivo += r.efetivo.total; t.emDispensa += r.efetivo.emDispensa; t.disponivel += r.efetivo.disponivel;
      t.limiteUsado += r.limite.usado; t.limiteMaximo += r.limite.maximo;
      t.apresAtrasadas += r.apresentacoes.atrasadas; t.apresPendentes += r.apresentacoes.pendentes; t.apresPrevistas += r.apresentacoes.previstas;
      if (r.os && r.os.disponivel) {
        const k = r.os.indicadores;
        t.osTotal += k.total; t.osEmAndamento += k.emAndamento; t.osFuturas += k.futuras;
        t.osPendAbertas += k.pendenciasAbertas; t.osPendAtrasadas += k.pendenciasAtrasadas; t.osRelatoriosPendentes += k.relatoriosPendentes;
      } else t.osIndisponiveis++;
    });
    return t;
  }

  function atencaoDe(res, max) {
    const itens = [];
    let total = 0;
    const base = r => ({ idMissao: r.idMissao, missao: r.nome });
    res.forEach(r => {
      if (r.erro) return;
      if (r.limite.usado > r.limite.maximo) {
        total++;
        itens.push(Object.assign(base(r), { origem: 'LIMITE', gravidade: 'CRITICO', ordem: 0, titulo: 'Limite de dispensas excedido',
          detalhe: r.limite.usado + ' de ' + r.limite.maximo + ' permitidos (' + r.limite.percentual + '% do efetivo).', data: '', atraso: 0 }));
      }
      total += r.apresentacoes.atrasadas + r.apresentacoes.pendentes;
      r.apresentacoes.itensAtrasadas.forEach(a => {
        itens.push(Object.assign(base(r), { origem: 'APRESENTACAO', gravidade: 'CRITICO', ordem: 1, titulo: a.nome,
          detalhe: 'Apresentação atrasada · CIM ' + a.cim + (a.tipo ? ' · ' + a.tipo : ''), data: a.dataPrevista, atraso: a.diasAtraso }));
      });
      r.apresentacoes.itensPendentes.forEach(a => {
        itens.push(Object.assign(base(r), { origem: 'APRESENTACAO', gravidade: 'ALTO', ordem: 3, titulo: a.nome,
          detalhe: 'Apresentação aguardando confirmação · CIM ' + a.cim + (a.tipo ? ' · ' + a.tipo : ''), data: a.dataPrevista, atraso: a.diasAtraso }));
      });
      if (r.os && r.os.disponivel) {
        total += r.os.totalItens;
        r.os.itens.forEach(i => {
          const p = i.prioridade;
          itens.push(Object.assign(base(r), { origem: 'OS', gravidade: p === 1 ? 'CRITICO' : (p === 2 ? 'ALTO' : 'MEDIO'),
            ordem: p === 1 ? 2 : (p === 2 ? 4 : (p <= 4 ? 5 : 6)), titulo: 'OS ' + i.numeroOs + ' · ' + i.operacao,
            detalhe: i.situacao + ' · ' + i.tipo + (i.descricao ? ': ' + i.descricao : '') + (i.responsavel ? ' (' + i.responsavel + ')' : ''),
            data: i.prazo || i.data, atraso: 0 }));
        });
      }
    });
    itens.sort((a, b) => (a.ordem - b.ordem) || String(a.data || '9999').localeCompare(String(b.data || '9999')));
    return { total: total, itens: itens.slice(0, max) };
  }

  function proximosDe(res, max) {
    const ap = [], os = [];
    res.forEach(r => {
      if (r.erro) return;
      r.apresentacoes.itensPrevistas.forEach(a => ap.push(Object.assign({ idMissao: r.idMissao, missao: r.nome }, a)));
      if (r.os && r.os.disponivel) r.os.futurasProximas.forEach(o => os.push(Object.assign({ idMissao: r.idMissao, missao: r.nome }, o)));
    });
    const porData = campo => (a, b) => String(a[campo]).localeCompare(String(b[campo]));
    return { apresentacoes: ap.sort(porData('dataPrevista')).slice(0, max), os: os.sort(porData('data')).slice(0, max) };
  }

  /** Monta o mesmo objeto que 'comando.resumo' devolve, chamando tudo em paralelo. */
  async function montarEmParalelo(fresco) {
    const busca = new Map();
    const buscar = m => {
      if (!busca.has(m.idMissao)) busca.set(m.idMissao, comLimite(() => buscarMissao(m, fresco)));
      return busca.get(m.idMissao);
    };
    // Começa já pelas missões conhecidas, sem esperar a lista; a lista chega em paralelo e corrige o conjunto.
    (filtro ? conhecidas.filter(m => m.idMissao === filtro) : conhecidas).slice(0, limites.maxMissoes).forEach(buscar);
    const pSistema = API.chamar('comando.sistema', { atualizar: !!fresco }).catch(() => null);

    let lista = null;
    try { lista = await API.chamar('comando.lista', {}); }
    catch (e) { if (!conhecidas.length) throw e; }        // sem lista e sem missões conhecidas: nada a fazer
    const ativas = lista ? lista.missoes : conhecidas;
    if (lista) { conhecidas = ativas; if (lista.limites) limites = Object.assign({}, LIMITES_PADRAO, lista.limites); }

    let alvo = filtro ? ativas.filter(m => m.idMissao === filtro) : ativas;
    if (filtro && !alvo.length) { filtro = ''; alvo = ativas; }          // a missão filtrada foi encerrada
    alvo = alvo.slice(0, limites.maxMissoes);

    const parciais = await Promise.all(alvo.map(buscar));
    const falhas = parciais.filter(p => p.falha);
    if (alvo.length && falhas.length === alvo.length) throw falhas[0].falha;   // tudo falhou: provavelmente rota/sessão
    const res = parciais.map(p => p.r);
    const ok = parciais.find(p => !p.falha);
    const sistema = (await pSistema) || sistemaIndisponivel();

    const geradas = res.filter(r => !r.erro && r.geradoEm).map(r => r.geradoEm).sort();
    return {
      hoje: (lista && lista.hoje) || (ok && ok.hoje) || hojeISO(),
      geradoEm: geradas[0] || (lista && lista.geradoEm) || '',
      janelaDias: (lista && lista.janelaDias) || (ok && ok.janelaDias) || 7,
      missoesAtivas: ativas.map(m => ({ idMissao: m.idMissao, nome: m.nome })),
      filtro: filtro, totais: totaisDe(res), missoes: res,
      atencao: atencaoDe(res, limites.maxAtencao), proximos: proximosDe(res, limites.maxProximos), sistema: sistema
    };
  }

  // ---------- Último resultado (sessionStorage) ----------
  function salvarSnapshot(r) {
    if (!CACHE_LOCAL || !usuarioId || filtro) return;
    try { sessionStorage.setItem(CACHE_CHAVE, JSON.stringify({ u: usuarioId, t: Date.now(), r: r })); } catch (e) {}
  }
  function lerSnapshot() {
    if (!CACHE_LOCAL || !usuarioId) return null;
    try {
      const s = JSON.parse(sessionStorage.getItem(CACHE_CHAVE) || 'null');
      if (!s || s.u !== usuarioId || !s.r || s.r.filtro || Date.now() - s.t > CACHE_VALIDADE_MS || s.r.hoje !== hojeISO()) return null;
      return s.r;
    } catch (e) { return null; }
  }

  // ---------- Peças ----------
  const kpi = (rotulo, valor, apoio, cor) =>
    el('div', { class: 'cmd-kpi ' + (cor || '') }, el('span', {}, rotulo), el('strong', {}, num(valor)), apoio ? el('small', {}, apoio) : '');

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
      ['Apresentações aguardando confirmação', a.pendentes, a.pendentes ? 'medio' : '']];
    if (o && o.disponivel) {
      const k = o.indicadores;
      linhas.push(['Ordens de serviço em andamento / futuras', k.emAndamento + ' / ' + k.futuras, ''],
        ['Pendências de OS atrasadas', k.pendenciasAtrasadas, k.pendenciasAtrasadas ? 'ruim' : ''],
        ['Relatórios de embarque pendentes', k.relatoriosPendentes, k.relatoriosPendentes ? 'medio' : '']);
    }
    const abrir = el('button', { class: 'secundario', type: 'button' }, 'Abrir esta missão');
    abrir.addEventListener('click', () => { API.sessao.missao = m.idMissao; location.href = 'painel.html'; });
    return el('article', { class: 'cmd-missao sem-' + sem }, cab,
      el('div', { class: 'cmd-minis' }, mini('Efetivo', m.efetivo.total), mini('Em dispensa', m.efetivo.emDispensa), mini('Disponíveis', m.efetivo.disponivel)),
      el('div', {}, barraLimite(m.limite)),
      m.motivos.length
        ? el('ul', { class: 'cmd-motivos' }, m.motivos.map(x => el('li', { class: x.nivel === 'CRITICO' ? 'critico' : '' }, x.texto)))
        : el('p', { class: 'cmd-tudo-ok' }, 'Sem alertas nesta missão.'),
      el('dl', { class: 'cmd-linhas' }, linhas.flatMap(([t, v, c]) => [el('dt', {}, t), el('dd', { class: c }, String(v))])),
      o && !o.disponivel ? el('p', { class: 'cmd-aviso' }, o.mensagem) : '',
      abrir);
  }

  function listaProximos(itens, vazio, montar) {
    if (!itens.length) return el('p', { class: 'cmd-lista-vazia' }, vazio);
    return el('ul', { class: 'cmd-lista' }, itens.map(i => { const [titulo, apoio, data] = montar(i);
      return el('li', {}, el('div', {}, el('b', {}, titulo), el('span', {}, apoio)), el('time', {}, dataBR(data))); }));
  }

  function pilula(titulo, valor, apoio, cor) {
    return el('div', { class: 'cmd-pilula ' + (cor || '') }, el('span', {}, titulo), el('strong', {}, valor), apoio ? el('span', {}, apoio) : '');
  }

  // ---------- Tela ----------
  /** obsoleto: o resultado veio do navegador e a atualização ainda está a caminho. */
  function desenhar(r, obsoleto) {
    const t = r.totais;
    $('#cmd-sub').textContent = 'Hoje, ' + dataBR(r.hoje) + ' · ' + t.missoes + (t.missoes === 1 ? ' missão ativa' : ' missões ativas') +
      (t.semaforo.CRITICO ? ' · ' + t.semaforo.CRITICO + ' em situação crítica' : '');
    $('#cmd-atualizado').textContent = 'Dados de ' + dataHora(r.geradoEm) + (obsoleto ? ' · atualizando…' : '');

    const sel = $('#cmd-missao');
    sel.replaceChildren(el('option', { value: '' }, 'Todas as missões ativas'),
      ...r.missoesAtivas.map(m => el('option', { value: m.idMissao }, m.nome)));
    sel.value = filtro;

    const a = r.atencao, sis = r.sistema, b = sis.backup;
    const backupTxt = b.status === 'NENHUM' ? 'Nenhum backup válido' : (b.status === 'INDISPONIVEL' ? 'Indisponível' : dataHora(b.ultimo));
    const backupApoio = b.status === 'INDISPONIVEL' ? 'Não foi possível ler os backups agora.'
      : (b.horas == null ? 'Crie um backup em Sistema.' : 'há ' + b.horas + (b.horas === 1 ? ' hora' : ' horas') + ' · ' + b.tipo.toLowerCase());

    $('#cmd-corpo').replaceChildren(...[
      el('h2', { class: 'cmd-secao' }, 'Situação geral'),
      el('div', { class: 'cmd-kpis' },
        kpi('Efetivo ativo', t.efetivo, t.missoes + (t.missoes === 1 ? ' missão' : ' missões'), 'azul'),
        kpi('Em dispensa hoje', t.emDispensa, num(t.disponivel) + ' disponíveis', t.limiteUsado > t.limiteMaximo ? 'critico' : 'ok'),
        kpi('Apresentações atrasadas', t.apresAtrasadas, num(t.apresPendentes) + ' aguardando confirmação', t.apresAtrasadas ? 'critico' : 'ok'),
        kpi('Missões em situação crítica', t.semaforo.CRITICO, num(t.semaforo.ATENCAO) + ' em atenção', t.semaforo.CRITICO ? 'critico' : (t.semaforo.ATENCAO ? 'atencao' : 'ok')),
        kpi('Ordens de serviço em andamento', t.osEmAndamento, num(t.osFuturas) + ' futuras nos próximos ' + r.janelaDias + ' dias', 'azul'),
        kpi('Pendências de OS atrasadas', t.osPendAtrasadas, num(t.osPendAbertas) + ' abertas', t.osPendAtrasadas ? 'critico' : 'ok'),
        kpi('Relatórios de embarque pendentes', t.osRelatoriosPendentes, t.osIndisponiveis ? 'OS indisponível em ' + t.osIndisponiveis + ' missão(ões)' : '', t.osRelatoriosPendentes ? 'atencao' : 'ok'),
        kpi('Apresentações previstas', t.apresPrevistas, 'nos próximos ' + r.janelaDias + ' dias', 'azul')),

      el('h2', { class: 'cmd-secao' }, 'Missões'),
      el('div', { class: 'cmd-missoes' }, r.missoes.map(cartaoMissao)),

      el('h2', { class: 'cmd-secao' }, 'Exige atenção agora', el('small', {}, a.total + (a.total === 1 ? ' item' : ' itens'))),
      a.itens.length
        ? [tabela(['Gravidade', 'Missão', 'Assunto', 'Detalhe', 'Data / prazo', 'Atraso'],
            a.itens.map(i => [el('span', { class: 'cmd-sev ' + i.gravidade.toLowerCase() }, i.gravidade === 'CRITICO' ? 'Crítico' : (i.gravidade === 'ALTO' ? 'Alto' : 'Médio')),
              i.missao, i.titulo, i.detalhe, dataBR(i.data), i.atraso ? i.atraso + ' dia(s)' : '']), 'Nada exige atenção.'),
           a.total > a.itens.length ? el('p', { class: 'cmd-nota' }, 'Mostrando os ' + a.itens.length + ' mais graves de ' + a.total + '. Abra a missão para ver o restante.') : '']
        : el('p', { class: 'cmd-vazio' }, 'Nada exige atenção agora.'),

      el('h2', { class: 'cmd-secao' }, 'Próximos ' + r.janelaDias + ' dias'),
      el('div', { class: 'cmd-duas' },
        el('div', { class: 'cmd-caixa' }, el('h3', {}, 'Apresentações previstas'),
          listaProximos(r.proximos.apresentacoes, 'Nenhuma apresentação prevista.', i => [i.nome, i.missao + ' · CIM ' + i.cim + (i.tipo ? ' · ' + i.tipo : ''), i.dataPrevista])),
        el('div', { class: 'cmd-caixa' }, el('h3', {}, 'Movimentações (ordens de serviço)'),
          listaProximos(r.proximos.os, 'Nenhuma movimentação prevista.', i => ['OS ' + i.numeroOs + ' · ' + i.operacao,
            i.missao + ' · ' + i.origem + ' → ' + i.destino, i.data]))),

      el('h2', { class: 'cmd-secao' }, 'Situação do sistema'),
      el('div', { class: 'cmd-sistema' },
        pilula('Último backup válido', backupTxt, backupApoio, b.status === 'OK' ? '' : (b.status === 'ANTIGO' ? 'atencao' : 'critico')),
        pilula('Usuários ativos', num(sis.usuarios.ativos), num(sis.usuarios.trocaPendente) + ' com senha temporária'),
        pilula('Contas bloqueadas', num(sis.usuarios.bloqueados), sis.usuarios.bloqueados ? 'Desbloqueie em Usuários.' : 'Nenhuma.', sis.usuarios.bloqueados ? 'atencao' : ''))].flat());
  }

  async function carregarAgora(fresco) {
    let r;
    try { r = await montarEmParalelo(fresco); }
    catch (e) {
      // Reserva só quando o COMANDO.gs novo ainda não foi publicado; qualquer outro erro é mostrado como está.
      if (!e || e.codigo !== 'ROTA_INVALIDA') throw e;
      r = await API.chamar('comando.resumo', { idMissao: filtro, atualizar: !!fresco });
    }
    ultimo = r; ultimaCarga = Date.now();
    desenhar(r, false);
    salvarSnapshot(r);
  }

  /** Uma atualização por vez; pedir a mesma de novo (sem "fresco") aproveita a que já está em andamento. */
  function carregar(fresco) {
    if (emCurso && !fresco && emCurso.filtro === filtro) return emCurso.p;
    const anterior = emCurso ? emCurso.p.catch(() => {}) : Promise.resolve();
    const atual = { filtro: filtro };
    atual.p = anterior.then(() => carregarAgora(fresco));
    emCurso = atual;
    const limpar = () => { if (emCurso === atual) emCurso = null; };
    atual.p.then(limpar, limpar);
    return atual.p;
  }

  iniciarPagina('comando.html', async c => {
    const raiz = $('#pagina');
    if (!c.pode('comando.ver')) {
      raiz.replaceChildren(el('h1', {}, 'Painel do Comando'), el('p', { class: 'alerta' }, 'Acesso restrito. Peça ao administrador a permissão de comando.'));
      return;
    }
    usuarioId = String((c.usuario && (c.usuario.cim || c.usuario.nome)) || '');
    conhecidas = (c.missoes || []).filter(m => m.status === 'ATIVA')
      .map(m => ({ idMissao: m.idMissao, nome: m.nome, localidade: m.localidade || '', estado: m.estado || '' }));

    const sel = el('select', { id: 'cmd-missao', 'aria-label': 'Missão' });
    sel.addEventListener('change', () => { filtro = sel.value; executar(() => carregar(false)); });
    const atualizar = el('button', { type: 'button', class: 'secundario' }, 'Atualizar agora');
    atualizar.addEventListener('click', () => executar(async () => { await carregar(true); avisar('Painel atualizado.'); }, atualizar));
    raiz.replaceChildren(
      el('div', { class: 'cmd-topo' },
        el('div', {}, el('h1', {}, 'Painel do Comando'), el('p', { class: 'cmd-sub', id: 'cmd-sub' }, 'Carregando…')),
        el('div', { class: 'cmd-controles' }, el('label', {}, 'Missão', sel), atualizar, el('span', { class: 'cmd-atualizado', id: 'cmd-atualizado' }))),
      el('div', { id: 'cmd-corpo' }));

    const snap = lerSnapshot();
    if (snap) {
      // Mostra na hora o último resultado e atualiza por trás (sem segurar o indicador de carregamento da moldura).
      desenhar(snap, true);
      carregar(false).catch(e => {
        $('#cmd-atualizado').textContent = 'Dados de ' + dataHora(snap.geradoEm) + ' · desatualizados';
        avisar(e.message, 'erro');
      });
    } else {
      await carregar(false);
    }
    // Atualização automática silenciosa enquanto a aba estiver visível; ao voltar para a aba, se já passou do prazo.
    setInterval(() => { if (!document.hidden) carregar(false).catch(() => {}); }, AUTO_ATUALIZAR_MS);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && Date.now() - ultimaCarga > AUTO_ATUALIZAR_MS) carregar(false).catch(() => {});
    });
  }, { semMissao: true });
})();
