// ============================================================
// Claude (Anthropic) — helper único para todas las funciones de IA
// Requiere ANTHROPIC_API_KEY en el entorno.
// ============================================================
const Anthropic = require('@anthropic-ai/sdk').default;

const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';
const HOURLY_LIMIT = parseInt(process.env.AI_HOURLY_LIMIT || '60', 10);

let client = null;
function getClient() {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new AIError('Las funciones de IA no están configuradas en el servidor (falta ANTHROPIC_API_KEY).', 503);
  }
  if (!client) client = new Anthropic();
  return client;
}

class AIError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

function isConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

// Límite simple por concesionario para que un uso descontrolado no dispare el costo.
const usage = new Map(); // tenantId -> { windowStart, count }
function checkRateLimit(tenantId) {
  const now = Date.now();
  const u = usage.get(tenantId);
  if (!u || now - u.windowStart > 3600_000) {
    usage.set(tenantId, { windowStart: now, count: 1 });
    return;
  }
  if (u.count >= HOURLY_LIMIT) {
    throw new AIError(`Se alcanzó el límite de ${HOURLY_LIMIT} consultas de IA por hora. Probá más tarde.`, 429);
  }
  u.count++;
}

/**
 * Llama a Claude y devuelve el texto (o el objeto JSON si se pasa `schema`).
 * @param {object} opts
 * @param {string|Array} opts.system
 * @param {Array} opts.messages  Anthropic MessageParam[]
 * @param {object} [opts.schema] JSON Schema para salida estructurada
 * @param {'low'|'medium'|'high'} [opts.effort]
 * @param {number} [opts.maxTokens]
 */
async function ask({ tenantId, system, messages, schema, effort = 'low', maxTokens = 16000 }) {
  const anthropic = getClient();
  checkRateLimit(tenantId);

  const outputConfig = { effort };
  if (schema) outputConfig.format = { type: 'json_schema', schema };

  let response;
  try {
    response = await anthropic.beta.messages.create({
      model: MODEL,
      max_tokens: maxTokens,
      // Si el modelo rechaza un pedido por sus filtros de seguridad, la API lo reintenta en otro modelo
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system,
      messages,
      output_config: outputConfig,
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) {
      throw new AIError('La clave de Anthropic del servidor es inválida.', 503);
    }
    if (err instanceof Anthropic.RateLimitError) {
      throw new AIError('El servicio de IA está saturado. Probá en unos segundos.', 429);
    }
    if (err instanceof Anthropic.BadRequestError) {
      console.error('Claude 400:', err.message);
      throw new AIError('La IA no pudo procesar el pedido (datos o archivo no válidos).', 400);
    }
    if (err instanceof Anthropic.APIError) {
      console.error(`Claude ${err.status}:`, err.message);
      throw new AIError('Error del servicio de IA. Probá de nuevo.', 502);
    }
    throw err;
  }

  if (response.stop_reason === 'refusal') {
    throw new AIError('La IA no puede responder ese pedido.', 422);
  }
  if (response.stop_reason === 'max_tokens') {
    throw new AIError('La respuesta de la IA quedó incompleta. Probá con un pedido más acotado.', 502);
  }

  const text = response.content
    .filter(b => b.type === 'text')
    .map(b => b.text)
    .join('');

  if (!schema) return text;
  try {
    return JSON.parse(text);
  } catch {
    throw new AIError('La IA devolvió una respuesta con formato inválido. Probá de nuevo.', 502);
  }
}

module.exports = { ask, AIError, isConfigured, MODEL };
