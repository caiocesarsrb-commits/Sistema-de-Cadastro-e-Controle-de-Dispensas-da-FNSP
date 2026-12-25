(function () {
  'use strict';
  const { $, el, avisar, executar } = APP;
  const entrar = $('#form-login'), trocar = $('#form-trocar');
  const params = new URLSearchParams(location.search);

  // ---------- Olho: mostrar / ocultar senha ----------
  const NS = 'http://www.w3.org/2000/svg';
  function icone(classe, formas) {
    const s = document.createElementNS(NS, 'svg');
    [['class', classe], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '2'],
      ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true'], ['focusable', 'false']]
      .forEach(([k, v]) => s.setAttribute(k, v));
    formas.forEach(([tag, attrs]) => {
      const f = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([k, v]) => f.setAttribute(k, v));
      s.append(f);
    });
    return s;
  }
  const olhoAberto = () => icone('ico-ver', [
    ['path', { d: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z' }], ['circle', { cx: 12, cy: 12, r: 3 }]]);
  const olhoRiscado = () => icone('ico-ocultar', [
    ['path', { d: 'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24' }],
    ['line', { x1: 1, y1: 1, x2: 23, y2: 23 }]]);

  const botoes = [];
  function definir(input, botao, mostrar) {
    input.type = mostrar ? 'text' : 'password';
    const texto = mostrar ? 'Ocultar senha' : 'Mostrar senha';
    botao.setAttribute('aria-pressed', String(mostrar));
    botao.setAttribute('aria-label', texto);
    botao.title = texto;
  }
  function ocultarTodas() { botoes.forEach(([i, b]) => definir(i, b, false)); }

  function adicionarOlho(input) {
    const caixa = el('span', { class: 'senha-campo' });
    input.replaceWith(caixa);
    caixa.append(input);
    input.setAttribute('autocapitalize', 'off');
    input.spellcheck = false;
    const botao = el('button', { type: 'button', class: 'olho', 'aria-pressed': 'false', 'aria-label': 'Mostrar senha', title: 'Mostrar senha' },
      olhoAberto(), olhoRiscado());
    botao.addEventListener('click', () => definir(input, botao, input.type === 'password'));
    caixa.append(botao);
    botoes.push([input, botao]);
  }
  document.querySelectorAll('input[type="password"]').forEach(adicionarOlho);

  // ---------- Usuário: ajusta maiúsculas/minúsculas para o formato aceito ----------
  // Testa o que foi digitado contra o "pattern" do próprio campo. A senha nunca é alterada.
  function ajustarUsuario() {
    const campo = entrar.cim;
    const digitado = campo.value;
    if (!campo.validity.patternMismatch) return;
    const inicio = campo.selectionStart, fim = campo.selectionEnd;
    const limpo = digitado.trim();
    const aceito = [limpo, limpo.toLowerCase(), limpo.toUpperCase()].find(v => {
      campo.value = v;
      return campo.validity.valid;
    });
    campo.value = aceito === undefined ? digitado : aceito;
    if (inicio !== null) campo.setSelectionRange(inicio, fim);   // mantém o cursor no lugar
  }
  ['input', 'change'].forEach(tipo => entrar.cim.addEventListener(tipo, ajustarUsuario));
  // O clique (ou Enter) acontece antes da validação do navegador: cobre o preenchimento automático.
  entrar.querySelector('button[type="submit"], button:not([type])').addEventListener('click', ajustarUsuario);

  // ---------- Fluxo de login ----------
  function mostrarTroca() { ocultarTodas(); entrar.hidden = true; trocar.hidden = false; }
  if (params.get('expirou')) avisar('Sessão expirada. Entre novamente.', 'erro');
  if (params.get('trocar') && API.sessao.token) mostrarTroca();

  entrar.addEventListener('submit', ev => {
    ev.preventDefault();
    ocultarTodas();
    executar(async () => {
      API.sessao.limpar();
      const r = await API.chamar('auth.login', { cim: entrar.cim.value.trim(), senha: entrar.senha.value });
      API.sessao.token = r.token;
      entrar.reset();
      if (r.usuario.trocarSenha) mostrarTroca(); else location.href = 'painel.html';
    }, entrar.querySelector('button[type="submit"], button:not([type])'));
  });

  trocar.addEventListener('submit', ev => {
    ev.preventDefault();
    ocultarTodas();
    if (trocar.nova.value !== trocar.confirma.value) { avisar('A confirmação não confere.', 'erro'); return; }
    executar(async () => {
      await API.chamar('auth.alterarSenha', { senhaAtual: trocar.atual.value, novaSenha: trocar.nova.value });
      location.href = 'painel.html';
    }, trocar.querySelector('button[type="submit"], button:not([type])'));
  });
})();
