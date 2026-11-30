// Exporta a CSV compatible con Excel (separador ; y BOM UTF-8 para acentos)
export function exportCsv(rows, columns, filename) {
  const esc = v => {
    let s = v === null || v === undefined ? '' : String(v);
    // Evita inyección de fórmulas al abrir el archivo en Excel
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const lines = [columns.map(c => esc(c.label)).join(';')];
  for (const row of rows) lines.push(columns.map(c => esc(typeof c.get === 'function' ? c.get(row) : row[c.key])).join(';'));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
