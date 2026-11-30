import { creativeLogo, openSansBold, openSansRegular } from '/lib/mjm-creative-assets.js';

for (const image of document.querySelectorAll('[data-mjm-creative-logo]')) image.src = creativeLogo;
for (const [source, weight] of [[openSansRegular, '400'], [openSansBold, '700']]) {
  const font = new FontFace('MJM Open Sans', `url("${source}") format("woff")`, { weight });
  document.fonts.add(font);
}
