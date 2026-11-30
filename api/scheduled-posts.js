import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { canAccessAccount, isOwner, requireAdmin } from '../lib/auth.js';
import { generateEditorialDraft, reviewEditorialCopy } from '../lib/claude-editorial-review.js';
import { accountFromBody, accountFromQuery, requireConfiguredAccount } from '../lib/accounts.js';
import { adminEditorialQueue, applyEditorialDecision, createEditorialReview, findEditorialReview, publicEditorialReview, requiresEditorialApproval } from '../lib/editorial-approval.js';
import { readPublicationAccounts, readQueueFile, writeQueueFile } from '../lib/editorial-queue.js';

const LOCAL_CONTENT_PATH = join(process.cwd(), 'automation', 'instagram-template', 'config', 'content-packs.json');

function json(res, status, body) {
  res.setHeader('cache-control', 'no-store');
  res.status(status).json(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on('error', reject);
  });
}

function brtDateTimeToIso(date, time) {
  if (!String(date || '').match(/^\d{4}-\d{2}-\d{2}$/)) throw new Error('Data invalida. Use AAAA-MM-DD.');
  if (!String(time || '').match(/^([01]\d|2[0-3]):([0-5]\d)$/)) throw new Error('Horario invalido. Use HH:MM.');
  const parsedDate = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
    throw new Error('Informe uma data válida.');
  }
  return `${date}T${time}:00-03:00`;
}

function validatePack(pack) {
  if (!pack || typeof pack !== 'object') throw new Error('Pack invalido.');
  if (!Array.isArray(pack.slides) || pack.slides.length < 2) throw new Error('O pack precisa ter pelo menos 2 slides.');
  for (const [index, slide] of pack.slides.entries()) {
    const hasImage = Boolean(slide.imagePath?.trim() || slide.imageUrl?.trim());
    if (!hasImage && !slide.eyebrow?.trim()) throw new Error(`Slide ${index + 1}: banner vazio.`);
    if (!hasImage && !slide.title?.trim()) throw new Error(`Slide ${index + 1}: titulo vazio.`);
    if (!hasImage && !slide.body?.trim()) throw new Error(`Slide ${index + 1}: descricao vazia.`);
  }
  if (!pack.caption?.trim()) throw new Error('Legenda/caption vazia.');
}

function localPacks(account) {
  const groups = JSON.parse(readFileSync(LOCAL_CONTENT_PATH, 'utf8').replace(/^\uFEFF/, ''));
  return groups.find((item) => item.account === account)?.packs || [];
}

