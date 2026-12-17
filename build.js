// Static site builder for ChoiceBetween. No dependencies. Run: node build.js
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'public');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));

const siteUrl = (process.env.CI_PAGES_URL || cfg.url || '').replace(/\/$/, '');
const basePath = siteUrl ? new URL(siteUrl).pathname.replace(/\/$/, '') + '/' : '/';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const strip = (h) => String(h).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const slugify = (s) => strip(s).toLowerCase().replace(/&amp;/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';
const fmtDate = (d) => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
const paras = (t) => String(t || '').split(/\n+/).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('');

// ---------- load content ----------
const articlesDir = path.join(ROOT, 'content', 'articles');
const articles = fs.readdirSync(articlesDir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(articlesDir, f), 'utf8')))
  .filter((a) => !a.draft)
  .sort((a, b) => String(b.date).localeCompare(String(a.date)));

// ---------- pieces ----------
const logoSvg = `<svg class="logo-mark" viewBox="0 0 48 32" width="44" height="30" aria-hidden="true"><defs><clipPath id="cbclip"><circle cx="17" cy="16" r="13"/></clipPath></defs><circle class="lg-a" cx="17" cy="16" r="13"/><circle class="lg-b" cx="31" cy="16" r="13"/><circle class="lg-x" cx="31" cy="16" r="13" clip-path="url(#cbclip)"/></svg>`;

