// Chamadas centralizadas ao backend (Apps Script).
(function () {
  'use strict';
  const guardado = {
    ler: k => { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } },
    gravar: (k, v) => { try { v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k); } catch (e) {} }
  };

  const sessao = {
    get token() { return guardado.ler('fnsp_token'); }, set token(v) { guardado.gravar('fnsp_token', v); },
    get missao() { return guardado.ler('fnsp_missao'); }, set missao(v) { guardado.gravar('fnsp_missao', v); },
    limpar() { this.token = ''; this.missao = ''; limparCache(); }
  };

  function novoIdEnvio() {
    return crypto.randomUUID().replace(/-/g, '');
  }

  class ErroApi extends Error {
    constructor(mensagem, codigo) { super(mensagem); this.codigo = codigo; }
  }

  // Cache curto (sessionStorage) para leituras que quase não mudam: evita 2 chamadas ao Apps Script a cada página.
  const CACHE_TTL = { 'app.iniciar': 300000, 'auth.sessao': 120000, 'missoes.listar': 120000, 'tipos.listar': 300000 };
  const POR_MISSAO = { 'tipos.listar': true };   // só estas respostas dependem da missão selecionada
  // auth.sessao NÃO pode limpar o cache (senão o cache nunca é aproveitado).
  const ROTAS_QUE_LIMPAM_CACHE = ['auth.login', 'auth.logout', 'auth.alterarSenha'];
  const emVoo = {};
  function chaveCache(rota) { return 'fnsp_c_' + rota + '_' + (POR_MISSAO[rota] ? sessao.missao : ''); }
  function lerCache(rota) {
    try {
      const x = JSON.parse(sessionStorage.getItem(chaveCache(rota)) || 'null');
      return x && Date.now() - x.t < CACHE_TTL[rota] && x.tk === sessao.token ? x.d : null;
    } catch (e) { return null; }
  }
  function gravarCache(rota, d) { try { sessionStorage.setItem(chaveCache(rota), JSON.stringify({ t: Date.now(), tk: sessao.token, d })); } catch (e) {} }
  function limparCache() {
    pre = {};
    try { Object.keys(sessionStorage).filter(k => k.startsWith('fnsp_c_')).forEach(k => sessionStorage.removeItem(k)); } catch (e) {}
  }

  // Pré-carga: a página pede cedo o que já sabe que vai usar, em paralelo com a moldura (sessão + missões).
  // Quando o código normal chamar a MESMA rota com os MESMOS dados (e a mesma missão), recebe a resposta
  // já em andamento em vez de começar outra chamada. Só leituras; cada pré-carga vale 30 s e serve uma vez.
  const PRE_VALIDADE_MS = 30000;
  let pre = {};
  const chavePre = (rota, dados) => rota + '|' + sessao.missao + '|' + JSON.stringify(dados || {});
  function precarregar(rota, dados) {
    if (!sessao.token || !sessao.missao) return;
    const k = chavePre(rota, dados);
    if (pre[k]) return;
    const p = enviar(rota, dados || {}, {});
    p.catch(() => {});                                  // o erro só aparece para quem consumir a resposta
    pre[k] = { t: Date.now(), p };
  }
  function consumirPre(rota, dados, opcoes) {
    if (opcoes.escrita || opcoes.missao) return null;
    const k = chavePre(rota, dados), x = pre[k];
    if (!x) return null;
    delete pre[k];
    return Date.now() - x.t < PRE_VALIDADE_MS ? x.p : null;
  }

  /** chamar('rota', dados, {escrita:true, idEnvio, prazoMs}) → dados da resposta; lança ErroApi. */
  async function chamar(rota, dados, opcoes) {
    opcoes = opcoes || {};
    if (opcoes.escrita || ROTAS_QUE_LIMPAM_CACHE.includes(rota)) limparCache();
    const envio = () => consumirPre(rota, dados, opcoes) || enviar(rota, dados, opcoes);
    if (!CACHE_TTL[rota]) return envio();
    const c = lerCache(rota);
    if (c) return c;
    const k = chaveCache(rota);
    if (!emVoo[k]) emVoo[k] = envio().then(d => { gravarCache(rota, d); return d; }).finally(() => { delete emVoo[k]; });
    return emVoo[k];
  }

  async function enviar(rota, dados, opcoes) {
    const url = (window.FNSP_CONFIG || {}).API_URL;
    if (!url) throw new ErroApi('Configure a URL do backend em config.js.', 'CONFIG');
    const corpo = { rota, token: sessao.token, missao: opcoes.missao || sessao.missao, dados: dados || {} };   // opcoes.missao: grava em outra missão só nesta chamada
    if (opcoes.escrita) corpo.idEnvio = opcoes.idEnvio || novoIdEnvio();

    const controle = new AbortController();
    // Operações longas (ex.: apagar/mover com backup automático) podem pedir um prazo maior.
    const prazo = setTimeout(() => controle.abort(), opcoes.prazoMs || 120000);
    let r;
    try {
      // text/plain evita a requisição de pré-verificação (CORS), que o Apps Script não atende.
      const resp = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(corpo), redirect: 'follow', signal: controle.signal
      });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      r = await resp.json();
    } catch (e) {
      throw new ErroApi('Não foi possível falar com o servidor. Verifique a conexão e a publicação do Web App.', 'REDE');
    } finally {
      clearTimeout(prazo);
    }
    if (!r || typeof r.sucesso !== 'boolean') throw new ErroApi('Resposta inválida do servidor.', 'RESPOSTA');
    if (!r.sucesso) {
      if (r.codigo === 'SESSAO_INVALIDA' && rota !== 'auth.login') { sessao.limpar(); location.href = 'login.html?expirou=1'; }
      if (r.codigo === 'TROCAR_SENHA') location.href = 'login.html?trocar=1';
      throw new ErroApi(r.mensagem || 'Falha na operação.', r.codigo);
    }
    return r.dados || {};
  }

  window.API = { chamar, pre: precarregar, sessao, novoIdEnvio, limparCache };

  // Tela de login (sem sessão): acorda o servidor enquanto a pessoa digita o CIM e a senha.
  if (!sessao.token) enviar('sistema.ping', {}, {}).catch(() => {});
})();
