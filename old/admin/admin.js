(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  };

  const BLANK = () => ({ title: '', slug: '', category: '', excerpt: '', date: '', featureImage: { src: '', alt: '' }, body: '', faqs: [], note: '', showRelated: true, _remote: false });
  let art = BLANK();
  let slugTouched = false;
  let savedRange = null;

  // ---------- helpers ----------
  const slugify = (s) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  const today = () => new Date().toISOString().slice(0, 10);
  const toB64 = (str) => { const b = new TextEncoder().encode(str); let s = ''; b.forEach((x) => (s += String.fromCharCode(x))); return btoa(s); };
  const fromB64 = (b64) => { const s = atob(b64.replace(/\s/g, '')); const b = Uint8Array.from(s, (c) => c.charCodeAt(0)); return new TextDecoder().decode(b); };
  const fix = (h) => h.replace(/(src|href)="img\//g, '$1="../img/');       // site path -> admin preview path
  const unfix = (h) => h.replace(/(src|href)="\.\.\/img\//g, '$1="img/'); // admin preview path -> site path

  function status(msg, type = 'ok') {
    const el = $('status');
    el.textContent = msg; el.className = 'status show ' + type;
    if (msg) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  const clearStatus = () => { $('status').className = 'status'; };

  // ---------- sanitizer (keeps pasted content clean) ----------
  const ALLOWED = new Set(['P','H2','H3','H4','UL','OL','LI','STRONG','EM','A','IMG','BLOCKQUOTE','TABLE','THEAD','TBODY','TR','TH','TD','BR','HR','CODE','PRE']);
  const BLOCKS = new Set(['P','H2','H3','H4','UL','OL','LI','BLOCKQUOTE','TABLE','DIV','HR','PRE']);
  const DROP = new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','META','LINK','NOSCRIPT']);
  function cleanNode(node) {
    [...node.childNodes].forEach((ch) => {
      if (ch.nodeType === 3) return;
      if (ch.nodeType !== 1) { ch.remove(); return; }
      let tag = ch.tagName;
      if (DROP.has(tag)) { ch.remove(); return; }
      cleanNode(ch);
      if (tag === 'B') tag = 'STRONG'; else if (tag === 'I') tag = 'EM'; else if (tag === 'H1') tag = 'H2'; else if (tag === 'H5' || tag === 'H6') tag = 'H4';
      else if (tag === 'DIV') tag = [...ch.children].some((c) => BLOCKS.has(c.tagName)) ? 'UNWRAP' : 'P';
      if (!ALLOWED.has(tag)) { while (ch.firstChild) node.insertBefore(ch.firstChild, ch); ch.remove(); return; }
      const out = document.createElement(tag);
      if (tag === 'A') {
        const h = ch.getAttribute('href') || '';
        if (/^(https?:|mailto:|\/|#|\.\.?\/)/i.test(h)) out.setAttribute('href', h);
        if (ch.getAttribute('target') === '_blank') { out.setAttribute('target', '_blank'); out.setAttribute('rel', 'noopener'); }
      }
      if (tag === 'IMG') {
        const s = ch.getAttribute('src') || '';
        if (!/^(https?:|data:image\/|\.\.?\/|img\/)/i.test(s)) { ch.remove(); return; }
        out.setAttribute('src', s); out.setAttribute('alt', ch.getAttribute('alt') || '');
      }
      while (ch.firstChild) out.appendChild(ch.firstChild);
      node.replaceChild(out, ch);
    });
  }
  function sanitize(html) {
    const doc = new DOMParser().parseFromString('<body>' + html + '</body>', 'text/html');
    cleanNode(doc.body);
    // wrap loose text at the top level in paragraphs
    const frag = document.createElement('div');
    let p = null;
    [...doc.body.childNodes].forEach((n) => {
      const isBlock = n.nodeType === 1 && BLOCKS.has(n.tagName);
      if (isBlock) { p = null; frag.appendChild(n); }
      else if (n.nodeType === 3 && !n.textContent.trim()) { if (p) p.appendChild(n); }
      else { if (!p) { p = document.createElement('p'); frag.appendChild(p); } p.appendChild(n); }
    });
    return frag.innerHTML.replace(/<p>(\s|<br>)*<\/p>/g, '').trim();
  }

  // ---------- editor ----------
  const body = $('body');
  try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch {}
  body.addEventListener('paste', (e) => {
    e.preventDefault();
    const html = e.clipboardData.getData('text/html');
    const text = e.clipboardData.getData('text/plain');
    const out = html ? sanitize(html) : text.split(/\n{2,}/).map((t) => '<p>' + t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>') + '</p>').join('');
    document.execCommand('insertHTML', false, out);
  });
  const rememberRange = () => { const s = getSelection(); if (s.rangeCount && body.contains(s.anchorNode)) savedRange = s.getRangeAt(0).cloneRange(); };
  const restoreRange = () => { body.focus(); if (savedRange) { const s = getSelection(); s.removeAllRanges(); s.addRange(savedRange); } };
  document.addEventListener('selectionchange', rememberRange);

  const insertTable = () => {
    const cell = (t, tag) => `<${tag}>${t}</${tag}>`;
    const head = '<tr>' + ['Feature', 'Option A', 'Option B'].map((t) => cell(t, 'th')).join('') + '</tr>';
    const row = '<tr>' + ['', '', ''].map(() => cell('&nbsp;', 'td')).join('') + '</tr>';
    document.execCommand('insertHTML', false, `<table><thead>${head}</thead><tbody>${row}${row}${row}</tbody></table><p><br></p>`);
  };
  $('toolbar').addEventListener('mousedown', (e) => e.preventDefault()); // keep selection
  $('toolbar').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const c = b.dataset.cmd; restoreRange();
    const ex = (cmd, v) => document.execCommand(cmd, false, v);
    if (c === 'h2' || c === 'h3') ex('formatBlock', c);
    else if (c === 'p') ex('formatBlock', 'p');
    else if (c === 'bold') ex('bold');
    else if (c === 'italic') ex('italic');
    else if (c === 'ul') ex('insertUnorderedList');
    else if (c === 'ol') ex('insertOrderedList');
    else if (c === 'quote') { const inQ = getSelection().anchorNode && (getSelection().anchorNode.parentElement || {}).closest && getSelection().anchorNode.parentElement.closest('blockquote'); ex('formatBlock', inQ ? 'p' : 'blockquote'); }
    else if (c === 'unlink') ex('unlink');
    else if (c === 'undo') ex('undo');
    else if (c === 'redo') ex('redo');
    else if (c === 'table') insertTable();
    else if (c === 'link') { $('linkUrl').value = 'https://'; $('linkNew').checked = false; $('linkDlg').showModal(); $('linkUrl').select(); }
    else if (c === 'image') { $('imgFile').value = ''; $('imgUrl').value = ''; $('imgAlt').value = ''; $('imgDlg').showModal(); }
    queueAutosave();
  });
  body.addEventListener('input', queueAutosave);

  $('linkForm').addEventListener('submit', (e) => {
    if (e.submitter && e.submitter.value !== 'ok') return;
    e.preventDefault(); $('linkDlg').close();
    const url = $('linkUrl').value.trim(); if (!url) return;
    restoreRange();
    const sel = getSelection();
    if (sel.isCollapsed) document.execCommand('insertHTML', false, `<a href="${url.replace(/"/g, '&quot;')}">${url.replace(/</g, '&lt;')}</a>`);
    else document.execCommand('createLink', false, url);
    if ($('linkNew').checked) body.querySelectorAll(`a[href="${CSS.escape(url)}"]`).forEach((a) => { a.target = '_blank'; a.rel = 'noopener'; });
    queueAutosave();
  });

  // Resize big photos so articles stay light. SVG/GIF are kept as they are.
  function fileToDataUri(file, maxW = 1600) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onerror = reject;
      fr.onload = () => {
        if (/svg|gif/.test(file.type)) return resolve(fr.result);
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const k = Math.min(1, maxW / img.width);
          const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.84));
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  $('imgForm').addEventListener('submit', async (e) => {
    if (e.submitter && e.submitter.value !== 'ok') return;
    e.preventDefault(); $('imgDlg').close();
    const file = $('imgFile').files[0]; const url = $('imgUrl').value.trim();
    const alt = $('imgAlt').value.trim().replace(/"/g, '&quot;');
    let src = url;
    try { if (file) src = await fileToDataUri(file); } catch { return status('Could not read that image.', 'err'); }
    if (!src) return;
    restoreRange();
    document.execCommand('insertHTML', false, `<img src="${src}" alt="${alt}"><p><br></p>`);
    queueAutosave();
  });

  // ---------- feature image ----------
  function renderFeature() {
    const has = !!art.featureImage.src;
    $('featurePreview').hidden = !has; $('featureEmpty').hidden = has; $('featureRemove').hidden = !has;
    if (has) $('featurePreview').src = fix(art.featureImage.src);
    $('featureAlt').value = art.featureImage.alt || '';
  }
  $('featureChoose').onclick = () => $('featureFile').click();
  $('featureFile').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { art.featureImage.src = await fileToDataUri(f, 1400); } catch { return status('Could not read that image.', 'err'); }
    renderFeature(); queueAutosave();
  };
  $('featureRemove').onclick = () => { art.featureImage = { src: '', alt: '' }; renderFeature(); queueAutosave(); };
  $('featureAlt').oninput = (e) => { art.featureImage.alt = e.target.value; queueAutosave(); };

  // ---------- FAQs ----------
  function renderFaqs() {
    const box = $('faqList'); box.innerHTML = '';
    if (!art.faqs.length) { box.innerHTML = '<p class="hint">No questions yet.</p>'; return; }
    art.faqs.forEach((f, i) => {
      const d = document.createElement('div'); d.className = 'faq';
      d.innerHTML = `<div class="top"><span>Question ${i + 1}</span><button type="button">Remove</button></div>
        <input class="input" type="text" placeholder="Question" aria-label="Question ${i + 1}">
        <textarea class="input" rows="3" placeholder="Answer" aria-label="Answer ${i + 1}"></textarea>`;
      const [q, a] = d.querySelectorAll('input,textarea'); q.value = f.q; a.value = f.a;
      q.oninput = () => { f.q = q.value; queueAutosave(); };
      a.oninput = () => { f.a = a.value; queueAutosave(); };
      d.querySelector('button').onclick = () => { art.faqs.splice(i, 1); renderFaqs(); queueAutosave(); };
      box.appendChild(d);
    });
  }
  $('addFaq').onclick = () => { art.faqs.push({ q: '', a: '' }); renderFaqs(); box_focusLast(); };
  const box_focusLast = () => { const l = $('faqList').querySelectorAll('.faq'); const x = l[l.length - 1]; if (x) x.querySelector('input').focus(); };

  // ---------- form <-> state ----------
  function loadIntoForm() {
    $('title').value = art.title; $('slug').value = art.slug; $('excerpt').value = art.excerpt || ''; $('category').value = art.category || '';
    body.innerHTML = fix(art.body || ''); $('note').value = art.note || '';
    $('related').checked = !!art.showRelated; $('relatedText').textContent = art.showRelated ? 'On' : 'Off';
    $('deleteBtn').hidden = !art._remote;
    slugTouched = !!art.slug;
    renderFeature(); renderFaqs(); renderLists();
  }
  function readForm() {
    art.title = $('title').value.trim(); art.slug = slugify($('slug').value) || slugify(art.title);
    art.excerpt = $('excerpt').value.trim(); art.category = $('category').value.trim(); art.note = $('note').value.trim();
    art.showRelated = $('related').checked;
    art.body = sanitize(body.innerHTML);
    return art;
  }
  $('title').addEventListener('input', () => { if (!slugTouched) $('slug').value = slugify($('title').value); queueAutosave(); });
  $('slug').addEventListener('input', () => { slugTouched = true; queueAutosave(); });
  ['excerpt', 'note', 'category'].forEach((id) => $(id).addEventListener('input', queueAutosave));
  $('related').addEventListener('change', () => { $('relatedText').textContent = $('related').checked ? 'On' : 'Off'; queueAutosave(); });

  let timer;
  function queueAutosave() { clearTimeout(timer); timer = setTimeout(() => { readFormSoft(); store.set('cb_current', art); }, 600); }
  function readFormSoft() { try { readForm(); } catch {} }

  // ---------- drafts ----------
  const drafts = () => store.get('cb_drafts', {});
  function saveDraft() {
    readForm();
    if (!art.title) return status('Add a title first.', 'err');
    const d = drafts(); const key = art.slug || slugify(art.title); d[key] = { ...art, slug: key, date: art.date || today() };
    if (!store.set('cb_drafts', d)) return status('Browser storage is full. Try fewer or smaller images, or publish instead.', 'err');
    art.slug = key; $('slug').value = key; renderLists(); status('Draft saved on this device.');
  }
  $('saveDraft').onclick = saveDraft;

  // ---------- Repository (GitHub or GitLab) ----------
  const cfg = () => {
    const c = store.get('cb_gl', { platform: 'github', host: 'https://gitlab.com', project: 'ChoiceBetween/ChoiceBetween', branch: 'main' });
    let token = ''; try { token = sessionStorage.getItem('cb_token') || ''; } catch {}
    return { platform: 'github', ...c, token };
  };
  let local = false; // true when running through scripts/serve.js on this computer
  const configured = () => { const c = cfg(); return c.project && c.token; };
  let bundled = null; // articles included in the last build (read-only fallback)
  const loadBundled = async () => bundled || (bundled = await (await fetch('articles.json', { cache: 'no-store' })).json());
  const localApi = async (url, opts) => { const r = await fetch(url, { cache: 'no-store', ...opts }); if (!r.ok) await fail(r); return r.json(); };
  const fail = async (r) => {
    let m = r.status + ''; try { const j = await r.json(); m = j.message || j.error || m; if (typeof m === 'object') m = JSON.stringify(m); } catch {}
    const err = new Error(m); err.status = r.status; throw err;
  };
  const ref = () => encodeURIComponent(cfg().branch);
  const repo = {
    async call(path, opts = {}) {
      const c = cfg();
      let url, headers;
      if (c.platform === 'github') {
        url = `https://api.github.com/repos/${c.project}${path}`;
        headers = { Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json' };
      } else {
        url = `${c.host.replace(/\/$/, '')}/api/v4/projects/${encodeURIComponent(c.project)}${path}`;
        headers = { 'PRIVATE-TOKEN': c.token };
      }
      const r = await fetch(url, { ...opts, headers: { 'Content-Type': 'application/json', ...headers, ...(opts.headers || {}) } });
      if (!r.ok) await fail(r);
      return r.status === 204 ? null : r.json();
    },
    // names of files in content/articles
    async list() {
      if (local) return localApi('../api/articles');
      if (!configured()) return (await loadBundled()).map((a) => a.slug + '.json');
      if (cfg().platform === 'github') return (await this.call(`/contents/content/articles?ref=${ref()}`)).map((t) => t.name);
      return (await this.call(`/repository/tree?path=content/articles&ref=${ref()}&per_page=100`)).map((t) => t.name);
    },
    // returns { text, sha } or null when the file does not exist
    async read(p) {
      if (!local && !configured()) { const a = (await loadBundled()).find((x) => p === `content/articles/${x.slug}.json`); return a ? { text: JSON.stringify(a) } : null; }
      try {
        if (local) return await localApi('../api/file?path=' + encodeURIComponent(p));
        if (cfg().platform === 'github') { const f = await this.call(`/contents/${p}?ref=${ref()}`); return { text: fromB64(f.content), sha: f.sha }; }
        const f = await this.call(`/repository/files/${encodeURIComponent(p)}?ref=${ref()}`); return { text: fromB64(f.content), sha: f.blob_id };
      } catch (e) { if (e.status === 404) return null; throw e; }
    },
    // writes: [{ path, b64 }] (article last), deletes: [path]
    async commit(message, writes, deletes = []) {
      if (local) return localApi('../api/commit', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg().token }, body: JSON.stringify({ writes, deletes }) });
      const c = cfg();
      if (c.platform === 'github') {
        for (const w of writes) {
          const cur = await this.read(w.path);
          await this.call(`/contents/${w.path}`, { method: 'PUT', body: JSON.stringify({ message, content: w.b64, branch: c.branch, ...(cur ? { sha: cur.sha } : {}) }) });
        }
        for (const d of deletes) {
          const cur = await this.read(d); if (!cur) continue;
          await this.call(`/contents/${d}`, { method: 'DELETE', body: JSON.stringify({ message, sha: cur.sha, branch: c.branch }) });
        }
        return;
      }
      const actions = [];
      for (const w of writes) actions.push({ action: (await this.read(w.path)) ? 'update' : 'create', file_path: w.path, content: w.b64, encoding: 'base64' });
      for (const d of deletes) actions.push({ action: 'delete', file_path: d });
      await this.call('/repository/commits', { method: 'POST', body: JSON.stringify({ branch: c.branch, commit_message: message, actions }) });
    },
  };
  async function loadRemoteList() {
    const ul = $('remoteList');
    try {
      const files = (await repo.list()).filter((n) => n.endsWith('.json')).map((n) => ({ name: n }));
      ul.innerHTML = '';
      if (!files.length) ul.innerHTML = '<li class="hint">Nothing published yet.</li>';
      files.forEach((f) => {
        const li = document.createElement('li'); const b = document.createElement('button');
        b.type = 'button'; b.textContent = f.name.replace(/\.json$/, '').replace(/-/g, ' ');
        b.dataset.slug = f.name.replace(/\.json$/, '');
        if (art._remote && art.slug === b.dataset.slug) b.className = 'active';
        b.onclick = () => openRemote(b.dataset.slug);
        li.appendChild(b); ul.appendChild(li);
      });
    } catch (e) { ul.innerHTML = `<li class="hint">Could not load list (${e.message}).</li>`; }
  }
  async function openRemote(slug) {
    try {
      status('Opening article...');
      const f = await repo.read('content/articles/' + slug + '.json'); if (!f) throw new Error('file not found');
      art = { ...BLANK(), ...JSON.parse(f.text), _remote: true };
      loadIntoForm(); clearStatus(); window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) { status('Could not open the article: ' + e.message, 'err'); }
  }
  function renderLists() {
    const ul = $('draftList'); const d = drafts(); const keys = Object.keys(d);
    ul.innerHTML = keys.length ? '' : '<li class="hint">No drafts yet.</li>';
    keys.forEach((k) => {
      const li = document.createElement('li'); const b = document.createElement('button');
      b.type = 'button'; b.textContent = d[k].title || k; if (!art._remote && art.slug === k) b.className = 'active';
      b.onclick = () => { art = { ...BLANK(), ...d[k], _remote: false }; loadIntoForm(); clearStatus(); };
      li.appendChild(b); ul.appendChild(li);
    });
  }

  // Build the JSON that goes to the repository: inline images become real files.
  function prepare() {
    readForm();
    const slug = art.slug; const files = []; let n = 0; const tag = Date.now().toString(36);
    const extract = (html) => html.replace(/(src=")data:image\/([a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)(")/gi, (m, a, type, data, z) => {
      const ext = type.startsWith('svg') ? 'svg' : type === 'jpeg' ? 'jpg' : type;
      const name = `${slug}-${tag}-${++n}.${ext}`;
      files.push({ path: 'content/img/' + name, content: data });
      return `${a}img/${name}${z}`;
    });
    const out = {
      title: art.title, slug, date: art.date || today(), ...(art.date ? { updated: today() } : {}),
      category: art.category || undefined, ...(art.quick ? { quick: art.quick } : {}),
      excerpt: art.excerpt || autoExcerpt(art.body),
      featureImage: { src: '', alt: art.featureImage.alt || '' },
      body: '', faqs: art.faqs.filter((f) => f.q.trim() && f.a.trim()), note: art.note, showRelated: art.showRelated, draft: false,
    };
    let fsrc = unfix(art.featureImage.src || '');
    if (fsrc.startsWith('data:')) { const w = extract(`src="${fsrc}"`); fsrc = w.slice(5, -1); }
    out.featureImage.src = fsrc;
    out.body = extract(unfix(art.body));
    return { json: out, files };
  }
  function autoExcerpt(html) {
    const d = document.createElement('div'); d.innerHTML = html; const p = d.querySelector('p');
    const t = (p ? p.textContent : d.textContent).replace(/\s+/g, ' ').trim();
    return t.length > 160 ? t.slice(0, 157).replace(/\s\S*$/, '') + '...' : t;
  }
  function validate() {
    readForm();
    if (!art.title) { status('Please add a title.', 'err'); return false; }
    if (!art.slug) { status('Please add a link (slug).', 'err'); return false; }
    if (!art.body) { status('The article content is empty.', 'err'); return false; }
    return true;
  }
  $('publishBtn').onclick = async () => {
    if (!validate()) return;
    if (!configured()) { return status('Please sign in with your token again.', 'err'); }
    const btn = $('publishBtn'); btn.disabled = true; btn.textContent = 'Publishing...';
    try {
      const { json, files } = prepare();
      const path = `content/articles/${json.slug}.json`;
      const exists = !!(await repo.read(path));
      const writes = files.map((f) => ({ path: f.path, b64: f.content }));
      writes.push({ path, b64: toB64(JSON.stringify(json, null, 2) + '\n') });
      await repo.commit(`${exists ? 'Update' : 'Add'} article: ${json.title}`, writes);
      art = { ...BLANK(), ...json, _remote: true };
      const d = drafts(); delete d[json.slug]; store.set('cb_drafts', d); store.set('cb_current', null);
      loadIntoForm(); loadRemoteList();
      status(local ? 'Saved to your project and rebuilt. Commit and push to update the live site.' : 'Published. The site updates in a minute or two, once the build finishes.');
    } catch (e) {
      status('Publish failed: ' + e.message + (e.status === 401 ? ' (check your token)' : ''), 'err');
    } finally { btn.disabled = false; btn.textContent = publishLabel(); }
  };
  $('deleteBtn').onclick = async () => {
    if (!configured()) { return status('Please sign in with your token again.', 'err'); }
    if (!art._remote || !confirm(`Delete "${art.title}" from the site? This cannot be undone from here.`)) return;
    try {
      await repo.commit(`Remove article: ${art.title}`, [], [`content/articles/${art.slug}.json`]);
      art = BLANK(); loadIntoForm(); loadRemoteList(); status('Article removed. The site updates shortly.');
    } catch (e) { status('Could not delete: ' + e.message, 'err'); }
  };
  $('downloadJson').onclick = () => {
    if (!validate()) return;
    const { json } = prepare();
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' }));
    a.download = json.slug + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    status('Downloaded. Put the file in content/articles/ in your project to publish it by hand.');
  };

  // ---------- settings ----------
  const syncPlatform = () => { $('hostRow').hidden = $('setPlatform').value !== 'gitlab'; };
  $('setPlatform').onchange = syncPlatform;
  $('openSettings').onclick = () => {
    const c = cfg(); $('setPlatform').value = c.platform; $('setHost').value = c.host; syncPlatform(); $('setProject').value = c.project; $('setBranch').value = c.branch;
    $('setDlg').showModal();
  };
  $('setForm').addEventListener('submit', (e) => {
    if (e.submitter && e.submitter.value !== 'ok') return;
    store.set('cb_gl', { platform: $('setPlatform').value, host: $('setHost').value.trim() || 'https://gitlab.com', project: $('setProject').value.trim().replace(/^\/|\/$/g, ''), branch: $('setBranch').value.trim() || 'main' });
    loadRemoteList();
  });

  $('newBtn').onclick = () => { if (confirm('Start a new article? Unsaved changes in this one will be lost.')) { art = BLANK(); store.set('cb_current', null); loadIntoForm(); clearStatus(); } };

  const publishLabel = () => (local ? 'Save to project' : 'Publish to site');

  // ---------- start ----------
  const saved = store.get('cb_current', null);
  if (saved && saved.title !== undefined) art = { ...BLANK(), ...saved };
  loadIntoForm();
  (async () => {
    if (['localhost', '127.0.0.1'].includes(location.hostname)) {
      try { local = !!(await localApi('../api/ping')).local; } catch {}
    }
    $('publishBtn').textContent = publishLabel();
    loadRemoteList();
  })();
  window.addEventListener('beforeunload', () => { readFormSoft(); store.set('cb_current', art); });
})();
