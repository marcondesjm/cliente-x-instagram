const token = location.hash.slice(1);
const byId = id => document.getElementById(id);
const formatter = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Sao_Paulo'
});

function message(text = '', error = false) {
  const status = byId('message');
  status.textContent = text;
  status.toggleAttribute('data-error', error);
}

function appendText(parent, tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
  return element;
}

function previewImage(value) {
  if (typeof value !== 'string' || !value) return null;
  const url = new URL(value, location.origin + '/');
  if (url.username || url.password) return null;
  if (url.origin === location.origin) {
    return /^\/docs\/(uploads|media|assets|generated)\//.test(url.pathname) ? url.href : null;
  }
  return url.protocol === 'https:' ? url.href : null;
}

function renderReview(review) {
  byId('title').textContent = review.title;
  byId('caption').textContent = review.caption;
  byId('timing').textContent = `Feed · ${formatter.format(new Date(review.scheduledFor))} (Brasília)`;
  byId('slides').replaceChildren();
  review.slides.forEach((slide, index) => {
    const card = document.createElement('article');
    card.className = 'slide';
    appendText(card, 'small', `Slide ${index + 1} de ${review.slides.length}`);
    if (slide.eyebrow) appendText(card, 'p', slide.eyebrow);
    if (slide.title) appendText(card, 'h3', slide.title);
    let source;
    try { source = previewImage(slide.image); } catch { source = null; }
    if (source) {
      const button = appendText(card, 'button', '');
      button.type = 'button';
      button.className = 'zoom';
      button.setAttribute('aria-label', `Ampliar imagem do slide ${index + 1}`);
      const img = appendText(button, 'img', '');
      img.alt = slide.title || `Imagem do slide ${index + 1}`;
      img.src = source;
      img.loading = 'lazy';
      img.addEventListener('error', () => {
        button.remove();
        appendText(card, 'p', 'Imagem indisponível na prévia.');
      }, { once: true });
      button.addEventListener('click', () => {
        byId('largeImage').src = source;
        byId('largeImage').alt = img.alt;
        byId('imageDialog').showModal();
      });
    } else if (slide.image) {
      appendText(card, 'p', 'Imagem indisponível na prévia.');
    }
    if (slide.body) appendText(card, 'p', slide.body);
    byId('slides').append(card);
  });
  byId('decisionForm').hidden = !review.canDecide;
  byId('decision').hidden = review.canDecide;
  byId('decision').textContent = review.canDecide ? '' : [
    { approved: 'Aprovação registrada. A publicação entrou na fila para o horário previsto.',
      'changes-requested': 'Pedido de ajustes registrado.' }[review.decision] || 'O prazo de revisão terminou.',
    review.comment
  ].filter(Boolean).join('\n\n');
  message(review.canDecide ? `Prazo para revisar: ${formatter.format(new Date(review.expiresAt))} (Brasília).` : '');
  byId('review').hidden = false;
}

async function loadReview(decision, comment) {
  const response = await fetch('/api/editorial-review', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, decision, comment })
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  renderReview(result);
}

byId('decisionForm').addEventListener('submit', async event => {
  event.preventDefault();
  const decision = event.submitter?.value;
  if (!decision) return;
  const comment = byId('comment').value.trim();
  if (decision === 'changes-requested' && !comment) {
    byId('comment').focus();
    message('Escreva quais ajustes são necessários.', true);
    return;
  }
  const buttons = [...event.currentTarget.querySelectorAll('button')];
  buttons.forEach(button => { button.disabled = true; });
  try { await loadReview(decision, comment); }
  catch (error) { message(error.message, true); }
  finally { buttons.forEach(button => { button.disabled = false; }); }
});

if (token) loadReview().catch(error => message(error.message, true));
else message('Abra o link de aprovação enviado pela MJM Digital.', true);
