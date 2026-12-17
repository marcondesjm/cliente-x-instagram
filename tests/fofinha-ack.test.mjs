import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FOFINHA_ACK_TEXT,
  FOFINHA_DEFAULT_SENDER_ID,
  FOFINHA_INTEROP_SENDER_ID,
  fofinhaAckEnabled,
  fofinhaAckEvent,
  fofinhaSenderId
} from '../lib/fofinha-ack.js';

const ACCOUNT_ID = '17841404470203300';
const NOW = Date.parse('2026-12-17T13:30:00.000Z');

function event(overrides = {}) {
  return {
    sender: { id: FOFINHA_DEFAULT_SENDER_ID },
    recipient: { id: ACCOUNT_ID },
    timestamp: NOW - 1000,
    message: { mid: 'mid.1', text: 'Me diz quais sites meus tens aí pra alterar' },
    ...overrides
  };
}

test('ack is off by default and only on with explicit true', () => {
  assert.equal(fofinhaAckEnabled({}), false);
  assert.equal(fofinhaAckEnabled({ CLIENTE_X_INSTAGRAM_FOFINHA_ACK: 'false' }), false);
  assert.equal(fofinhaAckEnabled({ CLIENTE_X_INSTAGRAM_FOFINHA_ACK: 'true' }), true);
});

test('ack text is the approved immediate feedback', () => {
  assert.equal(
    FOFINHA_ACK_TEXT,
    'Recebi teu pedido ✨ Já caiu aqui pro Muse, que vai verificar na base dele e te trazer o resultado.'
  );
});

test('text question from @chatfofinha is accepted', () => {
  assert.deepEqual(fofinhaAckEvent(event(), ACCOUNT_ID, {}, NOW), {
    id: 'mid.1',
    sender: FOFINHA_DEFAULT_SENDER_ID,
    timestamp: NOW - 1000
  });
});

test('interop sender id from @chatfofinha is accepted', () => {
  const interop = event({ sender: { id: FOFINHA_INTEROP_SENDER_ID } });
  assert.equal(fofinhaAckEvent(interop, ACCOUNT_ID, {}, NOW)?.sender, FOFINHA_INTEROP_SENDER_ID);
});

test('audio attachment from @chatfofinha is accepted', () => {
  const audio = event({ message: { mid: 'mid.audio', attachments: [{ type: 'audio' }] } });
  assert.equal(fofinhaAckEvent(audio, ACCOUNT_ID, {}, NOW)?.id, 'mid.audio');
});

test('other senders, echoes, deleted and own messages are ignored', () => {
  assert.equal(fofinhaAckEvent(event({ sender: { id: '999' } }), ACCOUNT_ID, {}, NOW), null);
  assert.equal(fofinhaAckEvent(event({ message: { mid: 'm', text: 'oi', is_echo: true } }), ACCOUNT_ID, {}, NOW), null);
  assert.equal(fofinhaAckEvent(event({ message: { mid: 'm', text: 'oi', is_deleted: true } }), ACCOUNT_ID, {}, NOW), null);
  assert.equal(fofinhaAckEvent(event({ sender: { id: ACCOUNT_ID } }), ACCOUNT_ID, {}, NOW), null);
  assert.equal(fofinhaAckEvent(event({ recipient: { id: 'other' } }), ACCOUNT_ID, {}, NOW), null);
  assert.equal(fofinhaAckEvent(event({ message: { mid: 'm', text: '   ' } }), ACCOUNT_ID, {}, NOW), null);
});

test('events outside the Meta 24h window are ignored', () => {
  const old = event({ timestamp: NOW - 24 * 60 * 60 * 1000 });
  assert.equal(fofinhaAckEvent(old, ACCOUNT_ID, {}, NOW), null);
  const future = event({ timestamp: NOW + 120_000 });
  assert.equal(fofinhaAckEvent(future, ACCOUNT_ID, {}, NOW), null);
});

test('sender id can be overridden by env without a code change', () => {
  const env = { CLIENTE_X_INSTAGRAM_FOFINHA_SENDER_ID: 'scoped-id-123' };
  assert.equal(fofinhaSenderId(env), 'scoped-id-123');
  assert.equal(fofinhaAckEvent(event(), ACCOUNT_ID, env, NOW), null);
  assert.ok(fofinhaAckEvent(event({ sender: { id: 'scoped-id-123' } }), ACCOUNT_ID, env, NOW));
});
