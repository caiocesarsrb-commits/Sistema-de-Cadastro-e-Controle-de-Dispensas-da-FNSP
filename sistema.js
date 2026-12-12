(function () {
  'use strict';
  const { $, el, campo, tabela, selo, avisar, executar, modal, iniciarPagina } = APP;
  let ctx;
  const admin = () => ctx.usuario.perfil === 'ADMINISTRADOR';
  const bt = (t, fn, cls) => { const b = el('button', { class: cls || '' }, t); b.addEventListener('click', () => executar(fn, b)); return b; };

  // ---------- Backups ----------
  function restaurar(b) {
    const senha = el('input', { type: 'password', autocomplete: 'current-password' });
    const ok = el('button', { type: 'button', class: 'perigo' }, 'Restaurar');
    const d = modal('Restaurar backup', el('div', {}, el('p', { class: 'alerta' },
      'A missão passará a usar uma CÓPIA deste backup. O banco atual é preservado e um backup de segurança é criado antes. Faça isso com ninguém usando o sistema.'),
      campo('Sua senha', senha)), ok);
    ok.addEventListener('click', () => executar(async () => {
      await API.chamar('backup.restaurar', { idBackup: b.idBackup, senha: senha.value, confirmar: true }, { escrita: true });
      d.close(); avisar('Backup restaurado.'); location.reload();
    }, ok));
  }

  async function carregarBackups() {
    const r = await API.chamar('backup.listar');
    $('#lista-backup').replaceChildren(tabela(['Data/hora', 'Tipo', 'Nome', 'Rótulo', 'Usuário', 'Status', 'Ações'],
      r.backups.map(b => [b.dataHora, b.tipo, b.nome, b.rotulo, b.usuario, selo(b.status), [
        bt('Validar', async () => {
          const v = await API.chamar('backup.validar', { idBackup: b.idBackup });
          avisar(v.valido ? 'Backup válido.' : 'Backup inválido: ' + v.problemas.join(' '), v.valido ? 'ok' : 'erro');
        }, 'secundario'),
        ctx.ativa && admin() && ctx.pode('backup.restaurar') && b.tipo === 'COMPLETO' && b.status === 'VALIDO' &&
          el('button', { class: 'perigo', onclick: () => restaurar(b) }, 'Restaurar')]])));
  }

  function secaoBackup() {
    const tipo = el('select', {}, el('option', { value: 'COMPLETO' }, 'Completo (missão)'), el('option', { value: 'CONFIGURACOES' }, 'Somente configurações'),
      ctx.pode('sistema.administrar') && el('option', { value: 'MESTRE' }, 'Mestre (usuários e missões)'));
    const rotulo = el('input', { maxlength: 40, placeholder: 'opcional' });
    return el('section', { class: 'painel' }, el('h2', {}, 'Backups'),
      el('div', { class: 'grade' }, campo('Tipo', tipo), campo('Rótulo', rotulo), bt('Criar backup', async () => {
        const r = await API.chamar('backup.criar', { tipo: tipo.value, rotulo: rotulo.value });
        avisar(r.validacao.valido ? 'Backup criado e validado.' : 'Backup criado, mas NÃO validou: ' + r.validacao.problemas.join(' '), r.validacao.valido ? 'ok' : 'erro');
        await carregarBackups();
      })), el('div', { id: 'lista-backup' }));
  }

  // ---------- Verificação ----------
  function secaoVerificacao() {
    const saida = el('div', {});
    const mostrar = r => saida.replaceChildren(el('p', { class: 'alerta ' + (r.ok ? 'ok' : 'erro') }, r.ok ? 'Tudo certo.' : 'Há pendências.'),
      el('ul', { class: 'etapas' }, r.etapas.map(e => el('li', {}, (e.ok ? '✅ ' : '❌ ') + e.etapa + ' — ' + e.detalhe))));
    return el('section', { class: 'painel' }, el('h2', {}, 'Verificação do sistema'),
      el('div', { class: 'botoes' }, bt('Verificar', async () => mostrar(await API.chamar('sistema.verificar')), 'secundario'),
        bt('Reparar estruturas', async () => { if (confirm('Criar abas/colunas que faltam? Nenhum dado é apagado.')) mostrar(await API.chamar('sistema.reparar', {}, { escrita: true })); }, 'secundario'),
        bt('Gatilhos', async () => {
          const g = await API.chamar('sistema.gatilhos');
          saida.replaceChildren(el('p', { class: 'alerta ' + (g.ok ? 'ok' : 'erro') }, g.itens.map(i => i.funcao + ' ×' + i.instalados).join('; ')));
        }, 'secundario')), saida);
  }

  // ---------- Reset ----------
  function secaoReset() {
    const senha1 = el('input', { type: 'password', autocomplete: 'current-password' });
    const codigoMsg = el('div', {});
    const f = {
      nome: el('input', { required: true, minlength: 3, maxlength: 80 }), localidade: el('input', { maxlength: 80 }), estado: el('input', { maxlength: 2 }),
      dataInicio: el('input', { type: 'date' }), dataTerminoPrevista: el('input', { type: 'date' }), responsavel: el('input', { maxlength: 80 }),
      observacoes: el('textarea', { rows: 2, maxlength: 500 }), senha: el('input', { type: 'password', autocomplete: 'current-password' }),
      codigo: el('input', { maxlength: 8, autocomplete: 'off' })
    };
    const encerrar = el('input', { type: 'checkbox', checked: true });
    const form = el('form', { class: 'grade' }, campo('Nome da nova missão', f.nome), campo('Localidade', f.localidade), campo('UF', f.estado),
      campo('Início', f.dataInicio), campo('Término previsto', f.dataTerminoPrevista), campo('Responsável', f.responsavel),
      campo('Observações', f.observacoes, true), campo('Código recebido', f.codigo), campo('Sua senha', f.senha),
      el('label', { class: 'linha largo' }, encerrar, ' Encerrar a missão atual (fica preservada, somente consulta)'));
    const confirmar = bt('Iniciar nova missão', async () => {
      if (!form.reportValidity()) return;
      if (!confirm('Iniciar uma NOVA missão? O efetivo e as dispensas não são copiados; tipos, regras e parâmetros sim.')) return;
      const dados = { confirmar: true, senha: f.senha.value, codigo: f.codigo.value, encerrarAnterior: encerrar.checked,
        novaMissao: { nome: f.nome.value, localidade: f.localidade.value, estado: f.estado.value, dataInicio: f.dataInicio.value,
          dataTerminoPrevista: f.dataTerminoPrevista.value, responsavel: f.responsavel.value, observacoes: f.observacoes.value } };
      const r = await API.chamar('reset.confirmar', dados, { escrita: true });
      if (r.avisos.length) avisar(r.avisos.join(' '), 'erro');
      API.sessao.missao = r.idMissaoNova; avisar('Nova missão criada.'); setTimeout(() => location.reload(), 1200);
    });
    return el('section', { class: 'painel' }, el('h2', {}, 'Nova missão (reset seguro)'),
      el('p', {}, 'Nada é apagado: a missão atual é preservada. Passo 1: gera um backup validado e um código de uso único (vale 10 minutos).'),
      el('div', { class: 'grade' }, campo('Sua senha', senha1), bt('1. Gerar backup e código', async () => {
        const r = await API.chamar('reset.solicitar', { senha: senha1.value }, { escrita: true });
        codigoMsg.replaceChildren(el('p', { class: 'alerta ok' }, `Backup validado. Código (vale ${r.validadeMinutos} min):`), el('code', { class: 'senha' }, r.codigo));
      })), codigoMsg, el('h3', {}, 'Passo 2: dados da nova missão'), form, confirmar);
  }

  API.pre('backup.listar', {});

  iniciarPagina('sistema.html', async c => {
    ctx = c;
    const partes = [el('h1', {}, 'Sistema')];
    if (c.pode('backup.executar')) partes.push(secaoBackup());
    if (c.pode('sistema.administrar')) partes.push(secaoVerificacao());
    if (c.pode('reset.executar') && admin() && c.ativa) partes.push(secaoReset());
    $('#pagina').replaceChildren(...partes);
    if (c.pode('backup.executar')) await carregarBackups();
  });
})();
