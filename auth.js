(function () {
  'use strict';
  const { $, avisar, executar } = APP;
  const entrar = $('#form-login'), trocar = $('#form-trocar');
  const params = new URLSearchParams(location.search);

  function mostrarTroca() { entrar.hidden = true; trocar.hidden = false; }
  if (params.get('expirou')) avisar('Sessão expirada. Entre novamente.', 'erro');
  if (params.get('trocar') && API.sessao.token) mostrarTroca();

  entrar.addEventListener('submit', ev => {
    ev.preventDefault();
    executar(async () => {
      API.sessao.limpar();
      const r = await API.chamar('auth.login', { cim: entrar.cim.value.trim(), senha: entrar.senha.value });
      API.sessao.token = r.token;
      entrar.reset();
      if (r.usuario.trocarSenha) mostrarTroca(); else location.href = 'efetivo.html';
    }, entrar.querySelector('button'));
  });

  trocar.addEventListener('submit', ev => {
    ev.preventDefault();
    if (trocar.nova.value !== trocar.confirma.value) { avisar('A confirmação não confere.', 'erro'); return; }
    executar(async () => {
      await API.chamar('auth.alterarSenha', { senhaAtual: trocar.atual.value, novaSenha: trocar.nova.value });
      location.href = 'efetivo.html';
    }, trocar.querySelector('button'));
  });
})();
