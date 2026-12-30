(function () {
  'use strict';
  const { $, el, ROTULOS, CAMPOS, exibir, avisar, executar, iniciarPagina, carregarScript } = APP;
  let arquivo = null, pacote = null, idEnvio = '';

  // Excel 97-2003 (.xls): lido com SheetJS (xlsx.full.min.js). Datas viram dd/mm/aaaa
  // e demais células usam o texto exibido no Excel (preserva zeros à esquerda).
  function lerXls(buffer, nome) {
    const wb = XLSX.read(new Uint8Array(buffer), { type: 'array', cellNF: true });   // cellNF: necessário para reconhecer datas
    const aba = wb.Sheets[wb.SheetNames[0]];
    if (!aba || !aba['!ref']) throw new Error('A planilha está vazia.');
    const r = XLSX.utils.decode_range(aba['!ref']);
    const dois = n => String(n).padStart(2, '0');
    const texto = c => {
      if (!c || c.v == null) return '';
      if (c.t === 'n' && c.z && XLSX.SSF.is_date(c.z)) {
        const d = XLSX.SSF.parse_date_code(c.v);
        return d ? `${dois(d.d)}/${dois(d.m)}/${d.y}` : String(c.v);
      }
      if (c.t === 'b') return c.v ? 'SIM' : 'NÃO';
      if (c.t === 'e') return '';
      return String(c.w != null ? c.w : c.v).trim();
    };
    const linhas = [];
    for (let l = r.s.r; l <= r.e.r; l++) {
      const linha = [];
      for (let k = r.s.c; k <= r.e.c; k++) linha.push(texto(aba[XLSX.utils.encode_cell({ r: l, c: k })]));
      linhas.push(linha);
    }
    while (linhas.length && linhas[linhas.length - 1].every(v => v === '')) linhas.pop();
    let ultima = -1;
    linhas.forEach(l => l.forEach((v, i) => { if (v !== '' && i > ultima) ultima = i; }));
    if (linhas.length < 2 || ultima < 0) throw new Error('A planilha precisa ter cabeçalho e ao menos uma linha.');
    const cortadas = linhas.map(l => l.slice(0, ultima + 1));
    return { origem: nome + ' / ' + wb.SheetNames[0], cabecalhos: cortadas[0], linhas: cortadas.slice(1) };
  }

  function limparResultado() { pacote = null; $('#analise').replaceChildren(); }

  async function receber(dados) {
    arquivo = dados; limparResultado();
    const r = await API.chamar('efetivo.importar.mapear', { cabecalhos: dados.cabecalhos });
    const selects = dados.cabecalhos.map((h, i) => {
      const s = el('select', { onchange: limparResultado }, el('option', { value: '' }, '— não importar —'),
        r.campos.map(c => el('option', { value: c }, ROTULOS[c])));
      s.value = r.mapeamento[i];
      return s;
    });
    const vazios = el('input', { type: 'checkbox', onchange: limparResultado });
    const botao = el('button', {}, 'Analisar');
    botao.addEventListener('click', () => executar(() => analisar(selects.map(s => s.value), vazios.checked), botao));
    $('#mapeamento').replaceChildren(
      el('h2', {}, '2. Conferir as colunas'),
      el('p', {}, `${dados.origem}: ${dados.linhas.length} linha(s).`),
      r.avisos.map(a => el('p', { class: 'alerta' }, a)),
      el('div', { class: 'grade' }, dados.cabecalhos.map((h, i) =>
        el('label', {}, `Coluna ${i + 1}: ${h || '(sem título)'}`, selects[i]))),
      el('label', { class: 'linha' }, vazios, ' Células vazias apagam o valor já cadastrado'),
      botao);
  }

  async function analisar(mapeamento, substituirVazios) {
    const novo = { cabecalhos: arquivo.cabecalhos, linhas: arquivo.linhas, mapeamento, substituirVazios, origem: arquivo.origem };
    const r = await API.chamar('efetivo.importar.analisar', novo, { escrita: true });
    pacote = novo; idEnvio = API.novoIdEnvio();
    const escolhas = [];
    const comDiferenca = r.duplicados.filter(d => d.diferencas.length);
    const cartoes = comDiferenca.map(d => {
      const caixa = el('input', { type: 'checkbox' });
      escolhas.push({ cim: d.cim, assinatura: d.assinatura, caixa });
      return el('div', { class: 'duplicado' },
        el('h3', {}, `Linha ${d.linha} · CIM ${d.cim} · ${d.atual.NOME} (${d.status})`),
        el('div', { class: 'rolagem' }, el('table', {},
          el('thead', {}, el('tr', {}, el('th', {}, 'Campo'), el('th', {}, 'Cadastrado'), el('th', {}, 'Recebido'))),
          el('tbody', {}, CAMPOS.filter(c => c in d.recebido).map(c =>
            el('tr', { class: d.diferencas.includes(c) ? 'difere' : '' },
              el('th', {}, ROTULOS[c] + (d.diferencas.includes(c) ? ' (muda)' : '')),
              el('td', {}, exibir(c, d.atual[c])), el('td', {}, exibir(c, d.recebido[c]))))))),
        el('label', { class: 'linha' }, caixa, ' Atualizar este registro'));
    });
    const confirmar = el('button', {}, 'Confirmar importação');
    confirmar.addEventListener('click', () => gravar(escolhas, r.resumo.novos, confirmar));
    const s = r.resumo;
    $('#analise').replaceChildren(
      el('h2', {}, '3. Revisar e confirmar'),
      el('p', {}, `Analisados: ${s.analisados} · Novos: ${s.novos} · Já cadastrados com diferenças: ${s.existentesComDiferenca} · ` +
        `Sem diferenças: ${s.existentesSemDiferenca} · Rejeitados: ${s.rejeitados}`),
      r.avisos.length ? el('details', {}, el('summary', {}, `${r.avisos.length} aviso(s)`), el('ul', {}, r.avisos.map(a => el('li', {}, a)))) : '',
      listaRejeitados(r.rejeitados),
      comDiferenca.length ? el('div', {},
        el('p', { class: 'alerta' }, 'Registros já existentes só são alterados se você marcar "Atualizar".'),
        el('button', { class: 'secundario', onclick: () => escolhas.forEach(e => { e.caixa.checked = true; }) }, 'Marcar todos'), ' ',
        el('button', { class: 'secundario', onclick: () => escolhas.forEach(e => { e.caixa.checked = false; }) }, 'Desmarcar todos'),
        cartoes) : '',
      confirmar);
  }

  function listaRejeitados(lista) {
    if (!lista.length) return '';
    return el('div', {}, el('h3', {}, 'Rejeitados'), el('div', { class: 'rolagem' }, el('table', {},
      el('thead', {}, el('tr', {}, ['Linha', 'CIM', 'Nome', 'Motivos'].map(t => el('th', {}, t)))),
      el('tbody', {}, lista.map(x => el('tr', {}, el('td', {}, x.linha), el('td', {}, x.cim), el('td', {}, x.nome),
        el('td', {}, x.motivos.join(' ')))))))) ;
  }

  function gravar(escolhas, novos, botao) {
    if (!pacote) return;
    const marcados = escolhas.filter(e => e.caixa.checked);
    if (!confirm(`Importar ${novos} novo(s) e atualizar ${marcados.length} registro(s)?`)) return;
    const decisoes = {};
    marcados.forEach(e => { decisoes[e.cim] = { acao: 'ATUALIZAR', assinatura: e.assinatura }; });
    executar(async () => {
      const r = await API.chamar('efetivo.importar.confirmar', Object.assign({ confirmar: true, decisoes }, pacote),
        { escrita: true, idEnvio });
      const t = r.relatorio;
      avisar('Importação concluída.');
      $('#mapeamento').replaceChildren(); $('#arquivo').value = '';
      $('#analise').replaceChildren(
        el('h2', {}, 'Relatório da importação'),
        el('div', { class: 'cards' }, [['Analisados', t.analisados], ['Importados', t.importados], ['Atualizados', t.atualizados],
          ['Ignorados', t.ignorados], ['Rejeitados', t.rejeitados]].map(([n, v]) =>
          el('div', { class: 'card' }, el('span', {}, n), el('strong', {}, v)))),
        listaRejeitados(r.rejeitados),
        r.ignorados.length ? el('details', {}, el('summary', {}, 'Ignorados'),
          el('ul', {}, r.ignorados.map(x => el('li', {}, `Linha ${x.linha} · CIM ${x.cim}: ${x.motivo}`)))) : '');
    }, botao);
  }

  iniciarPagina('importacao.html', async c => {
    if (!c.ativa || !c.pode('efetivo.importar')) { avisar('Importação indisponível: missão encerrada ou sem permissão.', 'erro'); return; }
    $('#origem').hidden = false;
    $('#arquivo').addEventListener('change', ev => {
      const f = ev.target.files[0];
      if (f) executar(async () => { $('#mapeamento').replaceChildren(); limparResultado(); if (/\.xls$/i.test(f.name)) { await carregarScript('xlsx.full.min.js'); await receber(lerXls(await f.arrayBuffer(), f.name)); return; } if (/\.xlsx$/i.test(f.name)) await carregarScript('exceljs_min.js'); await receber(await PLANILHA.lerArquivo(f)); });
    });
    $('#google').addEventListener('submit', ev => {
      ev.preventDefault();
      executar(async () => {
        $('#mapeamento').replaceChildren(); limparResultado();
        await receber(await API.chamar('efetivo.importar.lerPlanilhaGoogle',
          { url: ev.target.url.value, aba: ev.target.aba.value }, { escrita: true }));
      }, ev.target.querySelector('button'));
    });
  });
})();
