// Serves shared recipes at /r/<id> (append ?dev for Carnet Dev) with per-recipe
// Open Graph tags, so Messages and other apps show the recipe's title and photo.
// Records live in the app's CloudKit public database (record type SharedRecipe).

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function lookup(env, id, dev) {
  const container = dev ? env.DEV_CONTAINER : env.PROD_CONTAINER;
  const token = dev ? env.DEV_TOKEN : env.PROD_TOKEN;
  const res = await fetch(
    `https://api.apple-cloudkit.com/database/1/${container}/${dev ? 'development' : 'production'}/public/records/lookup?ckAPIToken=${token}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://maxig0d.github.io' },
      body: JSON.stringify({ records: [{ recordName: id }] }) });
  const rec = (await res.json()).records?.[0];
  if (!rec?.fields) return null;
  const f = k => rec.fields[k]?.value;
  return {
    t: f('title'), time: f('time'), prep: f('prep'), cook: f('cook'), por: f('portions'),
    ing: f('ingredients') || [], steps: f('steps') || [],
    photo: f('photo')?.downloadURL?.replace('${f}', 'photo.jpg'), source: f('source'),
    pdf: f('pdf')?.downloadURL?.replace('${f}', 'fiche.pdf'),
  };
}

// Interface text only; the recipe's own words are never translated.
const T = {
  en: { open: 'Open in the app', pdf: 'Save as PDF', prep: 'Prep', cook: 'Cook', total: 'Total', por: 'Servings',
        ing: 'Ingredients', method: 'Method', ingN: ['ingredient', 'ingredients'], stepN: ['step', 'steps'], nf: 'Recipe not found' },
  fr: { open: 'Ouvrir dans l’app', pdf: 'Enregistrer en PDF', prep: 'Préparation', cook: 'Cuisson', total: 'Total', por: 'Portions',
        ing: 'Ingrédients', method: 'Préparation', ingN: ['ingrédient', 'ingrédients'], stepN: ['étape', 'étapes'], nf: 'Recette introuvable' },
};
// French only when the browser's top-ranked language that we support is French.
function pickLang(request) {
  const h = request.headers.get('Accept-Language') || '';
  const langs = h.split(',').map((p, i) => { const [tag, q] = p.trim().split(';q='); return { tag: tag.toLowerCase(), q: q ? parseFloat(q) : 1, i }; })
    .filter(x => x.tag && x.q > 0).sort((a, b) => b.q - a.q || a.i - b.i);
  for (const { tag } of langs) { if (tag.startsWith('fr')) return 'fr'; if (tag.startsWith('en')) return 'en'; }
  return 'en';
}
const plural = (n, [one, many]) => n > 1 ? many : one;

const ICON = {
  prep: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/></svg>',
  cook: '<svg viewBox="0 0 24 24"><path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.4 1.2-4 2.5-5 .2 1.6 1 2.6 2 3 .6-2.6.5-5.2.5-8z"/></svg>',
  time: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  por: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.4 3.5 5.2"/></svg>',
};
const isSection = l => /^#\s*/.test(l) || (/^pour\b/i.test(l) && !/\d/.test(l) && l.length < 60) || /:\s*$/.test(l);
const clean = l => l.replace(/^#\s*/, '').replace(/:\s*$/, '');
function list(lines, step) {
  let n = 0, html = '';
  for (const l of lines) {
    if (isSection(l)) { html += `<li class="sec">${esc(clean(l))}</li>`; continue; }
    n++; html += step ? `<li><b>${n}</b><p>${esc(l)}</p></li>` : `<li>${esc(l)}</li>`;
  }
  return { html, n };
}

function page(env, r, url, imgURL, id, dev, lang) {
  const L = T[lang];
  const ing = list(r.ing), st = list(r.steps, true);
  const stats = [['prep', L.prep, r.prep], ['cook', L.cook, r.cook], ['time', L.total, r.time], ['por', L.por, r.por]].filter(x => x[2]);
  const desc = [r.time, r.por].filter(Boolean).join(' · ');
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(r.t)}</title>
<meta property="og:title" content="${esc(r.t)}"><meta property="og:site_name" content="Carnet de Recettes"><meta property="og:type" content="article"><meta property="og:url" content="${esc(url)}">
${desc ? `<meta property="og:description" content="${esc(desc)}">` : ''}
<meta property="og:image" content="${esc(imgURL || env.SITE + '/icon.png')}"><meta name="twitter:card" content="${imgURL ? 'summary_large_image' : 'summary'}">
<link rel="icon" href="${env.SITE}/icon.png"><link rel="apple-touch-icon" href="${env.SITE}/icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${env.SITE}/r/recipe.css?v=8"></head><body>
<nav class="top"><a class="act open" href="carnetderecettes://shared?id=${esc(id)}${dev ? '&dev=1' : ''}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-8.5 8.5M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/></svg>${L.open}</a>${r.pdf ? `<a class="act" href="${esc(url.replace(/[?#].*$/, '').replace(/\/$/, ''))}/fiche.pdf${dev ? '?dev' : ''}" download><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 19.5h14"/></svg>${L.pdf}</a>` : ''}</nav><main>
<header class="hero${imgURL ? '' : ' plain'}">${imgURL ? `<img src="${esc(imgURL)}" alt="">` : ''}<h1>${esc(r.t)}</h1></header>
${stats.length ? `<div class="stats">${stats.map(([i, k, v]) => `<div>${ICON[i]}<span><small>${k}</small><strong>${esc(v)}</strong></span></div>`).join('')}</div>` : ''}
<div class="body"><section class="ing card"><h2>${L.ing}</h2><p class="count">${ing.n} ${plural(ing.n, L.ingN)}</p><ul>${ing.html}</ul></section>
<section class="steps"><h2>${L.method}</h2><p class="count">${st.n} ${plural(st.n, L.stepN)}</p><ol>${st.html}</ol></section></div>
</main></body></html>`;
}

const notFound = (env, lang) => new Response(`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${T[lang].nf}</title><link rel="stylesheet" href="${env.SITE}/r/recipe.css?v=8"></head><body><main><header class="hero plain"><h1>${T[lang].nf}</h1></header></main></body></html>`,
  { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } });

// Universal Links: lets iOS and macOS open /r/<id> in the app when it is installed.
// Release App ID, then the dev app's (Carnet Dev, bundle id ending in .rework).
const AASA = JSON.stringify({
  applinks: {
    details: [{
      appIDs: ['NZN9M2VV5J.com.max.carnetderecettes', 'NZN9M2VV5J.com.max.carnetderecettes.rework'],
      components: [{ '/': '/r/*', comment: 'Shared recipes' }],
    }],
  },
});

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/.well-known/apple-app-site-association')
      return new Response(AASA, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' } });
    const m = url.pathname.match(/^\/r\/([A-Za-z0-9]{6,40})(\/photo\.jpg|\/fiche\.pdf)?\/?$/);
    if (!m) return Response.redirect(env.SITE + '/', 302);
    const [, id, wantsPhoto] = m, dev = url.searchParams.has('dev');

    // The page text depends on the visitor's language, so it is part of the cache key (photo and PDF are not).
    const lang = pickLang(request);
    const cache = caches.default;
    const key = (wantsPhoto ? request : new Request(url.href + (url.search ? '&' : '?') + '_lang=' + lang));
    const hit = await cache.match(key);
    if (hit) return hit;

    const r = await lookup(env, id, dev).catch(() => null);
    if (!r) return notFound(env, lang);

    let res;
    if (wantsPhoto === '/fiche.pdf') {
      if (!r.pdf) return new Response('', { status: 404 });
      const file = await fetch(r.pdf);
      if (!file.ok) return new Response('', { status: 404 });
      const name = (r.t || 'recette').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'recette';
      res = new Response(file.body, { headers: { 'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="fiche.pdf"; filename*=UTF-8''${encodeURIComponent(name)}.pdf`,
        'Cache-Control': 'public, max-age=3600' } });
    } else if (wantsPhoto) {
      // CloudKit asset URLs expire, so the photo is proxied through a stable address.
      const src = r.photo || r.source;
      if (!src) return new Response('', { status: 404 });
      const img = await fetch(src, { headers: { 'User-Agent': 'Carnet' } });
      if (!img.ok) return new Response('', { status: 404 });
      res = new Response(img.body, { headers: { 'Content-Type': img.headers.get('Content-Type') || 'image/jpeg', 'Cache-Control': 'public, max-age=604800' } });
    } else {
      const imgURL = (r.photo || r.source) ? `${url.origin}/r/${id}/photo.jpg${dev ? '?dev' : ''}` : null;
      res = new Response(page(env, r, url.href, imgURL, id, dev, lang), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'Vary': 'Accept-Language' } });
    }
    ctx.waitUntil(cache.put(key, res.clone()));
    return res;
  },
};
