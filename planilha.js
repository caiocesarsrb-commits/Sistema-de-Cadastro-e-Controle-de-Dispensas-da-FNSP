// Leitura e escrita de .xlsx (ExcelJS) e .csv no navegador.
(function () {
  'use strict';
  const MAX_BYTES = 8 * 1024 * 1024;

  function lerCSV(texto) {
    texto = texto.replace(/^﻿/, '');
    const primeira = texto.split(/\r?\n/, 1)[0];
    const sep = [';', ',', '\t'].map(s => [s, primeira.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const linhas = []; let linha = [], campo = '', aspas = false;
    for (let i = 0; i < texto.length; i++) {
      const c = texto[i];
      if (aspas) {
        if (c === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else aspas = false; }
        else campo += c;
      } else if (c === '"' && campo === '') aspas = true;
      else if (c === sep) { linha.push(campo); campo = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && texto[i + 1] === '\n') i++;
        linha.push(campo); linhas.push(linha); linha = []; campo = '';
      } else campo += c;
    }
    if (aspas) throw new Error('CSV inválido: há aspas sem fechamento.');
    if (campo !== '' || linha.length) { linha.push(campo); linhas.push(linha); }
    return linhas;
  }

  function textoCelula(v) {
    if (v === null || v === undefined) return '';
    if (v instanceof Date) {                       // ExcelJS entrega datas em UTC
      const p = n => String(n).padStart(2, '0');
      return p(v.getUTCDate()) + '/' + p(v.getUTCMonth() + 1) + '/' + v.getUTCFullYear();
    }
    if (typeof v === 'object') {
      if (v.richText) return v.richText.map(t => t.text).join('');
      if ('result' in v) return textoCelula(v.result);
      if ('text' in v) return textoCelula(v.text);
      return '';
    }
    return String(v);
  }

  /** Número com formato "00000" no Excel mantém os zeros à esquerda. */
  function valorFormatado(celula) {
    const v = celula.value, f = celula.numFmt || '';
    if (typeof v === 'number' && /^0+$/.test(f)) return String(v).padStart(f.length, '0');
    return textoCelula(v);
  }

  async function lerXLSX(buffer) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const ws = wb.worksheets[0];
    if (!ws) throw new Error('O arquivo não tem planilhas.');
    const linhas = [];
    for (let r = 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r), l = [];
      for (let c = 1; c <= ws.columnCount; c++) l.push(valorFormatado(row.getCell(c)));
      linhas.push(l);
    }
    return linhas;
  }

  /** File → {origem, cabecalhos, linhas} */
  async function lerArquivo(arquivo) {
    if (arquivo.size > MAX_BYTES) throw new Error('Arquivo maior que 8 MB.');
    const nome = arquivo.name.toLowerCase();
    const buffer = await arquivo.arrayBuffer();
    let linhas;
    if (nome.endsWith('.xlsx')) linhas = await lerXLSX(buffer);
    else if (nome.endsWith('.csv')) {
      let texto;
      try { texto = new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
      catch (e) { texto = new TextDecoder('windows-1252').decode(buffer); }
      linhas = lerCSV(texto);
    } else throw new Error('Use um arquivo .xlsx ou .csv.');
    while (linhas.length && linhas[linhas.length - 1].every(v => v.trim() === '')) linhas.pop();
    if (linhas.length < 2) throw new Error('O arquivo precisa ter cabeçalho e ao menos uma linha.');
    const cabecalhos = linhas.shift();
    const n = cabecalhos.length;
    return { origem: arquivo.name, cabecalhos, linhas: linhas.map(l => Array.from({ length: n }, (_, i) => l[i] || '')) };
  }

  function gerarCSV(cabecalhos, linhas) {
    const celula = v => {
      let s = String(v == null ? '' : v);
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;      // impede execução de fórmula ao abrir
      return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return '﻿' + [cabecalhos, ...linhas].map(l => l.map(celula).join(';')).join('\r\n') + '\r\n';
  }

  async function gerarXLSX(cabecalhos, linhas) {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('EFETIVO', { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.addRow(cabecalhos); linhas.forEach(l => ws.addRow(l));
    ws.columns.forEach(c => { c.width = 20; c.numFmt = '@'; });
    ws.getRow(1).font = { bold: true };
    return wb.xlsx.writeBuffer();
  }

  function baixar(nome, conteudo, tipo) {
    const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    const a = document.createElement('a'); a.href = url; a.download = nome;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  async function exportar(r, formato) {
    if (formato === 'CSV') baixar(r.nomeArquivo, gerarCSV(r.cabecalhos, r.linhas), 'text/csv;charset=utf-8');
    else baixar(r.nomeArquivo, await gerarXLSX(r.cabecalhos, r.linhas),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }

  window.PLANILHA = { lerArquivo, lerCSV, gerarCSV, gerarXLSX, exportar };
})();
