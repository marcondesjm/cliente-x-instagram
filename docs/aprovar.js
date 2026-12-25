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

let activeSlide = 0;
let playback;
let content;

function stopPlayback() {
  clearInterval(playback);
  playback = undefined;
  byId('play').textContent = 'Reproduzir storyboard';
}

const sectorPhotography = [
  [/cl[ií]nic|consult[oó]rio|fisioterapia|paciente/i, 'clinic.jpg'],
  [/im[oó]ve|imobili|corretor/i, 'real-estate.jpg'],
  [/finan[cç]|cont[aá]b|or[cç]amento/i, 'finance.jpg'],
  [/loja|e-?commerce|varejo/i, 'ecommerce.jpg'],
  [/restaurante|cafeteria|card[aá]pio/i, 'restaurant.jpg'],
  [/turismo|hotel|viagem/i, 'tourism.jpg'],
  [/sal[aã]o|est[eé]tica|beleza/i, 'beauty.jpg']
];

function illustrativePhoto(review, index) {
  if (review.slides[index]?.finalImage) return null;
  const subject = [review.title, review.slides[0]?.title].filter(Boolean).join(' ');
  if (/jur[ií]dic|advogad|advocacia/i.test(subject)) {
    // Pexels: legal consultation, phone intake, and a document review meeting.
    const id = { 0: 8152740, 1: 8111883, 3: 4427549 }[index];
    return id ? `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=900` : null;
  }
  const sector = sectorPhotography.find(([pattern]) => pattern.test(subject))?.[1];
  if (index === 0 && sector) return `/docs/uploads/sector-photos/${sector}`;
  if (index === 0 || index === 3) return '/docs/uploads/automation-leave-office.jpg';
  if (index === 1) return '/docs/uploads/sector-photos/operations-review.png';
  return null;
}

function showSlide(index) {
  const total = content.slides.length;
  activeSlide = (index + total) % total;
  const slide = content.slides[activeSlide];
  const reel = content.mode?.startsWith('reel-');
  const card = document.createElement('article');
  card.className = 'artwork';
  if (slide.finalImage) card.classList.add('final-image');
  let source;
  try { source = previewImage(slide.image); } catch { source = null; }
  const illustration = !source && illustrativePhoto(content, activeSlide);
  const zoom = byId('zoomMedia');
  zoom.hidden = !(source || illustration);
  zoom.onclick = () => {
    stopPlayback();
    byId('expandedMedia').src = source || illustration;
    byId('mediaDialog').showModal();
  };
  if (source || illustration) {
    const image = document.createElement('img');
    image.className = illustration ? 'artwork-illustration' : 'artwork-image';
    image.alt = slide.finalImage ? slide.title || 'Arte da publicação' : '';
    image.referrerPolicy = 'no-referrer';
    image.src = source || illustration;
    image.addEventListener('error', () => {
      image.remove();
      if (card.isConnected) zoom.hidden = true;
      card.classList.remove('has-image', 'final-image', 'has-illustration');
    });
    card.classList.add(illustration ? 'has-illustration' : 'has-image');
    card.append(image);
  }
  const masthead = document.createElement('div');
  masthead.className = 'artwork-masthead';
  const logo = document.createElement('img');
  logo.src = '/lib/assets/mjm-digital/logo.png';
  logo.alt = 'MJM Creative';
  import('/lib/mjm-creative-assets.js').then(({ creativeLogo }) => { logo.src = creativeLogo; }).catch(() => {});
  masthead.append(logo);
  appendText(masthead, 'span', String(activeSlide + 1).padStart(2, '0') + ' / ' + String(total).padStart(2, '0'));
  card.prepend(masthead);
  const copy = document.createElement('div');
  copy.className = 'artwork-copy';
  if (slide.eyebrow) appendText(copy, 'small', slide.eyebrow);
  if (slide.title) appendText(copy, 'h2', slide.title);
  if (slide.body) appendText(copy, 'p', slide.body);
  card.append(copy);
  byId('slides').replaceChildren(card);
  const label = reel ? 'Cena' : 'Slide';
  byId('position').textContent = total > 1 ? `${label} ${activeSlide + 1} de ${total}` : '';
  byId('thumbnails').replaceChildren(...content.slides.map((_, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = String(i + 1);
    button.setAttribute('aria-label', `${label} ${i + 1}`);
    if (i === activeSlide) button.setAttribute('aria-current', 'true');
    return button;
  }));
  byId('thumbnails').onclick = event => {
    const target = event.target.closest('button');
    if (target) { stopPlayback(); showSlide(Number(target.textContent) - 1); }
  };
  byId('previous').hidden = byId('next').hidden = total < 2;
}

byId('previous').onclick = () => { stopPlayback(); showSlide(activeSlide - 1); };
byId('next').onclick = () => { stopPlayback(); showSlide(activeSlide + 1); };
byId('play').onclick = () => {
  if (playback) return stopPlayback();
  showSlide(0);
  byId('play').textContent = 'Pausar storyboard';
  playback = setInterval(() => {
    if (activeSlide === content.slides.length - 1) return stopPlayback();
    showSlide(activeSlide + 1);
  }, 2800);
};

function renderReview(review) {
  content = review;
  stopPlayback();
  const reel = review.mode?.startsWith('reel-');
  const format = reel ? 'Reel' : review.slides.length > 1 ? 'Carrossel no Feed' : 'Feed';
  byId('title').textContent = review.title;
  byId('caption').textContent = review.caption;
  byId('timing').textContent = `${formatter.format(new Date(review.scheduledFor))} (Brasília)`;
  byId('format').textContent = format;
  byId('slides').classList.toggle('vertical', reel);
  byId('play').hidden = !reel || review.slides.length < 2;
  const illustrative = review.slides.some((slide, index) => !slide.image && illustrativePhoto(review, index));
  byId('previewNote').textContent = reel ? 'Storyboard das cenas. O vídeo final é renderizado na publicação.'
    : review.slides.every(slide => slide.finalImage) ? '' : illustrative
      ? 'Fotos ilustrativas na prévia. A arte final é renderizada na publicação.'
      : 'Prévia de composição. A arte final é renderizada na publicação.';
  if (review.slides.length) showSlide(0);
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
