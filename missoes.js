(function () {
  'use strict';
  const { $, el, campo, tabela, selo, dataBR, avisar, executar, modal, iniciarPagina } = APP;
  let ctx;

  function formulario(m) {
    const idEnvio = API.novoIdEnvio();
    const f = {
      nome: el('input', { required: true, minlength: 3, maxlength: 80, value: m ? m.nome : '' }),
      localidade: el('input', { maxlength: 80, value: m ? m.localidade : '' }),
      estado: el('input', { maxlength: 2, value: m ? m.estado : '' }),
      dataInicio: el('input', { type: 'date', value: m ? m.dataInicio : '' }),
      dataTerminoPrevista: el('input', { type: 'date', value: m ? m.dataTerminoPrevista : '' }),
      responsavel: el('input', { maxlength: 80, value: m ? m.responsavel : '' }),
      observacoes: el('textarea', { rows: 3, maxlength: 500, value: m ? m.observacoes : '' })
    };
    const form = el('form', { class: 'grade' }, campo('Nome', f.nome), campo('Localidade', f.localidade), campo('UF', f.estado),
      campo('Início', f.dataInicio), campo('Término previsto', f.dataTerminoPrevista), campo('Responsável', f.responsavel),
      campo('Observações', f.observacoes, true));
    const ok = el('button', { type: 'button' }, 'Salvar');
    const d = modal(m ? 'Editar missão' : 'Nova missão', form, ok);
    ok.addEventListener('click', () => {
      if (!form.reportValidity()) return;
      const dados = {}; Object.keys(f).forEach(k => { dados[k] = f[k].value; });
      if (m) dados.idMissao = m.idMissao;
      executar(async () => {
        const r = await API.chamar(m ? 'missoes.editar' : 'missoes.criar', dados, { escrita: true, idEnvio });
        d.close(); avisar('Missão salva.');
        if (!m && !API.sessao.missao) API.sessao.missao = r.idMissao;
        location.reload();
      }, ok);
    });
  }

  function alterarStatus(m, encerrar) {
    if (!confirm((encerrar ? 'Encerrar' : 'Reativar') + ' a missão "' + m.nome + '"?' + (encerrar ? ' Ela ficará somente para consulta.' : ''))) return;
    executar(async () => {
      await API.chamar(encerrar ? 'missoes.encerrar' : 'missoes.reativar', { idMissao: m.idMissao, confirmar: true }, { escrita: true });
      avisar('Status da missão alterado.'); location.reload();
    });
  }

  async function secaoAtual() {
    const podeAud = ctx.pode('auditoria.ver');
    const pH = podeAud ? API.chamar('missoes.historico', { acao: '', limite: 100 }) : null;
    if (pH) pH.catch(() => {});
    const r = await API.chamar('missoes.obter');
    const pct = el('input', { type: 'number', step: '0.01', min: 0.01, max: 100, value: r.parametros.percentualLimiteGeral });
    const salvar = el('button', {}, 'Salvar percentual');
    salvar.addEventListener('click', () => executar(async () => {
      await API.chamar('missoes.definirPercentual', { percentual: pct.value }, { escrita: true });
      avisar('Percentual atualizado.'); location.reload();
    }, salvar));
    const pode = ctx.ativa && ctx.pode('config.editar');
    $('#atual').replaceChildren(el('h2', {}, 'Missão selecionada: ' + r.missao.nome),
      el('p', {}, `Total cadastrado: ${r.efetivo.totalCadastrado} · Limite geral: ${r.efetivo.limiteGeral} profissional(is) (arredondado para baixo).`),
      pode ? el('div', { class: 'grade' }, campo('Limite geral (% do total cadastrado)', pct), salvar) : el('p', {}, 'Limite geral: ' + r.parametros.percentualLimiteGeral + '%'));
    if (ctx.pode('auditoria.ver')) {
      const acao = el('input', { placeholder: 'Ex.: EFETIVO_EDITADO' });
      const lista = el('div', {});
      const buscar = el('button', { class: 'secundario' }, 'Filtrar histórico');
      const carregar = async pre => {
        const h = await (pre || API.chamar('missoes.historico', { acao: acao.value, limite: 100 }));
        lista.replaceChildren(el('p', {}, h.total + ' registro(s); mostrando os mais recentes.'),
          tabela(['Data/hora', 'CIM', 'Ação', 'Entidade', 'Detalhe', 'Resultado'],
            h.registros.map(x => [x.dataHora, x.cimUsuario, x.acao, x.entidade + ' ' + x.idEntidade, x.detalhe, x.resultado])));
      };
      buscar.addEventListener('click', () => executar(carregar, buscar));
      $('#historico').replaceChildren(el('h2', {}, 'Histórico (auditoria)'), el('div', { class: 'grade' }, campo('Ação', acao), buscar), lista);
      await carregar(pH);
    }
  }

  API.pre('missoes.obter', {});

  iniciarPagina('missoes.html', async c => {
    ctx = c;
    const r = await API.chamar('app.iniciar');           // mesma lista de missões, já em cache vinda da moldura
    const gerencia = c.pode('missoes.gerenciar');
    const linhas = r.missoes.map(m => [m.nome, m.localidade, m.estado, dataBR(m.dataInicio), dataBR(m.dataTerminoPrevista), m.responsavel,
      selo(m.status), [
        m.idMissao !== API.sessao.missao && el('button', { class: 'secundario', onclick: () => { API.sessao.missao = m.idMissao; location.reload(); } }, 'Selecionar'),
        gerencia && m.status === 'ATIVA' && el('button', { onclick: () => formulario(m) }, 'Editar'),
        gerencia && m.status === 'ATIVA' && el('button', { class: 'perigo', onclick: () => alterarStatus(m, true) }, 'Encerrar'),
        gerencia && m.status !== 'ATIVA' && el('button', { class: 'secundario', onclick: () => alterarStatus(m, false) }, 'Reativar')]]);
    $('#pagina').replaceChildren(
      el('div', { class: 'cabecalho' }, el('h1', {}, 'Missões'), gerencia && el('button', { onclick: () => formulario(null) }, 'Nova missão')),
      !r.missoes.length ? el('p', { class: 'alerta' }, 'Nenhuma missão cadastrada. Crie a primeira para começar.') : '',
      tabela(['Nome', 'Localidade', 'UF', 'Início', 'Término previsto', 'Responsável', 'Status', 'Ações'], linhas),
      el('div', { id: 'atual', class: 'painel' }), el('div', { id: 'historico', class: 'painel' }));
    if (API.sessao.missao) await secaoAtual(); else { $('#atual').hidden = true; $('#historico').hidden = true; }
  }, { semMissao: true });
})();
