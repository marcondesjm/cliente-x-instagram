import { creativeLogo, openSansBold, openSansRegular } from './mjm-creative-assets.js';

export const MJM_EDITORIAL_PALETTE = {
  primary: '#041137',
  secondary: '#D2FF00',
  background: '#041137',
  text: '#F4F8FF',
  card: '#101F45',
  electric: '#2364F5'
};

export function usesMjmEditorialArt(account = {}) {
  return account.account === 'cliente-x' && account.brandPalette?.template === 'mjm-digital'
    && account.brandPalette.enabled;
}

export function mjmEditorialHtml({ title, eyebrow, body, source, image, index, total, height, story = false, reel = false, feedContinuation = true, escape }) {
  const { background, secondary: accent, text, card, electric } = MJM_EDITORIAL_PALETTE;
  const top = story || reel ? 258 : 66;
  const bottom = story ? 518 : reel ? 310 : 60;
  const sectionLabel = eyebrow?.replace(/\s*·\s*\d+\/\d+$/u, '');
  const sourceInLabel = source && sectionLabel?.toLowerCase().includes(source.toLowerCase());
  const imageBlock = image ? '<div class="context-photo" role="img" aria-label="Imagem da pauta"></div>' : '';
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <style>
    @font-face { font-family: "Open Sans"; src: url("${openSansRegular}") format("woff"); font-weight: 400; }
    @font-face { font-family: "Open Sans"; src: url("${openSansBold}") format("woff"); font-weight: 700; }
    * { box-sizing: border-box; }
    body { margin: 0; width: 1080px; height: ${height}px; background: ${background}; color: ${text};
      font: 400 40px/1.24 "Open Sans", sans-serif; overflow: hidden;
      background-image: radial-gradient(circle at center, ${electric}55 1px, transparent 1.5px),
        radial-gradient(ellipse at 105% 85%, ${electric}38, transparent 55%);
      background-size: 29px 29px, auto; }
    main { position: relative; isolation: isolate; height: 100%; padding: ${top}px 76px ${bottom}px; display: flex; flex-direction: column; }
    main::before { content: ""; position: absolute; z-index: -1; inset: 0; pointer-events: none;
      opacity: .24; background: repeating-linear-gradient(135deg, transparent 0 46px, ${electric} 47px 48px, transparent 49px 54px);
      clip-path: polygon(68% 0,100% 0,100% 23%,82% 23%,67% 38%,59% 38%,59% 26%,73% 12%,73% 0,68% 0,68% 100%,48% 100%,48% 76%,66% 58%,100% 58%,100% 68%,78% 68%,62% 84%,62% 100%,68% 100%); }
    header { display: flex; align-items: center; justify-content: space-between; gap: 24px;
      padding-bottom: 24px; border-bottom: 2px solid ${accent}; }
    header img { display: block; width: 198px; height: 110px; object-fit: contain; object-position: left center; }
    header span { color: ${accent}; font-size: 27px; font-weight: 700; text-align: right; }
    article { display: flex; flex-direction: column; min-height: 0; flex: 1; gap: 22px; padding: 38px 0 26px; }
    article:not(:has(.context-photo)) { justify-content: center; }
    .topic { color: ${accent}; font-size: 26px; line-height: 1.14; font-weight: 700; letter-spacing: .055em; text-transform: uppercase; }
    h1 { margin: 0; font-size: ${String(title).length > 110 ? 65 : 78}px; line-height: 1.02;
      letter-spacing: -.035em; font-weight: 700; overflow-wrap: anywhere; }
    .context-photo { min-height: 155px; max-height: 555px; flex: 1 1 555px; border-radius: 14px;
      background: ${card} ${image || 'none'} center / ${source ? 'contain' : 'cover'} no-repeat; }
    .note { margin: 0; padding: 29px 34px; background: ${card}; border-radius: 12px;
      border-left: 5px solid ${accent}; font-size: ${String(body).length > 320 ? 39 : 45}px; line-height: 1.24;
      white-space: pre-line; overflow-wrap: anywhere; }
    .context-photo + .note { font-size: ${String(body).length > 250 ? 32 : 36}px; }
    footer { display: flex; justify-content: space-between; gap: 22px; align-items: baseline;
      padding-top: 19px; border-top: 1px solid ${accent}; font-size: 26px; line-height: 1.15; }
    footer span:last-child { font-weight: 600; color: ${accent}; }
  </style>
</head>
<body>
  <main class="mjm-editorial">
    <header><img src="${creativeLogo}" alt="MJM Digital Creative"><span>IA aplicada a empresas</span></header>
    <article>
      ${sectionLabel ? `<div class="topic">${escape(sectionLabel)}</div>` : ''}
      <h1 class="headline">${escape(title)}</h1>
      ${imageBlock}
      ${body ? `<p class="note">${escape(body)}</p>` : ''}
    </article>
    <footer>
      <span>${source && !sourceInLabel ? `Fonte · ${escape(source)}` : (!story && !reel && index === 1 ? 'Arraste para ver' : '')}</span>
      <span>${story ? (feedContinuation ? 'Veja o conteúdo completo no feed' : '') : `${index}/${total}`}</span>
    </footer>
  </main>
</body>
</html>`;
}

