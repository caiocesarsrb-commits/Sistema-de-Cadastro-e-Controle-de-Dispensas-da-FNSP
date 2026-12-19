// ============================================================================
// COMANDO.gs — Painel do Comando: situação consolidada de todas as missões ativas. v1.0
//
// Uma única rota, 'comando.resumo', exige a permissão 'comando.ver'. O perfil
// ADMINISTRADOR a recebe automaticamente (calcularPermissoes_ devolve o catálogo
// inteiro); outros perfis só a recebem se o administrador conceder em
// Usuários > Permissões individuais.
//
// NÃO recalcula nada: reaproveita as funções dos módulos existentes, então os
// números batem com as outras telas:
//   • dispensas e apresentações → resumoDashboard_ (DASHBOARD.gs)
//   • ordens de serviço         → osCarregar_, osPub_, osIndicadores_, osItensAtencao_
//   • limite de dispensas       → calcularLimite_ via situacaoNaData_
// Não envia CPF, telefone, CNH nem dado médico: só nome, CIM, missão, datas e prazos.
//
// Desempenho: o resumo de cada missão fica 2 min no CacheService. O botão
// "Atualizar" da tela envia atualizar:true e ignora esse cache.
// Uma missão com erro não derruba o painel: aparece como "indisponível".
//
// Depende de: API (negocio_), PERMISSOES (temPermissao_), MISSOES (listarMissoes_),
// BANCO_DADOS (abrirMissao_, abrirMestre_, lerTabela_, obterPercentualLimite_),
// DASHBOARD (resumoDashboard_), ORDENS_SERVICO e ORDENS_PAINEL, USUARIOS (listarUsuarios_), UTILS.
// ============================================================================

const CMD_CFG = Object.freeze({
  PERM: 'comando.ver',
  CACHE_S: 120,            // validade do resumo de cada missão
  MAX_MISSOES: 12,         // teto de missões lidas por requisição
  JANELA_DIAS: 7,          // "próximos dias"
  MAX_LISTA: 15,           // itens por lista, por missão
  MAX_ATENCAO: 40,         // linhas de "exige atenção"
  MAX_PROXIMOS: 30,        // linhas de "próximos dias"
  ALERTA_LIMITE: 0.8,      // a partir de 80% do limite a missão entra em atenção
  BACKUP_ALERTA_H: 48,     // backup válido mais velho que isto vira alerta
  ORCAMENTO_MS: 240000     // para de ler missões se a execução passar disto
});

function cmdPlural_(n, singular, plural) { return n + ' ' + (n === 1 ? singular : plural); }

// ── Mapeamento de itens (somente o necessário, sem dados pessoais) ──────────

function cmdItemApres_(a) {
  return { cim: String(a.cim || ''), nome: String(a.nome || ''), tipo: String(a.tipo || ''),
    dataPrevista: String(a.dataPrevista || ''), status: String(a.status || ''), diasAtraso: Number(a.diasAtraso) || 0 };
}

function cmdItemOS_(i) {
  return { numeroOs: String(i.numeroOs || ''), operacao: String(i.operacao || ''), tipo: String(i.tipo || ''),
    descricao: String(i.descricao || '').substring(0, 140), responsavel: String(i.responsavel || ''),
    prazo: String(i.prazo || ''), data: String(i.data || ''), situacao: String(i.situacao || ''),
    prioridade: Number(i.prioridade) || 9 };
}

function cmdOSFutura_(p) {
  return { numeroOs: String(p.numeroOs || ''), operacao: String(p.operacao || ''), data: String(p.data || ''),
    origem: String(p.origem || ''), destino: String(p.destino || ''), modalidade: String(p.modalidade || '') };
}

// ── Resumo de UMA missão ────────────────────────────────────────────────────

/** Contexto de leitura da missão. Sem permissões: dados restritos continuam ocultos. */
function cmdSubContexto_(ctx, m) {
  const ab = abrirMissao_(m.idMissao);
  return { hashToken: ctx.hashToken, cim: ctx.cim, nome: ctx.nome, perfil: ctx.perfil, permissoes: [],
    trocarSenha: false, idMissao: m.idMissao, missao: ab.missao, ss: ab.ss };
}

