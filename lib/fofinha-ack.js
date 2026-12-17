// Feedback imediato no Direct apenas para a @chatfofinha.
//
// Desligado por padrão: só responde quando a Vercel tiver
// CLIENTE_X_INSTAGRAM_FOFINHA_ACK=true. Publicar este código, sozinho,
// não ativa nenhuma resposta automática.
//
// A Meta pode identificar a mesma conta por mais de um ID: o ID do
// perfil e o ID de interoperabilidade de mensagens. O teste real de
// 17/12/2026 (10:46 BRT) chegou ao webhook, mas não casou com o filtro
// que só aceitava o ID do perfil, então aceitamos os dois IDs conhecidos
// da @chatfofinha. CLIENTE_X_INSTAGRAM_FOFINHA_SENDER_ID pode trocar a
// lista sem novo deploy (um ID ou vários separados por vírgula).

export const FOFINHA_ACK_TEXT =
  'Recebi teu pedido ✨ Já caiu aqui pro Muse, que vai verificar na base dele e te trazer o resultado.';

export const FOFINHA_DEFAULT_SENDER_ID = '17841480697709684';
export const FOFINHA_INTEROP_SENDER_ID = '17845747473689924';
export const FOFINHA_DEFAULT_SENDER_IDS = [
  FOFINHA_DEFAULT_SENDER_ID,
  FOFINHA_INTEROP_SENDER_ID
];

export function fofinhaAckEnabled(env = process.env) {
  return env.CLIENTE_X_INSTAGRAM_FOFINHA_ACK === 'true';
}

export function fofinhaSenderIds(env = process.env) {
  const override = String(env.CLIENTE_X_INSTAGRAM_FOFINHA_SENDER_ID || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return override.length ? override : [...FOFINHA_DEFAULT_SENDER_IDS];
}

export function fofinhaSenderId(env = process.env) {
  return fofinhaSenderIds(env)[0];
}

// Aceita texto ou anexo (ex.: áudio), para nenhuma pergunta ficar sem
// feedback. Ignora eco da própria conta, mensagem apagada, remetente
// diferente da @chatfofinha e evento fora da janela de 24h da Meta.
export function fofinhaAckEvent(event, accountId, env = process.env, now = Date.now()) {
  const sender = String(event?.sender?.id || '');
  const recipient = String(event?.recipient?.id || '');
  const message = event?.message || {};
  const id = String(message.mid || '');
  const timestamp = Number(event?.timestamp);
  const hasText = typeof message.text === 'string' && message.text.trim().length > 0;
  const hasAttachment = Array.isArray(message.attachments) && message.attachments.length > 0;
  if (!sender || !fofinhaSenderIds(env).includes(sender) || !accountId || sender === String(accountId) ||
      recipient !== String(accountId) || !id || message.is_echo || message.is_deleted ||
      (!hasText && !hasAttachment) || !Number.isFinite(timestamp) ||
      timestamp > now + 60_000 || now - timestamp >= 24 * 60 * 60 * 1000) return null;
  return { id, sender, timestamp };
}
