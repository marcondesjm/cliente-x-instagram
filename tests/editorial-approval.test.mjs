import assert from 'node:assert/strict';
import { test } from 'node:test';
import scheduledPosts from '../api/scheduled-posts.js';
import cancel from '../api/scheduled-posts/[id]/cancel.js';
import { createSessionCookie } from '../lib/auth.js';
import { isApprovedEditorialPost } from '../lib/editorial-approval.js';

function invoke(handler, { body, query, cookie, method = 'POST' } = {}) {
  const result = {};
  const response = {
    setHeader() {},
    status(code) { result.code = code; return this; },
    json(payload) { result.payload = payload; return this; }
  };
  return handler({ method, headers: { cookie }, body, query }, response).then(() => result);
}

test('editorial approval protects drafts, binds decisions to revisions, and preserves automatic accounts', async t => {
  t.mock.method(Date, 'now', () => Date.parse('2026-11-30T15:00:00Z'));
  const env = { ADMIN_EMAIL: 'admin@example.test', ADMIN_PASSWORD: 'test-password', ADMIN_SESSION_SECRET: 'test-secret', GITHUB_TOKEN: 'test-token' };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
  let groups = [];
  let version = 0;
  const accounts = [{ account: 'cliente-x' }, { account: 'review-client', clientProfile: { approvalMode: 'approval' } }];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.includes('accounts.json')) return Response.json({ encoding: 'none', sha: 'accounts-blob' });
    if (url.endsWith('/git/blobs/accounts-blob')) {
      return Response.json({ content: Buffer.from(JSON.stringify(accounts)).toString('base64') });
    }
    assert.match(url, /scheduled-posts\.json/);
    if (options.method !== 'PUT') {
      return Response.json({ sha: String(version), content: Buffer.from(JSON.stringify(groups)).toString('base64') });
    }
    const data = JSON.parse(options.body);
    if (data.sha !== String(version)) return Response.json({ message: 'Conflict' }, { status: 409 });
    groups = JSON.parse(Buffer.from(data.content, 'base64').toString());
    version += 1;
    return Response.json({});
  });
  const cookie = createSessionCookie(env.ADMIN_EMAIL).split(';')[0];
  const pack = {
    caption: 'Mudanças difíceis exigem decisões claras.',
    slides: [
      { eyebrow: 'Pauta', title: 'Mudanças difíceis', body: 'Contexto' },
      { eyebrow: 'Pauta', title: 'Próximo passo', body: 'Planeje a revisão.' }
    ]
  };
  const body = { account: 'review-client', packIndex: 0, pack, date: '2026-11-30', time: '15:00', mode: 'feed-only' };
  assert.equal((await invoke(scheduledPosts, { body })).code, 401);
  assert.equal((await invoke(scheduledPosts, { body, cookie })).code, 409);

  const submit = async () => {
    const result = await invoke(scheduledPosts, { body: { ...body, requestReview: true }, cookie });
    assert.equal(result.code, 200);
    return result.payload;
  };
  const first = await submit();
  assert.equal(groups[0].posts[0].status, 'awaiting-review');
  for (const secret of [first.reviewToken, pack.caption, pack.slides[0].title]) {
    assert.ok(!JSON.stringify(groups).includes(secret));
  }

  const review = body => invoke(scheduledPosts, { body, query: { editorialReview: '1' } });
  const read = token => review({ token });
  const decide = (token, decision, comment) => review({ token, decision, comment });
  assert.equal((await read('A'.repeat(43))).code, 404);
  assert.equal((await read(first.reviewToken)).payload.caption, pack.caption);
  assert.equal((await decide(first.reviewToken, 'changes-requested', '')).code, 400);
  assert.equal((await decide(first.reviewToken, 'changes-requested', 'Trocar a segunda imagem')).code, 200);
  assert.equal(groups[0].posts[0].status, 'changes-requested');
  assert.ok(!JSON.stringify(groups).includes('Trocar a segunda imagem'));
  const queue = await invoke(scheduledPosts, { method: 'GET', query: { account: body.account }, cookie });
  assert.equal(queue.payload.scheduledPosts[0].review.comment, 'Trocar a segunda imagem');
  assert.equal((await decide(first.reviewToken, 'approved')).code, 409);

  const second = await submit();
  const results = await Promise.all([decide(second.reviewToken, 'approved'), decide(second.reviewToken, 'approved')]);
  assert.deepEqual(results.map(result => result.code).sort(), [200, 409]);
  const approved = groups[0].posts[1];
  assert.equal(approved.status, 'pending');
  assert.deepEqual(approved.pack, pack);
  assert.ok(isApprovedEditorialPost(body.account, approved));
  assert.ok(!isApprovedEditorialPost(body.account, { ...approved, pack: { ...pack, caption: 'Editada' } }));
  assert.ok(!isApprovedEditorialPost('outra-conta', approved));
  assert.equal((await invoke(cancel, { query: { account: body.account, id: approved.id }, cookie })).code, 200);
  assert.equal((await read(second.reviewToken)).code, 404);

  const expiring = await submit();
  t.mock.method(Date, 'now', () => Date.parse('2026-11-30T18:00:00Z'));
  assert.equal((await decide(expiring.reviewToken, 'approved')).code, 404);
  const automatic = await invoke(scheduledPosts, { body: { ...body, account: 'cliente-x' }, cookie });
  assert.equal(automatic.code, 200);
  assert.equal(automatic.payload.post.status, 'pending');
  assert.equal(automatic.payload.reviewToken, undefined);
});
