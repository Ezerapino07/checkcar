import { Fragment, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { Button, Card, PageHeader } from '../components/ui';
import { I } from '../components/icons';

// Markdown mínimo y seguro (sin HTML): negritas, listas, títulos y tablas
function Markdown({ text }) {
  const inline = t => t.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>));
  const lines = text.split('\n');
  const out = [];
  for (let i = 0; i < lines.length;) {
    const l = lines[i];
    if (/^\s*\|/.test(l)) {
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) {
        if (!/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
        i++;
      }
      out.push(<div key={out.length} style={{ overflowX: 'auto' }}><table><tbody>{rows.map((r, ri) => <tr key={ri}>{r.map((c, ci) => (ri === 0 ? <th key={ci}>{inline(c)}</th> : <td key={ci}>{inline(c)}</td>))}</tr>)}</tbody></table></div>);
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      const items = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, '')); i++; }
      out.push(<ul key={out.length} style={{ margin: '4px 0', paddingLeft: 18 }}>{items.map((it, k) => <li key={k}>{inline(it)}</li>)}</ul>);
      continue;
    }
    if (/^#{1,4}\s/.test(l)) out.push(<div key={out.length} className="bold mt-2">{inline(l.replace(/^#+\s/, ''))}</div>);
    else if (l.trim()) out.push(<p key={out.length} style={{ margin: '2px 0' }}>{inline(l)}</p>);
    i++;
  }
  return <>{out}</>;
}

const SUGERENCIAS = [
  '¿Qué autos llevan más de 45 días en stock?',
  '¿Cuánto ganamos este mes y cómo viene contra el anterior?',
  '¿Qué modelos se venden más rápido?',
  '¿Qué vehículos tienen el margen más bajo?',
];

export default function Assistant() {
  const [msgs, setMsgs] = useState([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [msgs, loading]);

  const send = async text => {
    const t = (text ?? q).trim();
    if (!t || loading) return;
    const next = [...msgs, { role: 'user', content: t }];
    setMsgs(next); setQ(''); setLoading(true);
    try {
      const { reply } = await api.post('/ai/assistant', { messages: next.filter(m => !m.error).map(({ role, content }) => ({ role, content })) });
      setMsgs([...next, { role: 'assistant', content: reply }]);
    } catch (e) {
      setMsgs([...next, { role: 'assistant', content: e.message, error: true }]);
    }
    setLoading(false);
  };

  return (
    <>
      <PageHeader title="Asistente IA" subtitle="Preguntá sobre tu stock, ventas y clientes. Responde con los datos reales del sistema."
        actions={msgs.length > 0 && <Button onClick={() => setMsgs([])} icon={<I.Refresh size={16} />}>Nueva conversación</Button>} />
      <Card className="chat" bodyClassName={null}>
        <div className="chat-log" aria-live="polite">
          {msgs.length === 0 && (
            <div className="center" style={{ margin: 'auto', maxWidth: 520 }}>
              <div className="empty-icon tone-purple"><I.Sparkles /></div>
              <div className="bold mb-2">¿En qué te ayudo hoy?</div>
              <div className="row wrap" style={{ justifyContent: 'center' }}>
                {SUGERENCIAS.map(s => <button key={s} className="chip" onClick={() => send(s)}>{s}</button>)}
              </div>
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={`msg ${m.role === 'user' ? 'msg-user' : 'msg-ai'}${m.error ? ' msg-error' : ''}`}>
              {m.role === 'user' ? m.content : <Markdown text={m.content} />}
            </div>
          ))}
          {loading && <div className="msg msg-ai row"><span className="spinner" /> Analizando tus datos…</div>}
          <div ref={endRef} />
        </div>
        <form className="chat-input" onSubmit={e => { e.preventDefault(); send(); }}>
          <textarea className="textarea grow" rows={1} style={{ minHeight: 42, resize: 'none' }} value={q} maxLength={4000}
            onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder="Escribí tu pregunta… (Enter para enviar, Shift+Enter para salto de línea)" aria-label="Pregunta" />
          <Button type="submit" variant="primary" disabled={!q.trim() || loading} icon={<I.Send size={16} />}>Enviar</Button>
        </form>
      </Card>
      <p className="tiny faint mt-2">Las respuestas se generan con IA y pueden contener errores. Verificá los datos importantes.</p>
    </>
  );
}
