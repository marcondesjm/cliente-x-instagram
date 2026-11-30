import { applyEditorialDecision, findEditorialReview, publicEditorialReview } from '../lib/editorial-approval.js';
import { readQueueFile, writeQueueFile } from '../lib/editorial-queue.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido.' });

  const { token, decision, comment = '' } = req.body || {};
  if (typeof token !== 'string' || !/^[\w-]{43}$/.test(token)) {
    return res.status(404).json({ error: 'Link de revisão inválido.' });
  }
  if (decision !== undefined && (!['approved', 'changes-requested'].includes(decision)
      || typeof comment !== 'string' || comment.length > 2000
      || (decision === 'changes-requested' && !comment.trim()))) {
    return res.status(400).json({ error: 'Descreva os ajustes solicitados em até 2.000 caracteres.' });
  }

  try {
    const { groups, sha } = await readQueueFile();
    const found = findEditorialReview(groups, token);
    if (!found) return res.status(404).json({ error: 'Link de revisão inválido, expirado ou cancelado.' });
    const { post, snapshot } = found;
    if (decision !== undefined) {
      if (!applyEditorialDecision(post, snapshot, decision, comment.trim())) {
        return res.status(409).json({ error: 'A revisão já foi encerrada ou o prazo terminou.' });
      }
      await writeQueueFile(groups, sha, 'Record editorial review decision');
    }
    return res.status(200).json(publicEditorialReview({ ...snapshot, status: post.status, review: post.review }));
  } catch (error) {
    if (error.status === 409 || error.status === 422) {
      return res.status(409).json({ error: 'A revisão foi atualizada. Recarregue o link e tente novamente.' });
    }
    return res.status(503).json({ error: 'A revisão está temporariamente indisponível.' });
  }
}
