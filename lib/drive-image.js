import sharp from 'sharp';

const maxBytes = 8 * 1024 * 1024;
const hosts = new Set(['drive.google.com', 'drive.usercontent.google.com']);

function importError(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

function driveDownloadUrl(value) {
  let link;
  try { link = new URL(value); } catch { throw importError('Cole o link de compartilhamento de uma imagem do Google Drive.'); }
  if (link.protocol !== 'https:' || link.hostname !== 'drive.google.com' || link.port || link.username || link.password) {
    throw importError('Use um link de compartilhamento do Google Drive.');
  }
  const id = link.pathname.match(/^\/file\/d\/([\w-]+)(?:\/|$)/)?.[1]
    || (['/open', '/uc'].includes(link.pathname) ? link.searchParams.get('id') : '');
  if (!id || !/^[A-Za-z0-9_-]{10,150}$/.test(id)) {
    throw importError('Use o link de um arquivo de imagem, em vez de uma pasta.');
  }
  const url = new URL('https://drive.usercontent.google.com/download');
  url.searchParams.set('id', id);
  url.searchParams.set('export', 'download');
  const key = link.searchParams.get('resourcekey');
  if (key && /^[A-Za-z0-9_-]{1,150}$/.test(key)) url.searchParams.set('resourcekey', key);
  return url;
}

export async function readDriveImage(link, request = fetch) {
  let url = driveDownloadUrl(link);
  const signal = AbortSignal.timeout(7000);
  let response;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (url.protocol !== 'https:' || !hosts.has(url.hostname) || url.port || url.username || url.password) {
      throw importError('O link do Drive redirecionou para um destino indisponível.');
    }
    response = await request(url, { redirect: 'manual', signal });
    if (![301, 302, 303, 307, 308].includes(response.status)) break;
    const location = response.headers.get('location');
    if (!location) break;
    await response.body?.cancel();
    url = new URL(location, url);
  }
  const type = response.headers.get('content-type')?.split(';')[0]?.trim() || '';
  if (!response.ok || !response.body || !/^(?:image\/(?:jpeg|png|webp)|application\/octet-stream)$/i.test(type)) {
    await response.body?.cancel();
    throw importError('O Drive não liberou a imagem. Confira se o arquivo é JPG, PNG ou WebP e se o link permite download para qualquer pessoa.', 422);
  }
  if (Number(response.headers.get('content-length')) > maxBytes) {
    await response.body.cancel();
    throw importError('A imagem do Drive pode ter até 8 MB.', 413);
  }
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw importError('A imagem do Drive pode ter até 8 MB.', 413);
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }

  try {
    const image = sharp(Buffer.concat(chunks, size), { limitInputPixels: 24_000_000 });
    const { format } = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(format)) throw importError('Formato de imagem inválido.');
    const bytes = await image.rotate().resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true }).webp({ quality: 88 }).toBuffer();
    return { mime: 'image/webp', base64: bytes.toString('base64') };
  } catch {
    throw importError('A imagem não pôde ser aberta. Use um arquivo JPG, PNG ou WebP válido.', 422);
  }
}
