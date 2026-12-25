(function () {
  'use strict';
  const { $, el, campo, tabela, selo, avisar, executar, modal, iniciarPagina } = APP;
  let ctx, catalogo = [], perfis = [];

  function senhaModal(titulo, nome, senha) {
    modal(titulo, el('div', {}, el('p', {}, 'Senha temporária de ' + nome + ' (aparece só desta vez; a troca é obrigatória no primeiro acesso):'),
      el('code', { class: 'senha' }, senha)));
  }

  function editorExtras(extras) {
    const ex = extras || { conceder: [], revogar: [] };
    const sels = catalogo.map(c => {
      const s = el('select', {}, el('option', { value: '' }, 'padrão do perfil'), el('option', { value: 'c' }, 'conceder'), el('option', { value: 'r' }, 'revogar'));
      s.value = ex.conceder.includes(c.permissao) ? 'c' : (ex.revogar.includes(c.permissao) ? 'r' : '');
      return [c, s];
    });
    return {
      caixa: el('details', { class: 'largo' }, el('summary', {}, 'Permissões individuais (opcional)'),
        el('div', { class: 'grade' }, sels.map(([c, s]) => campo(c.descricao, s)))),
      ler: () => ({ conceder: sels.filter(x => x[1].value === 'c').map(x => x[0].permissao),
                    revogar: sels.filter(x => x[1].value === 'r').map(x => x[0].permissao) })
    };
  }

  function formulario(u) {
    const idEnvio = API.novoIdEnvio();
    const cim = el('input', { inputmode: 'numeric', required: true, value: u ? u.cim : '', disabled: !!u });
    const nome = el('input', { required: true, maxlength: 60, value: u ? u.nome : '', disabled: !!u });
    const perfil = el('select', {}, perfis.map(p => el('option', { value: p }, p)));
    perfil.value = u ? u.perfil : 'CONSULTA';
    const extras = editorExtras(u && u.permissoesExtras);
    const permEdita = ctx.pode('usuarios.permissoes');
    const form = el('form', { class: 'grade' }, campo('CIM', cim), campo('Nome', nome),
      campo('Perfil', el('span', {}, perfil)), permEdita ? extras.caixa : '');
    const ok = el('button', { type: 'button' }, 'Salvar');
    const d = modal(u ? 'Perfil e permissões · ' + u.nome : 'Novo usuário', form, ok);
    ok.addEventListener('click', () => {
      if (!form.reportValidity()) return;
      executar(async () => {
        const dados = { cim: cim.value.trim(), nome: nome.value, perfil: perfil.value };
        if (permEdita) dados.permissoesExtras = extras.ler();
        const r = await API.chamar(u ? 'usuarios.alterarPerfil' : 'usuarios.criar', dados, { escrita: true, idEnvio });
        d.close(); avisar('Usuário salvo.');
        if (r.senhaTemporaria) senhaModal('Usuário criado', r.nome, r.senhaTemporaria);
        await carregar();
      }, ok);
    });
  }

  const acao = (rota, dados, msg) => executar(async () => {
    const r = await API.chamar(rota, dados, { escrita: true });
    avisar(msg); if (r.senhaTemporaria) senhaModal('Senha redefinida', dados.cim, r.senhaTemporaria);
    await carregar();
  });

  function excluir(u) {
    const idEnvio = API.novoIdEnvio();
    const texto = el('input', { autocomplete: 'off', placeholder: 'APAGAR' });
    const ok = el('button', { type: 'button', class: 'perigo', disabled: true }, 'Excluir usuário');
    const d = modal('Excluir · ' + u.nome, el('div', {},
      el('p', { class: 'alerta' }, 'O usuário ' + u.nome + ' (CIM ' + u.cim + ') perde o acesso e sai da lista. ' +
        'Os dados dele ficam guardados em "Usuários excluídos".'),
      campo('Digite APAGAR para confirmar', texto)), ok);
    texto.addEventListener('input', () => { ok.disabled = texto.value.trim().toUpperCase() !== 'APAGAR'; });
    ok.addEventListener('click', () => executar(async () => {
      await API.chamar('usuarios.excluir', { cim: u.cim, textoConfirmacao: texto.value.trim().toUpperCase() }, { escrita: true, idEnvio });
      d.close(); avisar('Usuário excluído.');
      await carregar();
    }, ok));
  }

  const verExcluidos = () => executar(async () => {
    const r = await API.chamar('usuarios.excluidos');
    modal('Usuários excluídos', r.excluidos.length
      ? el('div', { class: 'rolagem' }, tabela(['CIM', 'Nome', 'Perfil', 'Excluído em', 'Excluído por (CIM)'],
          r.excluidos.map(x => [x.cim, x.nome, x.perfil, x.data, x.por])))
      : el('p', {}, 'Nenhum usuário foi excluído.'));
  });

  async function carregar() {
    const r = await API.chamar('usuarios.listar');
    catalogo = r.catalogo; perfis = r.perfis;
    const ger = ctx.pode('usuarios.gerenciar'), per = ctx.pode('usuarios.permissoes');
    const admin = r.usuarios.some(u => u.cim === ctx.usuario.cim && u.perfil === 'ADMINISTRADOR');
    const linhas = r.usuarios.map(u => {
      const eu = u.cim === ctx.usuario.cim;
      return [u.cim, u.nome, u.perfil, [selo(u.ativo ? 'ATIVO' : 'INATIVO'), u.bloqueado ? ' BLOQUEADO' : '', u.trocarSenhaPendente ? ' · senha temporária' : ''],
        u.ultimoAcesso, eu ? [
          el('span', { class: 'voce' }, 'Você '),
          el('button', { type: 'button', class: 'secundario', onclick: () => { location.href = 'login.html?trocar=1'; } }, 'Alterar senha')
        ] : [
          per && el('button', { class: 'secundario', onclick: () => formulario(u) }, 'Perfil'),
          ger && el('button', { class: u.ativo ? 'perigo' : 'secundario', onclick: () => {
            if (confirm((u.ativo ? 'Desativar ' : 'Ativar ') + u.nome + '?')) acao('usuarios.alterarStatus', { cim: u.cim, ativo: !u.ativo }, 'Status alterado.');
          } }, u.ativo ? 'Desativar' : 'Ativar'),
          ger && el('button', { class: 'secundario', onclick: () => {
            if (confirm('Gerar nova senha temporária para ' + u.nome + '? As sessões dele serão encerradas.')) acao('usuarios.redefinirSenha', { cim: u.cim }, 'Senha redefinida.');
          } }, 'Redefinir senha'),
          ger && u.bloqueado && el('button', { class: 'secundario', onclick: () => acao('usuarios.desbloquear', { cim: u.cim }, 'Desbloqueado.') }, 'Desbloquear'),
          ger && el('button', { class: 'secundario', onclick: () => acao('usuarios.revogarSessoes', { cim: u.cim }, 'Sessões encerradas.') }, 'Encerrar sessões'),
          admin && el('button', { class: 'perigo', onclick: () => excluir(u) }, 'Excluir')]];
    });
    $('#tabela').replaceChildren(tabela(['CIM', 'Nome', 'Perfil', 'Situação', 'Último acesso', 'Ações'], linhas));
  }

  API.pre('usuarios.listar', {});

  iniciarPagina('usuarios.html', async c => {
    ctx = c;
    $('#pagina').replaceChildren(el('div', { class: 'cabecalho' }, el('h1', {}, 'Usuários'),
      c.pode('usuarios.gerenciar') && el('button', { onclick: () => formulario(null) }, 'Novo usuário'),
      el('button', { type: 'button', class: 'secundario', onclick: verExcluidos }, 'Usuários excluídos')), el('div', { id: 'tabela' }));
    await carregar();
  }, { semMissao: true });
})();
