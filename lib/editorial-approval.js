import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export function requiresEditorialApproval(account) {
  return account.clientProfile?.approvalMode === 'approval';
}

const sha256 = value => createHash('sha256').update(value).digest('hex');

function storageKey() {
  const secret = process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_PASSWORD;
  if (!secret) throw new Error('Configure ADMIN_SESSION_SECRET para proteger as revisões.');
  return createHash('sha256').update('editorial-review:').update(secret).digest();
}

export function sealEditorialData(data, revision) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', storageKey(), iv);
  cipher.setAAD(Buffer.from(revision));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

function openEditorialData(data, revision) {
  const bytes = Buffer.from(data, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', storageKey(), bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(revision));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8'));
}

export function editorialRevision(account, post) {
  return sha256(JSON.stringify([account, post.id, post.scheduledFor, post.mode, post.pack]));
}

export function createEditorialReview(account, post, now = Date.now()) {
  const token = randomBytes(32).toString('base64url');
  const revision = editorialRevision(account, post);
  return {
    token,
    review: {
      tokenHash: sha256(token),
      revision,
      draft: sealEditorialData({ pack: post.pack, title: post.title }, revision),
      expiresAt: new Date(Math.min(Date.parse(post.scheduledFor), now + 7 * 86400000)).toISOString()
    }
  };
}

export function findEditorialReview(groups, token) {
  if (typeof token !== 'string' || !/^[\w-]{43}$/.test(token)) return null;
  const hash = sha256(token);
  for (const group of groups) {
    const post = group.posts?.find(item => item.review?.tokenHash === hash && item.status !== 'cancelled');
    if (!post || Date.parse(post.review.expiresAt) <= Date.now()) continue;
    const draft = post.review.draft ? openEditorialData(post.review.draft, post.review.revision) : {};
    const snapshot = { ...post, ...draft };
    if (post.review.revision === editorialRevision(group.account, snapshot)) return { post, snapshot };
  }
  return null;
}

export function canDecideEditorialReview(post, now = Date.now()) {
  return post.status === 'awaiting-review' && Date.parse(post.review.expiresAt) > now;
}

export function isApprovedEditorialPost(account, post) {
  return post?.review?.decision === 'approved'
    && post.review.revision === editorialRevision(account, post);
}

export function applyEditorialDecision(post, snapshot, decision, comment, now = Date.now()) {
  if (!canDecideEditorialReview(post, now)) return false;
  post.status = decision === 'approved' ? 'pending' : 'changes-requested';
  Object.assign(post.review, {
    decision,
    feedback: comment ? sealEditorialData(comment, post.review.revision) : undefined,
    decidedAt: new Date(now).toISOString()
  });
  if (decision === 'approved') {
    post.pack = snapshot.pack;
    post.title = snapshot.title;
    delete post.review.draft;
  }
  return true;
}

export function publicEditorialReview(post) {
  const slide = item => ({
    eyebrow: item.eyebrow,
    title: item.title,
    body: item.body,
    image: item.imageUrl || item.imagePath || '',
    finalImage: Boolean((item.imageUrl || item.imagePath) && !item.title?.trim() && !item.body?.trim())
  });
  return {
    title: post.title,
    mode: post.mode || 'feed-only',
    caption: post.pack.caption,
    slides: post.pack.slides.map(slide),
    scheduledFor: post.scheduledFor,
    expiresAt: post.review.expiresAt,
    canDecide: canDecideEditorialReview(post),
    decision: post.review.decision,
    comment: post.review.feedback ? openEditorialData(post.review.feedback, post.review.revision) : undefined
  };
}

export function adminEditorialQueue(posts) {
  return posts.map(post => {
    if (!post.review) return post;
    const { tokenHash, revision, draft, feedback, ...review } = post.review;
    let title = post.title;
    let metadata = post.pack;
    try {
      if (draft) {
        const opened = openEditorialData(draft, revision);
        title = opened.title;
        metadata = opened.pack;
      }
      if (feedback) review.comment = openEditorialData(feedback, revision);
    } catch {
      // Existing queue entries can still be listed and cancelled after secret rotation.
    }
    return {
      ...post, title, review,
      internalTitle: metadata?.internalTitle,
      categories: metadata?.categories
    };
  });
}