async function handleEditorialReview(req, res) {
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

export default async function handler(req, res) {
  if (req.query?.editorialReview === '1') return handleEditorialReview(req, res);
  const session = requireAdmin(req, res);
  if (!session) return;

  if (!['GET', 'POST'].includes(req.method)) {
    json(res, 405, { error: 'Metodo nao permitido.' });
    return;
  }

  try {
    const body = req.method === 'POST' ? (req.body ?? await readBody(req)) : {};
    const account = req.method === 'GET' ? accountFromQuery(req) : accountFromBody(body);
    if (!canAccessAccount(session, account)) {
      json(res, 403, { error: 'Seu usuario nao tem acesso a esta conta.' });
      return;
    }
    if (req.method === 'GET' && req.query?.gatewayImageProbe === '1') {
      if (!isOwner(session)) return json(res, 403, { error: 'Acesso restrito ao proprietário.' });
      const key = process.env.CLAUDE_SS_API_KEY;
      if (!key) return json(res, 503, { error: 'Chave do gateway não configurada.' });
      const probes = [['catalog', '/v1/models', 'GET'], ['images', '/v1/images/generations', 'POST'], ['control', '/v1/check-route-availability', 'POST']];
      const result = await Promise.all(probes.map(async ([id, path, method]) => {
        try {
          const response = await fetch('https://claude-ss.ia.br' + path, {
            method, redirect: 'error', signal: AbortSignal.timeout(10000),
            headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
            ...(method === 'POST' ? { body: '{}' } : {})
          });
          const payload = await response.json().catch(() => ({}));
          const message = String(payload.error?.message || payload.message || '').slice(0, 256);
          return { id, status: response.status, message: message.replaceAll(key, '[redigido]').replace(/kp_user_[A-Za-z0-9_-]+/g, '[redigido]') };
        } catch (error) {
          return { id, error: error.name === 'TimeoutError' ? 'timeout' : 'connection' };
        }
      }));
      return json(res, 200, { result });
    }
    if (req.method === 'GET') {
      const { groups } = await readQueueFile();
      const posts = groups.find(item => item.account === account)?.posts || [];
      return json(res, 200, { scheduledPosts: adminEditorialQueue(posts) });
    }
    if (['review-with-claude', 'draft-with-claude'].includes(body.action)) {
      if (!isOwner(session)) return json(res, 403, { error: 'Os recursos do Claude estão disponíveis para o proprietário.' });
      try {
        if (body.action === 'draft-with-claude') {
          return json(res, 200, { draft: await generateEditorialDraft(body.brief) });
        }
        const suggestions = await reviewEditorialCopy(body.pack, typeof body.mode === 'string' ? body.mode : '');
        return json(res, 200, { suggestions });
      } catch (error) {
        return json(res, error.status || 502, { error: error.status ? error.message : 'O Claude não respondeu a tempo. Tente novamente.' });
      }
    }
    const packIndex = Number(body.packIndex);
    const packs = localPacks(account);
    if (!Number.isInteger(packIndex) || packIndex < 0 || (!body.pack && packIndex >= packs.length)) {
      throw new Error('Pack invalido para agendamento.');
    }
    const pack = body.pack || packs[packIndex];
    validatePack(pack);

    const configuredAccount = requireConfiguredAccount(await readPublicationAccounts(), account);
    const reviewRequested = body.requestReview === true;
    if (requiresEditorialApproval(configuredAccount) && !reviewRequested) {
      return json(res, 409, { error: 'Esta conta exige aprovação. Envie o post para revisão.' });
    }
    const scheduledFor = body.publishNow ? new Date().toISOString() : brtDateTimeToIso(body.date, body.time);
    if (reviewRequested && (body.publishNow || !['feed-only', 'reel-only'].includes(body.mode) || !body.pack || !Number.isFinite(Date.parse(scheduledFor)) || Date.parse(scheduledFor) <= Date.now())) {
      return json(res, 400, { error: 'Para revisar, envie o conteúdo do editor com uma data futura e selecione Só feed ou Só Reel automático.' });
    }
    if (reviewRequested && (
      pack.slides.length > 10 || pack.caption.length > 2200 ||
      [pack.caption, ...pack.slides.flatMap(slide => [slide.title, slide.eyebrow, slide.body])]
        .some(value => typeof value === 'string' && value.includes('�'))
    )) {
      return json(res, 400, { error: 'Revise a acentuação e use até 10 slides e 2.200 caracteres na legenda.' });
    }
    const { sha, groups } = await readQueueFile();
    let group = groups.find((item) => item.account === account);
    if (!group) {
      group = { account, posts: [] };
      groups.push(group);
    }
    if (!Array.isArray(group.posts)) group.posts = [];

    const post = {
      id: `manual-${randomUUID()}`,
      status: reviewRequested ? 'awaiting-review' : 'pending',
      packIndex,
      pack,
      scheduledFor,
      mode: ['story-only', 'feed-only', 'reel-only', 'reel-and-story'].includes(body.mode) ? body.mode : 'feed-and-story',
      internalTitle: typeof pack.internalTitle === 'string' ? pack.internalTitle.trim().slice(0, 100) : '',
      categories: Array.isArray(pack.categories) ? [...new Set(pack.categories
        .filter(category => typeof category === 'string').map(category => category.trim().slice(0, 40)).filter(Boolean))].slice(0, 3) : [],
      title: pack?.slides?.[0]?.title || `Pack ${packIndex}`,
      createdAt: new Date().toISOString()
    };
    const approval = reviewRequested ? createEditorialReview(account, post) : null;
    if (approval) {
      post.review = approval.review;
      post.title = 'Post em revisão';
      delete post.internalTitle;
      delete post.categories;
      delete post.pack;
    }
    group.posts.push(post);
    await writeQueueFile(groups, sha);

    json(res, 200, { ok: true, scheduledPosts: adminEditorialQueue(group.posts), post: adminEditorialQueue([post])[0], reviewToken: approval?.token, message: approval ? 'Link de revisão criado.' : 'Agendamento salvo no GitHub.' });
  } catch (error) {
    json(res, error.status === 409 ? 409 : 500, { error: error.status === 409 ? 'A fila mudou. Tente novamente.' : error.message });
  }
}