function cmdBlocoOS_(sub, hoje) {
  try {
    const c = osCarregar_(sub.ss);
    const pubs = c.ordens.map(function (o) { return osPub_(c, o, false); });
    const k = osIndicadores_(c, pubs, hoje.substring(0, 7));
    const itens = osItensAtencao_(c, pubs);
    const limiteData = somarDias_(hoje, CMD_CFG.JANELA_DIAS);
    const futuras = osOrdenar_(pubs.filter(function (p) { return p.operacional === 'FUTURA' && p.data <= limiteData; }), 'data_asc');
    return {
      disponivel: true,
      indicadores: { total: k.total, futuras: k.futuras, emAndamento: k.emAndamento, realizadas: k.realizadas,
        canceladas: k.canceladas, relatoriosPendentes: k.relatoriosPendentes, osComPendencia: k.osComPendencia,
        pendenciasAbertas: k.pendenciasAbertas, pendenciasAtrasadas: k.pendenciasAtrasadas, pendenciasProximas: k.pendenciasProximas },
      totalItens: itens.length,
      itens: itens.slice(0, CMD_CFG.MAX_LISTA).map(cmdItemOS_),
      futurasProximas: futuras.slice(0, CMD_CFG.MAX_LISTA).map(cmdOSFutura_)
    };
  } catch (e) {
    Logger.log('⚠️ cmdBlocoOS_: ' + e.message);
    return { disponivel: false, mensagem: e.negocio ? e.message : 'Ordens de serviço indisponíveis nesta missão.' };
  }
}

/** Motivos que explicam a cor do semáforo. */
function cmdMotivos_(r) {
  const mot = [];
  const L = r.limite, A = r.apresentacoes, O = r.os;
  if (L.usado > L.maximo) mot.push({ nivel: 'CRITICO', texto: 'Limite de dispensas excedido: ' + L.usado + ' de ' + L.maximo + '.' });
  else if (L.maximo > 0 && L.uso >= CMD_CFG.ALERTA_LIMITE) mot.push({ nivel: 'ATENCAO', texto: 'Limite de dispensas em ' + Math.round(L.uso * 100) + '% do permitido.' });
  if (A.atrasadas > 0) mot.push({ nivel: 'CRITICO', texto: cmdPlural_(A.atrasadas, 'apresentação atrasada', 'apresentações atrasadas') + '.' });
  if (A.pendentes > 0) mot.push({ nivel: 'ATENCAO', texto: cmdPlural_(A.pendentes, 'apresentação aguardando confirmação', 'apresentações aguardando confirmação') + '.' });
  if (O && O.disponivel) {
    const k = O.indicadores;
    if (k.pendenciasAtrasadas > 0) mot.push({ nivel: 'CRITICO', texto: cmdPlural_(k.pendenciasAtrasadas, 'pendência de OS atrasada', 'pendências de OS atrasadas') + '.' });
    if (k.pendenciasProximas > 0) mot.push({ nivel: 'ATENCAO', texto: cmdPlural_(k.pendenciasProximas, 'pendência de OS perto do prazo', 'pendências de OS perto do prazo') + '.' });
    if (k.relatoriosPendentes > 0) mot.push({ nivel: 'ATENCAO', texto: cmdPlural_(k.relatoriosPendentes, 'relatório de embarque pendente', 'relatórios de embarque pendentes') + '.' });
  }
  return mot;
}

function cmdSemaforo_(motivos) {
  if (motivos.some(function (m) { return m.nivel === 'CRITICO'; })) return 'CRITICO';
  return motivos.length ? 'ATENCAO' : 'NORMAL';
}

function cmdResumoMissao_(ctx, m, hoje) {
  const sub = cmdSubContexto_(ctx, m);
  const dash = resumoDashboard_(sub, {});
  const s = dash.situacao, ap = dash.apresentacoes;
  const pct = obterPercentualLimite_(sub.ss);
  const maximo = s.limiteGeral, usado = s.contamNoLimite;
  const r = {
    idMissao: m.idMissao, nome: m.nome, localidade: m.localidade || '', estado: m.estado || '',
    efetivo: { total: s.totalCadastrado, emDispensa: s.emDispensa, disponivel: s.disponivel },
    limite: { percentual: pct, maximo: maximo, usado: usado, restante: s.restanteLimite,
      uso: maximo > 0 ? Math.round((usado / maximo) * 1000) / 1000 : (usado > 0 ? 2 : 0) },
    apresentacoes: {
      atrasadas: ap.quantidadeAtrasadas, pendentes: ap.quantidadePendentes, previstas: ap.quantidadePrevistas,
      itensAtrasadas: ap.atrasadas.slice(0, CMD_CFG.MAX_LISTA).map(cmdItemApres_),
      itensPendentes: ap.pendentes.slice(0, CMD_CFG.MAX_LISTA).map(cmdItemApres_),
      itensPrevistas: ap.previstas.slice(0, CMD_CFG.MAX_LISTA).map(cmdItemApres_)
    },
    os: cmdBlocoOS_(sub, hoje)
  };
  r.motivos = cmdMotivos_(r);
  r.semaforo = cmdSemaforo_(r.motivos);
  return r;
}

