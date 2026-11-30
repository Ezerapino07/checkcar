// ============================================================
// Envío de emails transaccionales.
// Proveedores: Resend (API HTTP, recomendado: funciona en planes que bloquean SMTP)
// o cualquier SMTP. Sin proveedor (solo en desarrollo) el email se imprime en consola.
// ============================================================
const { config } = require('../config');

let smtpTransport = null;
function getSmtp() {
  if (!smtpTransport) {
    const nodemailer = require('nodemailer');
    const s = config.email.smtp;
    smtpTransport = nodemailer.createTransport({
      host: s.host, port: s.port, secure: s.secure,
      auth: s.user ? { user: s.user, pass: s.pass } : undefined,
    });
  }
  return smtpTransport;
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function layout({ title, intro, buttonText, buttonUrl, outro }) {
  const app = esc(config.appName);
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;background:#f4f6f8;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#1f2937">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e5e7eb">
<tr><td style="background:#0f172a;padding:22px 28px;color:#fff;font-size:18px;font-weight:700;letter-spacing:-.2px">${app}</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 12px;font-size:20px;color:#0f172a">${esc(title)}</h1>
<p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#374151">${intro}</p>
<p style="margin:0 0 22px"><a href="${esc(buttonUrl)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:9px">${esc(buttonText)}</a></p>
<p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#6b7280">${outro}</p>
<p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#9ca3af;word-break:break-all">Si el botón no funciona, copiá este enlace en tu navegador:<br>${esc(buttonUrl)}</p>
</td></tr></table>
<p style="font-size:11px;color:#9ca3af;margin:16px 0 0">Este es un mensaje automático de ${app}. No respondas a este email.</p>
</td></tr></table></body></html>`;
}

async function send({ to, subject, html, text }) {
  if (config.email.resendApiKey) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.email.resendApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: config.email.from, to: [to], subject, html, text,
        ...(config.email.replyTo ? { reply_to: config.email.replyTo } : {}),
      }),
    });
    if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return;
  }
  if (config.email.smtp) {
    await getSmtp().sendMail({ from: config.email.from, to, subject, html, text, replyTo: config.email.replyTo || undefined });
    return;
  }
  // Desarrollo sin proveedor: mostrar el contenido para poder probar los flujos
  console.log(`\n📧 [EMAIL simulado] Para: ${to}\n   Asunto: ${subject}\n   ${text}\n`);
}

const link = (path, token) => `${config.appUrl}${path}?token=${encodeURIComponent(token)}`;

const templates = {
  verify: ({ nombre, token }) => {
    const url = link('/verificar-email', token);
    return {
      subject: `Confirmá tu email en ${config.appName}`,
      text: `Hola ${nombre}, confirmá tu email entrando a: ${url} (el enlace vence en 48 horas).`,
      html: layout({
        title: 'Confirmá tu email',
        intro: `Hola ${esc(nombre)}, gracias por registrarte. Para activar tu cuenta confirmá que este email es tuyo.`,
        buttonText: 'Confirmar email', buttonUrl: url,
        outro: 'El enlace vence en 48 horas. Si no creaste una cuenta, ignorá este mensaje.',
      }),
    };
  },
  reset: ({ nombre, token }) => {
    const url = link('/restablecer-contrasena', token);
    return {
      subject: `Restablecé tu contraseña de ${config.appName}`,
      text: `Hola ${nombre}, para elegir una nueva contraseña entrá a: ${url} (vence en 1 hora).`,
      html: layout({
        title: 'Restablecer contraseña',
        intro: `Hola ${esc(nombre)}, recibimos un pedido para restablecer la contraseña de tu cuenta.`,
        buttonText: 'Elegir nueva contraseña', buttonUrl: url,
        outro: 'El enlace vence en 1 hora y solo se puede usar una vez. Si no lo pediste, ignorá este email: tu contraseña no cambia.',
      }),
    };
  },
  invite: ({ nombre, token, invitadoPor, concesionario }) => {
    const url = link('/aceptar-invitacion', token);
    return {
      subject: `${invitadoPor} te invitó a ${concesionario} en ${config.appName}`,
      text: `Hola ${nombre}, ${invitadoPor} te invitó a ${concesionario}. Activá tu cuenta en: ${url} (vence en 7 días).`,
      html: layout({
        title: `Te invitaron a ${concesionario}`,
        intro: `Hola ${esc(nombre)}, <b>${esc(invitadoPor)}</b> te dio acceso al sistema de <b>${esc(concesionario)}</b>. Elegí tu contraseña para empezar.`,
        buttonText: 'Activar mi cuenta', buttonUrl: url,
        outro: 'La invitación vence en 7 días. Si no esperabas este email, ignoralo.',
      }),
    };
  },
  passwordChanged: ({ nombre }) => ({
    subject: `Tu contraseña de ${config.appName} cambió`,
    text: `Hola ${nombre}, la contraseña de tu cuenta se cambió. Si no fuiste vos, restablecela de inmediato desde ${config.appUrl}/olvide-contrasena.`,
    html: layout({
      title: 'Tu contraseña cambió',
      intro: `Hola ${esc(nombre)}, te avisamos que la contraseña de tu cuenta se cambió recién y se cerraron las sesiones abiertas.`,
      buttonText: 'No fui yo: restablecer', buttonUrl: `${config.appUrl}/olvide-contrasena`,
      outro: 'Si fuiste vos, no tenés que hacer nada.',
    }),
  }),
};

async function sendTemplate(name, to, data) {
  const t = templates[name](data);
  await send({ to, ...t });
}

module.exports = { sendTemplate, link };
