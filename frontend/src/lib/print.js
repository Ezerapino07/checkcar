import { escapeHtml as e } from './format';

// ============================================================
// Documentos imprimibles / PDF con la marca del concesionario.
// Todo el contenido variable se escapa: un texto cargado por un
// usuario nunca puede ejecutar código en la ventana de impresión.
// ============================================================
export function printDocument({ tenant, title, subtitle, body, landscape = false, accent = '#2563eb' }) {
  const fecha = new Date().toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const logo = tenant?.logo && /^data:image\/(png|jpe?g|webp);base64,/.test(tenant.logo)
    ? `<img src="${tenant.logo}" alt="" style="height:52px;max-width:160px;object-fit:contain">` : '';
  const contacto = [tenant?.direccion, tenant?.telefono, tenant?.email].filter(Boolean).map(e).join(' · ');
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${e(title)} — ${e(tenant?.nombre || 'CheckCar')}</title>
<style>
@page{size:${landscape ? 'A4 landscape' : 'A4'};margin:14mm}
*{box-sizing:border-box}body{font-family:Inter,Helvetica,Arial,sans-serif;color:#0f172a;margin:0;font-size:12px}
.hdr{display:flex;justify-content:space-between;align-items:center;gap:16px;padding-bottom:14px;border-bottom:3px solid ${accent};margin-bottom:18px}
.brand{display:flex;align-items:center;gap:14px}.name{font-size:20px;font-weight:800;letter-spacing:-.02em}
.contact{font-size:10px;color:#64748b;margin-top:2px}.meta{text-align:right;font-size:11px;color:#64748b}
h1{font-size:16px;margin:0 0 2px}h2{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#64748b;margin:18px 0 6px;border-bottom:1px solid #e2e8f0;padding-bottom:4px}
.sub{color:#64748b;font-size:11px;margin-bottom:14px}
table{width:100%;border-collapse:collapse}th{background:${accent};color:#fff;text-align:left;font-size:9.5px;text-transform:uppercase;letter-spacing:.04em;padding:7px 8px}
td{padding:7px 8px;border-bottom:1px solid #e2e8f0;font-size:11px}tr:nth-child(even) td{background:#f8fafc}
td.r,th.r{text-align:right}.kv td:first-child{color:#64748b;width:55%}.kv td:last-child{text-align:right;font-weight:600}
.big td{font-size:15px;font-weight:800;background:#eff6ff!important;color:${accent}}.total td{background:#0f172a!important;color:#fff!important;font-weight:700;font-size:13px}
.pos{color:#15803d;font-weight:700}.neg{color:#b91c1c;font-weight:700}
.note{margin-top:20px;font-size:9.5px;color:#94a3b8;line-height:1.6;border-top:1px solid #e2e8f0;padding-top:8px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:18px}
</style></head><body>
<div class="hdr"><div class="brand">${logo}<div><div class="name">${e(tenant?.nombre || 'CheckCar')}</div>${contacto ? `<div class="contact">${contacto}</div>` : ''}</div></div>
<div class="meta"><b>${e(title)}</b><br>${fecha}</div></div>
${subtitle ? `<div class="sub">${e(subtitle)}</div>` : ''}
${body}
</body></html>`;

  // Se imprime desde un iframe oculto: no depende de ventanas emergentes bloqueadas
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  doc.open();
  doc.write(html);
  doc.close();
  const go = () => {
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    setTimeout(() => iframe.remove(), 60000);
  };
  const imgs = Array.from(doc.images);
  if (!imgs.length) setTimeout(go, 150);
  else Promise.all(imgs.map(i => (i.complete ? null : new Promise(r => { i.onload = i.onerror = r; })))).then(() => setTimeout(go, 100));
}

export const td = (v, cls = '') => `<td${cls ? ` class="${cls}"` : ''}>${e(v)}</td>`;
export const th = (v, cls = '') => `<th${cls ? ` class="${cls}"` : ''}>${e(v)}</th>`;
export const table = (headers, rows) => `<table><thead><tr>${headers.join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
