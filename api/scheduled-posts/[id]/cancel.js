import { adminEditorialQueue } from '../../../lib/editorial-approval.js';
import { readQueueFile, writeQueueFile } from '../../../lib/editorial-queue.js';
import { canAccessAccount, requireAdmin } from '../../../lib/auth.js';
import { accountFromQuery } from '../../../lib/accounts.js';

function json(res, status, body) {
  res.setHeader('cache-control', 'no-store');
  res.status(status).json(body);
}

export default async function handler(req, res) {
  const session = requireAdmin(req, res);
  if (!session) return;

  if (req.method !== 'POST') {
    json(res, 405, { error: 'Metodo nao permitido.' });
    return;
  }

  try {
    const id = req.query.id;
    const account = accountFromQuery(req);
    if (!canAccessAccount(session, account)) {
      json(res, 403, { error: 'Seu usuario nao tem acesso a esta conta.' });
      return;
    }
    const { sha, groups } = await readQueueFile();
    const group = groups.find((item) => item.account === account);
    const post = group?.posts?.find((item) => item.id === id);
    if (!post) throw new Error('Post agendado nao encontrado.');
    if (!['pending', 'awaiting-review', 'changes-requested'].includes(post.status)) throw new Error('Este post não pode ser cancelado.');
    post.status = 'cancelled';
    post.cancelledAt = new Date().toISOString();
    await writeQueueFile(groups, sha, 'Cancel scheduled Instagram post');
    json(res, 200, { ok: true, scheduledPosts: adminEditorialQueue(group.posts), post: adminEditorialQueue([post])[0] });
  } catch (error) {
    json(res, 500, { error: error.message });
  }
}