/** Resumo da missão com cache curto. fresco = ignora o cache. */
function cmdMissaoComCache_(ctx, m, hoje, fresco) {
  const cache = CacheService.getScriptCache();
  const chave = 'cmd_' + hoje + '_' + m.idMissao;
  if (!fresco) {
    try { const c = cache.get(chave); if (c) return JSON.parse(c); } catch (e) {}
  }
  const r = cmdResumoMissao_(ctx, m, hoje);
  r.geradoEm = dataHoraISO_();
  try { cache.put(chave, JSON.stringify(r), CMD_CFG.CACHE_S); } catch (e) { Logger.log('⚠️ cmdMissaoComCache_: ' + e.message); }
  return r;
}

// ── Consolidação ────────────────────────────────────────────────────────────

function cmdTotais_(res) {
  const t = { missoes: res.length, missoesLidas: 0, efetivo: 0, emDispensa: 0, disponivel: 0, limiteUsado: 0, limiteMaximo: 0,
    apresAtrasadas: 0, apresPendentes: 0, apresPrevistas: 0,
    osTotal: 0, osEmAndamento: 0, osFuturas: 0, osPendAbertas: 0, osPendAtrasadas: 0, osRelatoriosPendentes: 0, osIndisponiveis: 0,
    semaforo: { NORMAL: 0, ATENCAO: 0, CRITICO: 0, INDISPONIVEL: 0 } };
  res.forEach(function (r) {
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

/** Lista única "exige atenção agora", da mais grave para a menos grave. */
function cmdAtencao_(res) {
  const itens = [];
  let total = 0;
  const base = function (r) { return { idMissao: r.idMissao, missao: r.nome }; };
  res.forEach(function (r) {
    if (r.erro) return;
    if (r.limite.usado > r.limite.maximo) {
      total++;
      itens.push(Object.assign(base(r), { origem: 'LIMITE', gravidade: 'CRITICO', ordem: 0, titulo: 'Limite de dispensas excedido',
        detalhe: r.limite.usado + ' de ' + r.limite.maximo + ' permitidos (' + r.limite.percentual + '% do efetivo).', data: '', atraso: 0 }));
    }
    total += r.apresentacoes.atrasadas + r.apresentacoes.pendentes;
    r.apresentacoes.itensAtrasadas.forEach(function (a) {
      itens.push(Object.assign(base(r), { origem: 'APRESENTACAO', gravidade: 'CRITICO', ordem: 1, titulo: a.nome,
        detalhe: 'Apresentação atrasada · CIM ' + a.cim + (a.tipo ? ' · ' + a.tipo : ''), data: a.dataPrevista, atraso: a.diasAtraso }));
    });
    r.apresentacoes.itensPendentes.forEach(function (a) {
      itens.push(Object.assign(base(r), { origem: 'APRESENTACAO', gravidade: 'ALTO', ordem: 3, titulo: a.nome,
        detalhe: 'Apresentação aguardando confirmação · CIM ' + a.cim + (a.tipo ? ' · ' + a.tipo : ''), data: a.dataPrevista, atraso: a.diasAtraso }));
    });
    if (r.os && r.os.disponivel) {
      total += r.os.totalItens;
      r.os.itens.forEach(function (i) {
        const p = i.prioridade;
        itens.push(Object.assign(base(r), { origem: 'OS', gravidade: p === 1 ? 'CRITICO' : (p === 2 ? 'ALTO' : 'MEDIO'),
          ordem: p === 1 ? 2 : (p === 2 ? 4 : (p <= 4 ? 5 : 6)), titulo: 'OS ' + i.numeroOs + ' · ' + i.operacao,
          detalhe: i.situacao + ' · ' + i.tipo + (i.descricao ? ': ' + i.descricao : '') + (i.responsavel ? ' (' + i.responsavel + ')' : ''),
          data: i.prazo || i.data, atraso: 0 }));
      });
    }
  });
  itens.sort(function (a, b) { return (a.ordem - b.ordem) || String(a.data || '9999').localeCompare(String(b.data || '9999')); });
  return { total: total, itens: itens.slice(0, CMD_CFG.MAX_ATENCAO) };
}

function cmdProximos_(res) {
  const ap = [], os = [];
  res.forEach(function (r) {
    if (r.erro) return;
    r.apresentacoes.itensPrevistas.forEach(function (a) { ap.push(Object.assign({ idMissao: r.idMissao, missao: r.nome }, a)); });
    if (r.os && r.os.disponivel) r.os.futurasProximas.forEach(function (o) { os.push(Object.assign({ idMissao: r.idMissao, missao: r.nome }, o)); });
  });
  const porData = function (campo) { return function (a, b) { return String(a[campo]).localeCompare(String(b[campo])); }; };
  return { apresentacoes: ap.sort(porData('dataPrevista')).slice(0, CMD_CFG.MAX_PROXIMOS), os: os.sort(porData('data')).slice(0, CMD_CFG.MAX_PROXIMOS) };
}

/** Último backup válido e situação das contas. Cada parte falha sozinha, sem derrubar o painel. */
function cmdSistema_() {
  const r = { backup: { status: 'NENHUM', ultimo: '', tipo: '', horas: null }, usuarios: { ativos: 0, bloqueados: 0, trocaPendente: 0 } };
  try {
    const aba = abrirMestre_().getSheetByName(FNSP.ABA.MESTRE.BACKUPS);
    const validos = lerTabela_(aba, FNSP_ESQUEMA.MESTRE.BACKUPS)
      .filter(function (b) { return b.STATUS === 'VALIDO'; })
      .sort(function (a, b) { return String(b.DATA_HORA).localeCompare(String(a.DATA_HORA)); });
    if (validos.length) {
      const b = validos[0];
      r.backup.ultimo = String(b.DATA_HORA); r.backup.tipo = String(b.TIPO);
      const t = Utilities.parseDate(String(b.DATA_HORA), FNSP.TZ, 'yyyy-MM-dd HH:mm:ss');
      r.backup.horas = Math.max(0, Math.round((Date.now() - t.getTime()) / 3600000));
      r.backup.status = r.backup.horas > CMD_CFG.BACKUP_ALERTA_H ? 'ANTIGO' : 'OK';
    }
  } catch (e) { Logger.log('⚠️ cmdSistema_ (backup): ' + e.message); r.backup.status = 'INDISPONIVEL'; }
  try {
    listarUsuarios_().forEach(function (u) {
      if (!u.ativo) return;
      r.usuarios.ativos++;
      if (u.bloqueado) r.usuarios.bloqueados++;
      if (u.trocarSenhaPendente) r.usuarios.trocaPendente++;
    });
  } catch (e) { Logger.log('⚠️ cmdSistema_ (usuarios): ' + e.message); }
  return r;
}

/**
 * d: {idMissao?: filtra uma missão, atualizar?: true ignora o cache de 2 min}
 * Resposta: {hoje, geradoEm, missoesAtivas[], filtro, totais, missoes[], atencao, proximos, sistema}
 */
function cmdResumo_(ctx, d) {
  const t0 = Date.now(), hoje = hojeISO_(), fresco = d.atualizar === true;
  const todas = listarMissoes_('ATIVA');
  const ativas = todas.map(function (m) { return { idMissao: m.idMissao, nome: m.nome }; });
  const filtro = String(d.idMissao || '').trim();
  let alvo = todas;
  if (filtro) {
    alvo = todas.filter(function (m) { return m.idMissao === filtro; });
    if (!alvo.length) throw negocio_('Missão não encontrada ou já encerrada.', 'NAO_ENCONTRADO');
  }
  alvo = alvo.slice(0, CMD_CFG.MAX_MISSOES);

  const res = [];
  alvo.forEach(function (m) {
    const indisponivel = function (motivo) {
      return { idMissao: m.idMissao, nome: m.nome, localidade: m.localidade || '', estado: m.estado || '', erro: true, semaforo: 'INDISPONIVEL', mensagem: motivo };
    };
    if (Date.now() - t0 > CMD_CFG.ORCAMENTO_MS) { res.push(indisponivel('Tempo esgotado. Use "Atualizar" para tentar de novo.')); return; }
    try { res.push(cmdMissaoComCache_(ctx, m, hoje, fresco)); }
    catch (e) {
      Logger.log('⚠️ comando.resumo (' + m.nome + '): ' + e.message);
      res.push(indisponivel('Dados indisponíveis no momento.'));
    }
  });

  const geradas = res.filter(function (r) { return !r.erro && r.geradoEm; }).map(function (r) { return r.geradoEm; }).sort();
  return {
    hoje: hoje, geradoEm: geradas.length ? geradas[0] : dataHoraISO_(), janelaDias: CMD_CFG.JANELA_DIAS,
    missoesAtivas: ativas, filtro: filtro, totais: cmdTotais_(res), missoes: res,
    atencao: cmdAtencao_(res), proximos: cmdProximos_(res), sistema: cmdSistema_()
  };
}

function rotasComando_() {
  return {
    'comando.resumo': { perm: CMD_CFG.PERM, limite: { max: 20, janelaS: 60 }, fn: cmdResumo_ }
  };
}

// ── Teste (editor, somente o dono) ──────────────────────────────────────────
// Segue o padrão de TESTES_ORDENS.gs: usa planilhas TEMPORÁRIAS e troca MESTRE_ID por
// alguns segundos. Rode sem ninguém usando o sistema. Exige INSTALAR_AUTENTICACAO().

function TESTAR_COMANDO_API() {
  comBancoTemporario_('COMANDO', function (t) {
    const adm = entrarTeste_('990000061', 'ADMINISTRADOR');
    const ges = entrarTeste_('990000062', 'GESTOR');
    const con = entrarTeste_('990000063', 'CONSULTA');
    const mA = criarBancoMissao_({ nome: 'MISSAO TESTE CMD A' }, 'TESTE'); t.extras.push(mA.idPlanilha);
    const mB = criarBancoMissao_({ nome: 'MISSAO TESTE CMD B' }, 'TESTE'); t.extras.push(mB.idPlanilha);
    const hoje = hojeISO_();
    let r;

    // Permissão: só quem tem comando.ver
    igual_(chamarApiTeste_('comando.resumo', ges, {}).codigo, 'SEM_PERMISSAO', 'gestor não vê o painel do comando');
    igual_(chamarApiTeste_('comando.resumo', con, {}).codigo, 'SEM_PERMISSAO', 'consulta não vê o painel do comando');
    r = chamarApiTeste_('comando.resumo', adm, {});
    assert_(r.sucesso, 'administrador vê o painel: ' + r.mensagem);
    assert_(r.dados.missoes.length >= 2 && r.dados.totais.missoes >= 2, 'lista as missões ativas');

    // Uma pernoite já realizada, sem relatório de embarque, gera alerta
    const c = chamarApiTeste_('os.criar', adm, { operacao: 'MISSAO TESTE CMD A', modalidade: 'PERNOITE', motivo: 'SERVICO',
      origem: 'CIDADE A', destino: 'CIDADE B', data: somarDias_(hoje, -3), numeroOs: '8001', sei: '38000001', dias: 1 }, { missao: mA.idMissao });
    assert_(c.sucesso, 'OS de teste: ' + c.mensagem);
    r = chamarApiTeste_('comando.resumo', adm, { atualizar: true });
    const a = r.dados.missoes.filter(function (m) { return m.idMissao === mA.idMissao; })[0];
    assert_(a && a.os.disponivel && a.os.indicadores.relatoriosPendentes === 1, 'relatório pendente aparece na missão A');
    assert_(r.dados.atencao.itens.some(function (i) { return i.missao === 'MISSAO TESTE CMD A' && i.origem === 'OS'; }), 'alerta de OS na lista geral');
    assert_(r.dados.totais.osRelatoriosPendentes >= 1, 'totais somam as missões');
    igual_(a.semaforo, 'ATENCAO', 'relatório pendente deixa a missão em atenção');

    // Filtro por missão e dados pessoais
    r = chamarApiTeste_('comando.resumo', adm, { idMissao: mB.idMissao });
    igual_([r.sucesso, r.dados.missoes.length], [true, 1], 'filtro por missão');
    igual_(chamarApiTeste_('comando.resumo', adm, { idMissao: 'MIS-00000000-AAAAAAAA' }).sucesso, false, 'missão inexistente');
    assert_(JSON.stringify(r.dados).search(/CPF|TELEFONE|CNH|DETALHE_MEDICO/) < 0, 'sem dados pessoais na resposta');
    Logger.log('✅ TESTAR_COMANDO_API: todos os testes passaram.');
  }, ['990000061', '990000062', '990000063']);
}
