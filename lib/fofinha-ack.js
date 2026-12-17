// Feedback imediato no Direct apenas para a @chatfofinha.
//
// Desligado por padrão: só responde quando a Vercel tiver
// CLIENTE_X_INSTAGRAM_FOFINHA_ACK=true. Publicar este código, sozinho,
// não ativa nenhuma resposta automática.
//
// O remetente pode ser trocado sem novo deploy com
// CLIENTE_X_INSTAGRAM_FOFINHA_SENDER_ID, caso o ID que a Meta manda no
// webhook (sender.id) seja diferente do ID conhecido do perfil.

export const FOFINHA_ACK_TEXT =
  'Recebi teu pedido ✨ Já caiu aqui pro Muse, que vai verificar na base dele e te trazer o resultado.';

export const FOFINHA_DEFAULT_SENDER_ID = '17841480697709684';

export function fofinhaAckEnabled(env = process.env) {
  return env.CLIENTE_X_INSTAGRAM_FOFINHA_ACK === 'true';
}

export function fofinhaSenderId(env = process.env) {
  return String(env.CLIENTE_X_INSTAGRAM_FOFINHA_SENDER_ID || FOFINHA_DEFAULT_SENDER_ID).trim();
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
  if (!sender || sender !== fofinhaSenderId(env) || !accountId || sender === String(accountId) ||
      recipient !== String(accountId) || !id || message.is_echo || message.is_deleted ||
      (!hasText && !hasAttachment) || !Number.isFinite(timestamp) ||
      timestamp > now + 60_000 || now - timestamp >= 24 * 60 * 60 * 1000) return null;
  return { id, sender, timestamp };
}