function layout({ root, title, desc, canonical, body, type = 'website', image, jsonld = [], nav = '' }) {
  const cur = (k) => (nav === k ? ' aria-current="page"' : '');
  const fullTitle = title === cfg.name ? `${cfg.name} | ${cfg.tagline}` : `${title} | ${cfg.name}`;
  const abs = (p) => (siteUrl ? siteUrl + '/' + p.replace(/^\//, '') : '');
  const ld = jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
${canonical && siteUrl ? `<link rel="canonical" href="${esc(abs(canonical))}">` : ''}
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${esc(cfg.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
${image && siteUrl && !/\.svg$/i.test(image) ? `<meta property="og:image" content="${esc(abs(image))}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#FBF8F2">
<link rel="icon" href="${root}assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,600;1,7..72,400&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${root}assets/style.css">
${ld}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap bar">
    <a class="brand" href="${root}" aria-label="${esc(cfg.name)} home">${logoSvg}<span class="wordmark">Choice<span>Between</span></span></a>
    <nav class="nav" aria-label="Main">
      <a href="${root}"${cur('home')}>Home</a>
      <a href="${root}blog/"${cur('blog')}>Blog</a>
      <a href="${root}about/"${cur('about')}>About us</a>
      <a href="${root}contact/"${cur('contact')}>Contact us</a>
    </nav>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-footer">
  <div class="wrap foot">
    <a class="brand small" href="${root}">${logoSvg}<span class="wordmark">Choice<span>Between</span></span></a>
    <p>The Friendly Decision Maker. Helping people and businesses understand their options through simple, honest and relatable comparisons.</p>
    <p class="foot-links"><a href="${root}">Home</a><a href="${root}blog/">Blog</a><a href="${root}about/">About us</a><a href="${root}contact/">Contact us</a></p>
    <p class="copy">&copy; ${new Date().getFullYear()} ${esc(cfg.name)}</p>
  </div>
</footer>
</body>
</html>
`;
}

function card(a, root) {
  const img = a.featureImage && a.featureImage.src
    ? `<div class="thumb"><img src="${root}${esc(a.featureImage.src.replace(/^\//, ''))}" alt="" loading="lazy"></div>` : '<div class="thumb empty"></div>';
  return `<a class="card" data-cat="${esc(slugify(a.category || ''))}" href="${root}articles/${esc(a.slug)}/">
  ${img}
  <div class="card-body">
    ${a.category ? `<span class="chip">${esc(a.category)}</span>` : ''}
    <span class="meta">${fmtDate(a.date)} &middot; ${readTime(a)} min read</span>
    <h3>${esc(a.title)}</h3>
    <p>${esc(a.excerpt || '')}</p>
    <span class="more">Read the comparison <span aria-hidden="true">&rarr;</span></span>
  </div>
</a>`;
}

function readTime(a) {
  return Math.max(1, Math.round(strip(a.body || '').split(' ').length / 220));
}

function processBody(html, root) {
  const toc = [];
  const used = {};
  let out = String(html || '');
  out = out.replace(/(src|href)="img\//g, `$1="${root}img/`);
  out = out.replace(/<img(?![^>]*\sloading=)/g, '<img loading="lazy"');
  out = out.replace(/<h([23])([^>]*)>([\s\S]*?)<\/h\1>/g, (m, lvl, attrs, inner) => {
    let id = slugify(inner);
    used[id] = (used[id] || 0) + 1;
    if (used[id] > 1) id += '-' + used[id];
    if (lvl === '2') toc.push({ id, text: strip(inner) });
    return `<h${lvl} id="${id}">${inner}</h${lvl}>`;
  });
  out = out.replace(/<table/g, '<div class="table-wrap"><table').replace(/<\/table>/g, '</table></div>');
  out = out.replace(/<a\s+([^>]*href="https?:\/\/[^"]*"[^>]*)>/g, (m, attrs) => (/rel=/.test(attrs) ? m : `<a ${attrs} rel="noopener">`));
  return { html: out, toc };
}

function write(rel, content) {
  const f = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
}

// ---------- build ----------
// empty the folder but keep it: on Windows, removing and re-creating a folder that is open elsewhere fails with EPERM
fs.mkdirSync(OUT, { recursive: true });
for (const n of fs.readdirSync(OUT)) fs.rmSync(path.join(OUT, n), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
fs.cpSync(path.join(ROOT, 'assets'), path.join(OUT, 'assets'), { recursive: true });
fs.cpSync(path.join(ROOT, 'admin'), path.join(OUT, 'admin'), { recursive: true });
fs.cpSync(path.join(ROOT, 'content', 'img'), path.join(OUT, 'img'), { recursive: true });
write('admin/articles.json', JSON.stringify(articles)); // lets the dashboard list existing articles

// ---------- shared bits ----------
const cats = {};
for (const a of articles) if (a.category) (cats[a.category] = cats[a.category] || []).push(a);
const catList = Object.keys(cats);
const ctaBand = (root) => `
<section class="wrap"><div class="cta-band">
  <div><h2>Stuck Between Two Choices?</h2><p>Can't decide between two tools, platforms or services? Tell us what you're comparing. Your suggestion could become our next comparison.</p></div>
  <a class="btn light" href="${root}contact/">Suggest Your Comparison</a>
</div></section>`;

// Home
{
  const root = './';
  const first = articles[0];
  const withQuick = articles.filter((a) => a.quick);
  const verdict = first && first.quick ? `
      <div class="verdict" aria-hidden="true">
        <p class="v-label">A Quick Look Before You Decide</p>
        <p class="v-title">${esc(first.quick.a.name)} <span>vs</span> ${esc(first.quick.b.name)}: Which One Sounds More Like You?</p>
        <div class="v-row a"><b>${esc(first.quick.a.name)}</b><span>${esc(first.quick.a.text)}</span></div>
        <div class="v-row b"><b>${esc(first.quick.b.name)}</b><span>${esc(first.quick.b.text)}</span></div>
      </div>` : '';
  const body = `
<section class="hero">
  <div class="wrap hero-in">
    <div class="hero-copy">
      <p class="eyebrow">The Friendly Decision Maker</p>
      <h1>Two choices.<br>Different strengths.<br><em>One that makes sense for you.</em></h1>
      <p class="lead">${esc(cfg.description)}</p>
      <div class="hero-btns">
        <a class="btn" href="${root}blog/">Explore Your Choices</a>
        <a class="btn ghost" href="#how">How We Help You Decide</a>
      </div>
      <ul class="stats">
        <li><b>${articles.length}</b><span>in-depth comparisons</span></li>
        <li><b>${catList.length}</b><span>topics covered</span></li>
        <li><b>Plain</b><span>language, no jargon</span></li>
      </ul>
    </div>
    <div class="hero-art">
      <span class="orb o1"></span><span class="orb o2"></span><span class="orb o3"></span>
      ${verdict}
    </div>
  </div>
</section>

${first ? `<section class="wrap featured">
  <p class="kicker">Fresh From Our Comparison Desk</p>
  <a class="feat-card" href="${root}articles/${esc(first.slug)}/">
    ${first.featureImage && first.featureImage.src ? `<div class="feat-img"><img src="${root}${esc(first.featureImage.src)}" alt=""></div>` : ''}
    <div class="feat-body">
      ${first.category ? `<span class="chip">${esc(first.category)}</span>` : ''}
      <h2>${esc(first.title)}</h2>
      <p>${esc(first.excerpt || '')}</p>
      <span class="more">Read the comparison <span aria-hidden="true">&rarr;</span></span>
    </div>
  </a>
</section>` : ''}

${withQuick.length ? `<section class="wrap picks">
  <div class="sec-head"><h2>Which Option Fits Your Situation?</h2><p>Not everyone needs the same things. Explore our quick recommendations to see which option matches your goals, preferences or business needs.</p></div>
  <div class="pick-grid">${withQuick.map((a) => `
    <a class="pick" href="${root}articles/${esc(a.slug)}/">
      <h3>${esc(a.quick.a.name)} vs ${esc(a.quick.b.name)}</h3>
      <div class="opt a"><b>Choose ${esc(a.quick.a.name)} if</b><span>${esc(a.quick.a.text)}</span></div>
      <div class="opt b"><b>Choose ${esc(a.quick.b.name)} if</b><span>${esc(a.quick.b.text)}</span></div>
      <span class="more">Full comparison <span aria-hidden="true">&rarr;</span></span>
    </a>`).join('')}
  </div>
</section>` : ''}

${catList.length ? `<section class="wrap topics">
  <div class="sec-head"><h2>Explore Choices By Category</h2></div>
  <div class="topic-grid">${catList.map((k, i) => `
    <a class="topic t${i % 3}" href="${root}blog/?cat=${esc(slugify(k))}">
      <span class="count">${cats[k].length}</span>
      <h3>${esc(k)}</h3>
      <p>${esc((cfg.categories || {})[k] || '')}</p>
    </a>`).join('')}
  </div>
</section>` : ''}

<section class="how" id="how">
  <div class="wrap">
    <div class="sec-head"><h2>How We Help You Make Better Choices</h2><p>We don't believe in complicated comparisons. We look at what actually matters, explain the differences and help you understand which option suits your needs.</p></div>
    <ol class="steps">
      <li><span class="n">1</span><h3>First, Get a Clear Answer</h3><p>Nobody wants to read an entire article just to find out which option might be better. We give you the main takeaway upfront.</p></li>
      <li><span class="n">2</span><h3>Understand What Makes Them Different</h3><p>We explain the important differences, from pricing and features to flexibility and everyday use, without unnecessary technical language.</p></li>
      <li><span class="n">3</span><h3>Find Out Which One Suits You</h3><p>Some options are better for beginners, others for professionals or growing businesses. We help you understand where you fit and which choice makes more sense.</p></li>
    </ol>
  </div>
</section>

<section class="wrap listing" id="articles">
  <div class="sec-head row"><h2>Recently Compared</h2><a class="more" href="${root}blog/">Explore All Comparisons <span aria-hidden="true">&rarr;</span></a></div>
  ${articles.length ? `<div class="grid">${articles.map((a) => card(a, root)).join('')}</div>` : '<p class="empty-note">New comparisons are on the way.</p>'}
</section>
${ctaBand(root)}`;
  write('index.html', layout({
    root, nav: 'home', title: cfg.name, desc: cfg.description, canonical: '', body,
    jsonld: [{ '@context': 'https://schema.org', '@type': 'WebSite', name: cfg.name, description: cfg.description, ...(siteUrl ? { url: siteUrl + '/' } : {}) }],
  }));
}

// Blog
{
  const root = '../';
  const body = `
<section class="wrap page-head">
  <p class="eyebrow">Blog</p>
  <h1>All comparisons</h1>
  <p class="lead">Honest, plain-language breakdowns of popular tools and platforms. Pick a topic or just scroll.</p>
  ${catList.length ? `<div class="filters" id="filters" role="group" aria-label="Filter by topic">
    <button type="button" class="on" data-cat="">All</button>
    ${catList.map((k) => `<button type="button" data-cat="${esc(slugify(k))}">${esc(k)}</button>`).join('')}
  </div>` : ''}
</section>
<section class="wrap listing">
  <div class="grid" id="postGrid">${articles.map((a) => card(a, root)).join('')}</div>
  <p class="empty-note" id="noPosts" hidden>Nothing in this topic yet.</p>
</section>
${ctaBand(root)}
<script>
(function(){
  var f=document.getElementById('filters'); if(!f) return;
  var cards=[].slice.call(document.querySelectorAll('#postGrid .card')), btns=[].slice.call(f.querySelectorAll('button'));
  function show(c){ var n=0; cards.forEach(function(x){ var ok=!c||x.dataset.cat===c; x.hidden=!ok; if(ok)n++; });
    btns.forEach(function(b){ b.classList.toggle('on', b.dataset.cat===c); }); document.getElementById('noPosts').hidden=n>0; }
  f.addEventListener('click',function(e){ var b=e.target.closest('button'); if(b) show(b.dataset.cat); });
  var q=new URLSearchParams(location.search).get('cat'); if(q) show(q);
})();
</script>`;
  write('blog/index.html', layout({ root, nav: 'blog', title: 'Blog', desc: `All ${cfg.name} comparisons in one place.`, canonical: 'blog/', body }));
}

// About us
{
  const root = '../';
  const body = `
<section class="wrap page-head">
  <p class="eyebrow">About us</p>
  <h1>We help you choose, not just compare.</h1>
  <p class="lead">Choosing between two good options is harder than choosing between a good one and a bad one. Every tool has fans, every review sounds sure of itself, and you still can't tell which one is right for <em>you</em>.</p>
</section>
<section class="wrap about-body">
  <div class="prose">
    <p>${esc(cfg.name)} exists to close that gap. Each article explains both options in everyday language, shows where they really differ, and says who each one suits, whether you're a first-timer, a small business owner or part of a growing team.</p>
    <p>We keep things practical. When one option is clearly better for a certain kind of person, we say so plainly. When it's a close call, we tell you what to try before you decide.</p>
  </div>
  <div class="values">
    <div class="value"><span class="n">01</span><h3>Plain words</h3><p>No jargon walls. If a term needs explaining, we explain it with an example.</p></div>
    <div class="value"><span class="n">02</span><h3>A clear answer</h3><p>Every comparison opens with a short answer, then backs it up.</p></div>
    <div class="value"><span class="n">03</span><h3>Built around you</h3><p>We match options to types of people and businesses, not to feature checklists.</p></div>
    <div class="value"><span class="n">04</span><h3>Always check the source</h3><p>Prices and features change. We point you to the official pages before you spend money.</p></div>
  </div>
  <div class="prose">
    <h2>What you'll find here</h2>
    <p>So far we've published ${articles.length} comparisons across ${catList.length} topics: ${catList.map(esc).join(', ')}. More are on the way.</p>
    <p>Have a pair of options you'd like us to untangle? <a href="${root}contact/">Send us a note</a>.</p>
  </div>
</section>
${ctaBand(root)}`;
  write('about/index.html', layout({ root, nav: 'about', title: 'About us', desc: `What ${cfg.name} is, and how its comparisons help you choose.`, canonical: 'about/', body }));
}

// Contact us
{
  const root = '../';
  const mail = cfg.contactEmail || '';
  const body = `
<section class="wrap page-head">
  <p class="eyebrow">Contact us</p>
  <h1>Say hello</h1>
  <p class="lead">Want a comparison covered, spotted something out of date, or just have a question? We read every message.</p>
</section>
<section class="wrap contact-grid">
  <form class="contact-form" id="cform" ${cfg.contactEndpoint ? `data-endpoint="${esc(cfg.contactEndpoint)}"` : ''} data-mail="${esc(mail)}">
    <label>Your name<input name="name" type="text" required autocomplete="name"></label>
    <label>Your email<input name="email" type="email" required autocomplete="email"></label>
    <label>What is this about?
      <select name="topic">
        <option>Suggest a comparison</option>
        <option>Correction or update</option>
        <option>General question</option>
      </select>
    </label>
    <label>Message<textarea name="message" rows="6" required></textarea></label>
    <button class="btn" type="submit">Send message</button>
    <p class="form-msg" id="formMsg" role="status" aria-live="polite"></p>
  </form>
  <aside class="contact-side">
    <div class="side-card"><h3>Suggest a comparison</h3><p>Tell us the two options you're stuck between and who you are, such as a freelancer, a shop owner or a team lead.</p></div>
    <div class="side-card"><h3>Spotted a mistake?</h3><p>Prices and features change fast. If something looks out of date, let us know which article and we'll fix it.</p></div>
    ${mail ? `<div class="side-card"><h3>Email</h3><p><a href="mailto:${esc(mail)}">${esc(mail)}</a></p></div>` : ''}
  </aside>
</section>
<script>
(function(){
  var f=document.getElementById('cform'), m=document.getElementById('formMsg');
  f.addEventListener('submit',function(e){
    e.preventDefault();
    var d=Object.fromEntries(new FormData(f).entries()), ep=f.dataset.endpoint;
    if(ep){
      fetch(ep,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(d)})
        .then(function(r){ if(!r.ok) throw 0; f.reset(); m.textContent='Thanks, your message is on its way.'; })
        .catch(function(){ m.textContent='Something went wrong. Please try again in a moment.'; });
    } else if(f.dataset.mail){
      location.href='mailto:'+f.dataset.mail+'?subject='+encodeURIComponent(d.topic)+'&body='+encodeURIComponent(d.message+'\\n\\n'+d.name+' ('+d.email+')');
      m.textContent='Opening your email app...';
    }
  });
})();
</script>`;
  write('contact/index.html', layout({ root, nav: 'contact', title: 'Contact us', desc: `Get in touch with ${cfg.name}: suggest a comparison or report a correction.`, canonical: 'contact/', body }));
}

// Articles
for (const a of articles) {
  const root = '../../';
  const { html, toc } = processBody(a.body, root);
  const faqs = (a.faqs || []).filter((f) => f.q && f.a);
  const related = a.showRelated ? articles.filter((x) => x.slug !== a.slug).slice(0, 3) : [];
  const fi = a.featureImage && a.featureImage.src
    ? `<figure class="feature"><img src="${root}${esc(a.featureImage.src.replace(/^\//, ''))}" alt="${esc(a.featureImage.alt || '')}"></figure>` : '';
  const url = `articles/${a.slug}/`;
  const body = `
<article class="article">
  <header class="wrap article-head">
    <p class="crumbs"><a href="${root}">Home</a> <span aria-hidden="true">/</span> <a href="${root}blog/">Blog</a></p>
    <h1>${esc(a.title)}</h1>
    <p class="byline">${fmtDate(a.date)} &middot; ${readTime(a)} min read</p>
  </header>
  ${fi ? `<div class="wrap">${fi}</div>` : ''}
  <div class="wrap read">
    ${toc.length > 2 ? `<nav class="toc" aria-label="On this page"><p>On this page</p><ul>${toc.map((t) => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join('')}</ul></nav>` : ''}
    <div class="prose">${html}</div>
    ${a.note ? `<aside class="note"><strong>Note</strong>${paras(a.note)}</aside>` : ''}
    ${faqs.length ? `<section class="faqs" id="faqs"><h2>Frequently asked questions</h2>${faqs.map((f) => `<details><summary>${esc(f.q)}</summary><div>${paras(f.a)}</div></details>`).join('')}</section>` : ''}
  </div>
  ${related.length ? `<section class="wrap related"><h2 class="section-title">Keep reading</h2><div class="grid">${related.map((r) => card(r, root)).join('')}</div></section>` : ''}
</article>`;
  const img = a.featureImage && a.featureImage.src ? 'img/' + a.featureImage.src.replace(/^\/?img\//, '') : '';
  const jsonld = [{
    '@context': 'https://schema.org', '@type': 'Article', headline: a.title, description: a.excerpt || '',
    datePublished: a.date, dateModified: a.updated || a.date,
    ...(img && siteUrl ? { image: siteUrl + '/' + img } : {}),
    publisher: { '@type': 'Organization', name: cfg.name },
  }];
  if (faqs.length) jsonld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
  write(`articles/${a.slug}/index.html`, layout({ nav: 'blog', root, title: a.title, desc: a.excerpt || strip(a.body).slice(0, 155), canonical: url, body, type: 'article', image: img, jsonld }));
}

// 404 (absolute paths, works from any URL depth)
write('404.html', layout({
  root: basePath, title: 'Page not found', desc: 'That page does not exist.', canonical: '',
  body: `<section class="wrap page"><h1>Page not found</h1><p class="lead">The page you wanted isn't here. Try the <a href="${basePath}">home page</a>.</p></section>`,
}));

// robots + sitemap
write('robots.txt', `User-agent: *\nDisallow: /admin/\n${siteUrl ? `Sitemap: ${siteUrl}/sitemap.xml\n` : ''}`);
if (siteUrl) {
  const urls = ['', 'blog/', 'about/', 'contact/', ...articles.map((a) => `articles/${a.slug}/`)];
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${siteUrl}/${u}</loc></url>`).join('\n')}\n</urlset>\n`);
}

console.log(`Built ${articles.length} article(s) into ${OUT}`);
