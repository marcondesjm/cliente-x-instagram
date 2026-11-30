const OWNER = 'marcondesjm';
const REPO = 'cliente-x-instagram';
const FILE_PATH = 'automation/instagram-template/config/scheduled-posts.json';
const ACCOUNTS_PATH = 'automation/instagram-template/config/accounts.json';

function githubToken() {
  const token = process.env.GITHUB_TOKEN || process.env.GITHUB_PAT;
  if (!token) throw new Error('GITHUB_TOKEN ausente na Vercel.');
  return token;
}

async function githubJson(path, options = {}) {
  const response = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/${path}`, {
    ...options,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${githubToken()}`,
      'content-type': 'application/json',
      'x-github-api-version': '2022-11-28',
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  const payload = text ? JSON.parse(text) : {};
  if (!response.ok) throw Object.assign(new Error(`GitHub HTTP ${response.status}: ${payload.message || text}`), { status: response.status });
  return payload;
}

async function readConfigFile(path) {
  const file = await githubJson(`contents/${path}?ref=main`);
  // GitHub's Contents endpoint omits inline content for files over 1 MiB.
  const blob = file.encoding === 'none' ? await githubJson(`git/blobs/${file.sha}`) : file;
  const content = Buffer.from(blob.content, 'base64').toString('utf8');
  return { sha: file.sha, data: JSON.parse(content.replace(/^\uFEFF/, '')) };
}

export async function readQueueFile() {
  const { sha, data: groups } = await readConfigFile(FILE_PATH);
  return { sha, groups };
}

export async function writeQueueFile(groups, sha, message = 'Update scheduled Instagram posts') {
  await githubJson(`contents/${FILE_PATH}`, {
    method: 'PUT',
    body: JSON.stringify({
      message,
      branch: 'main',
      sha,
      content: Buffer.from(`${JSON.stringify(groups, null, 2)}\n`, 'utf8').toString('base64')
    })
  });
}

export async function readPublicationAccounts() {
  const { data } = await readConfigFile(ACCOUNTS_PATH);
  return data;
}
