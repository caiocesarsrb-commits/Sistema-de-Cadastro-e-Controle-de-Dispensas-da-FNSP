(function () {
  'use strict';
  const { $, el, ROTULOS, CAMPOS, DATAS, exibir, avisar, executar, modal, iniciarPagina, carregarScript } = APP;
  const { icone } = UI;   // ícones do componentes.js
  const FILTROS = ['SITUACAO', 'CARGO', 'ORGAO', 'UF', 'BATALHÃO', 'COMPANHIA', 'PELOTAO_1', 'PELOTAO_2', 'EQUIPE', 'CIDADE'];
  const SENSIVEIS = ['CPF', 'TELEFONE', 'CNH'];
  let ctx, filtrosAplicados = {}, pagina = 1;

  // ---------- Seleção para apagar / mover (MANUTENCAO_DADOS.gs) ----------
  const selecionados = new Set();               // ID_EFETIVO marcados (vale entre páginas)
  let caixasPagina = [], caixaTodos = null, encontrados = 0;
  const podeMover = () => ctx.ativa && ctx.pode('efetivo.movimentar');
  const podeApagar = () => ctx.ativa && ctx.pode('efetivo.excluir');
  const comSelecao = () => podeMover() || podeApagar();

  function sincronizarSelecao() {
    caixasPagina.forEach(([id, c]) => { c.checked = selecionados.has(id); });
    if (caixaTodos) {
      const marcadas = caixasPagina.filter(([id]) => selecionados.has(id)).length;
      caixaTodos.checked = !!caixasPagina.length && marcadas === caixasPagina.length;
      caixaTodos.indeterminate = marcadas > 0 && marcadas < caixasPagina.length;
    }
    pintarBarra();
  }

  function pintarBarra() {
    const b = $('#manutencao');
    if (!comSelecao()) { b.hidden = true; return; }
    const n = selecionados.size;
    b.hidden = false;
    b.classList.toggle('tem-selecao', n > 0);
    b.replaceChildren(
      el('span', { class: 'manut-contagem' }, icone('checkLista', 16), n ? n + ' profissional(is) marcado(s)' : 'Marque profissionais na lista ou use a pesquisa'),
      n ? el('button', { type: 'button', class: 'secundario', onclick: () => { selecionados.clear(); sincronizarSelecao(); } }, 'Limpar seleção') : '',
      el('span', { class: 'manut-espaco' }),
      podeMover() && el('button', { type: 'button', class: 'secundario', onclick: () => MANUT.moverEfetivo(opcoesManut()) },
        icone('mover', 16), 'Mover para outra missão'),
      podeApagar() && el('button', { type: 'button', class: 'perigo', onclick: () => MANUT.apagarEfetivo(opcoesManut()) },
        icone('lixeira', 16), 'Apagar'));
  }

  function opcoesManut() {
    return {
      selecionados: [...selecionados],
      filtros: Object.assign({ status: 'ATIVO' }, filtrosAplicados),       // a lista mostra os ativos quando não há filtro
      encontrados,
      missoes: (ctx.missoes || []).filter(m => m.status === 'ATIVA' && m.idMissao !== API.sessao.missao),
      depois: async () => { selecionados.clear(); await executar(carregar); }
    };
  }

  function caixaLinha(reg) {
    const c = el('input', { type: 'checkbox', 'aria-label': 'Selecionar ' + reg.campos.NOME });
    c.checked = selecionados.has(reg.id);
    c.addEventListener('change', () => { if (c.checked) selecionados.add(reg.id); else selecionados.delete(reg.id); sincronizarSelecao(); });
    caixasPagina.push([reg.id, c]);
    return c;
  }

  function lerFiltros() {
    const f = {};
    new FormData($('#filtros')).forEach((v, k) => { if (String(v).trim()) f[k] = String(v).trim(); });
    return f;
  }

  function montarOpcoes(opcoes) {
    FILTROS.forEach(c => {
      const s = $('#filtros').elements[c], atual = s.value;
      s.replaceChildren(el('option', { value: '' }, 'Todos'), ...opcoes[c].map(v => el('option', { value: v }, v)));
      s.value = atual;
    });
  }

  async function carregar() {
    const r = await API.chamar('efetivo.listar', { filtros: filtrosAplicados, pagina });
    pagina = r.pagina;
    encontrados = r.encontrados || 0;
    montarOpcoes(r.opcoes);
    const card = (t, v) => el('div', { class: 'card' }, el('span', {}, t), el('strong', {}, v));
    $('#resumo').replaceChildren(
      card('Total cadastrado (ativos)', r.resumo.totalCadastrado),
      card('Limite de ' + r.resumo.percentual + '% (profissionais)', r.resumo.limiteGeral),
      card('Inativos', r.resumo.inativos));
    const colunas = ['CIM', 'NOME', 'CARGO', 'ORGAO', 'UF', 'PELOTAO_1', 'PELOTAO_2', 'EQUIPE'];
    const sel = comSelecao();
    caixasPagina = [];
    caixaTodos = sel ? el('input', { type: 'checkbox', 'aria-label': 'Marcar todos desta página' }) : null;
    if (caixaTodos) caixaTodos.addEventListener('change', () => {
      caixasPagina.forEach(([id]) => { if (caixaTodos.checked) selecionados.add(id); else selecionados.delete(id); });
      sincronizarSelecao();
    });
    $('#tabela').replaceChildren(
      el('thead', {}, el('tr', {}, sel ? el('th', { class: 'col-sel' }, caixaTodos) : '',
        colunas.map(c => el('th', {}, ROTULOS[c])), el('th', {}, 'Registro'), el('th', {}, 'Ações'))),
      el('tbody', {}, r.registros.length ? r.registros.map(reg => el('tr', {},
        sel ? el('td', { class: 'col-sel', 'data-label': 'Selecionar' }, caixaLinha(reg)) : '',
        colunas.map(c => el('td', { 'data-label': ROTULOS[c] }, reg.campos[c])),
        el('td', { 'data-label': 'Registro' }, el('span', { class: 'selo ' + reg.status.toLowerCase() }, reg.status)),
        el('td', { class: 'botoes', 'data-label': 'Ações' },
          el('button', { class: 'secundario', onclick: () => ver(reg) }, 'Ver'),
          ctx.ativa && ctx.pode('efetivo.editar') && el('button', { onclick: () => formulario(reg) }, 'Editar'),
          ctx.ativa && ctx.pode('efetivo.editar') && el('button', { class: reg.status === 'ATIVO' ? 'perigo' : 'secundario',
            onclick: () => status(reg) }, reg.status === 'ATIVO' ? 'Desativar' : 'Ativar'))))
        : el('tr', {}, el('td', { colspan: colunas.length + (sel ? 3 : 2) }, 'Nenhum profissional encontrado.'))));
    sincronizarSelecao();
    $('#paginacao').replaceChildren(
      el('button', { class: 'secundario', disabled: r.pagina <= 1, onclick: () => { pagina--; executar(carregar); } }, 'Anterior'),
      el('span', {}, `${r.encontrados} encontrado(s) · página ${r.pagina} de ${r.paginas}`),
      el('button', { class: 'secundario', disabled: r.pagina >= r.paginas, onclick: () => { pagina++; executar(carregar); } }, 'Próxima'));
  }

  function ver(reg) {
    modal(reg.campos.NOME, el('dl', { class: 'detalhe' },
      CAMPOS.flatMap(c => [el('dt', {}, ROTULOS[c]), el('dd', {}, exibir(c, reg.campos[c]) || '—')]),
      el('dt', {}, 'Registro'), el('dd', {}, reg.status),
      el('dt', {}, 'Cadastrado em'), el('dd', {}, reg.dataCadastro),
      el('dt', {}, 'Atualizado em'), el('dd', {}, reg.dataAtualizacao)));
  }

  function formulario(reg) {
    const livre = ctx.pode('efetivo.dados_pessoais');
    const idEnvio = {};
    const form = el('form', { class: 'grade' }, CAMPOS.map(c => {
      const valor = reg ? exibir(c, reg.campos[c]) : '';
      const mascarado = reg && !livre && SENSIVEIS.includes(c);
      const input = c === 'OBSERVACOES'
        ? el('textarea', { name: c, rows: 3, maxlength: 1000 })
        : el('input', { name: c, maxlength: 200, required: c === 'CIM' || c === 'NOME',
            inputmode: c === 'CIM' ? 'numeric' : false, placeholder: DATAS.includes(c) ? 'dd/mm/aaaa' : (mascarado ? valor || 'sem permissão para ver' : false) });
      input.value = mascarado ? '' : valor;
      input.dataset.inicial = input.value;
      return el('label', { class: c === 'OBSERVACOES' ? 'largo' : '' }, ROTULOS[c], input);
    }));
    const salvar = el('button', { type: 'button' }, 'Salvar');
    const d = modal(reg ? 'Editar profissional' : 'Cadastrar profissional', form, salvar);
    salvar.addEventListener('click', () => {
      if (!form.reportValidity()) return;
      const campos = {};
      CAMPOS.forEach(c => {
        const i = form.elements[c];
        if (reg ? i.value !== i.dataset.inicial : i.value.trim() !== '') campos[c] = i.value;
      });
      const assinatura = JSON.stringify(campos);               // mesmo envio repetido = mesmo id
      idEnvio[assinatura] = idEnvio[assinatura] || API.novoIdEnvio();
      executar(async () => {
        await API.chamar(reg ? 'efetivo.editar' : 'efetivo.criar',
          reg ? { id: reg.id, versao: reg.versao, campos } : { campos }, { escrita: true, idEnvio: idEnvio[assinatura] });
        d.close(); avisar('Registro salvo.'); await carregar();
      }, salvar);
    });
  }

  function status(reg) {
    const ativar = reg.status !== 'ATIVO';
    const motivo = el('textarea', { rows: 3, maxlength: 300 });
    const ok = el('button', { type: 'button', class: ativar ? '' : 'perigo' }, ativar ? 'Confirmar ativação' : 'Confirmar desativação');
    const d = modal((ativar ? 'Ativar ' : 'Desativar ') + reg.campos.NOME, el('div', {},
      el('p', {}, 'O total cadastrado da missão será alterado. O histórico é preservado.'),
      el('label', {}, 'Motivo', motivo)), ok);
    ok.addEventListener('click', () => executar(async () => {
      await API.chamar('efetivo.alterarStatus', { id: reg.id, ativo: ativar, confirmar: true, motivo: motivo.value }, { escrita: true });
      d.close(); avisar('Status alterado.'); await carregar();
    }, ok));
  }

  function exportar(formato, todos, botao) {
    executar(async () => {
      const r = await API.chamar('efetivo.exportar', { formato, todos, filtros: filtrosAplicados });
      if (formato === 'XLSX') await carregarScript('exceljs_min.js');
      await PLANILHA.exportar(r, formato);
      avisar(r.linhas.length + ' registro(s) exportado(s).' + (r.dadosMascarados ? ' CPF, telefone e CNH saíram mascarados.' : ''));
    }, botao);
  }

  // Pede já, em paralelo com a moldura da página, a 1ª página da lista (carregar() recebe a resposta em andamento).
  API.pre('efetivo.listar', { filtros: {}, pagina: 1 });

  iniciarPagina('efetivo.html', async c => {
    ctx = c;
    const f = $('#filtros');
    $('#selects').replaceChildren(...FILTROS.map(n => el('label', {}, ROTULOS[n], el('select', { name: n }, el('option', { value: '' }, 'Todos')))));
    // Nova pesquisa limpa a seleção (evita apagar/mover alguém que não está mais na tela).
    f.addEventListener('submit', ev => { ev.preventDefault(); filtrosAplicados = lerFiltros(); pagina = 1; selecionados.clear(); executar(carregar); });
    f.addEventListener('reset', () => setTimeout(() => { filtrosAplicados = {}; pagina = 1; selecionados.clear(); executar(carregar); }));
    $('#novo').hidden = !(c.ativa && c.pode('efetivo.editar'));
    $('#novo').addEventListener('click', () => formulario(null));
    $('#exportacao').hidden = !c.pode('efetivo.exportar');
    $('#exportacao').querySelectorAll('button').forEach(b => b.addEventListener('click',
      () => exportar(b.dataset.formato, b.dataset.todos === '1', b)));
    await carregar();
  });
})();
