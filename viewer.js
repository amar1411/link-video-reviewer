// Link Video Reviewer — Made by Amar
const LIMIT = 1000;
let items = [];      // {url, status: 'pending' | 'kept' | 'removed'}
let idx = -1;
let undoStack = [];
const $ = id => document.getElementById(id);

/* ---------- storage ---------- */
async function load() {
  const d = await chrome.storage.local.get('lvr');
  if (d.lvr) { items = d.lvr.items || []; idx = d.lvr.idx ?? -1; }
  const s = await chrome.storage.local.get('lvrSide'); $('chkSide').checked = s.lvrSide !== false;
  renderList();
  if (idx >= 0 && items[idx]) show(idx); else renderStats();
}
function save() { chrome.storage.local.set({ lvr: { items, idx } }); }

/* ---------- link parsing ---------- */
function extractLinks(text) {
  const m = text.match(/https?:\/\/[^\s<>"'\)\],;]+/gi) || [];
  return m.map(s => s.replace(/[.\u200b]+$/, ''));
}
function addLinks(list) {
  const have = new Set(items.map(i => i.url));
  let added = 0, dup = 0, over = 0;
  for (const u of list) {
    if (have.has(u)) { dup++; continue; }
    if (items.length >= LIMIT) { over++; continue; }
    items.push({ url: u, status: 'pending' }); have.add(u); added++;
  }
  save(); renderList();
  if (idx < 0 && items.length) show(nextFrom(-1, 1));
  let msg = `${added} link add hui.`;
  if (dup) msg += ` ${dup} duplicate skip.`;
  if (over) msg += ` ${over} link limit (${LIMIT}) ki wajah se skip.`;
  alert(msg);
}

/* ---------- embed url ---------- */
function toEmbed(u) {
  try {
    const x = new URL(u);
    const h = x.hostname.replace(/^(www|m|mobile)\./, '');
    if (h === 'youtu.be') return yt(x.pathname.slice(1).split('/')[0]);
    if (h.endsWith('youtube.com')) {
      const p = x.pathname.split('/');
      let id = null;
      if (p[1] === 'shorts' || p[1] === 'embed' || p[1] === 'live') id = p[2];
      else if (p[1] === 'watch') id = x.searchParams.get('v');
      if (id) return yt(id);
    }
    if (h === 'instagram.com') {
      const m = x.pathname.match(/\/(reel|reels|p|tv)\/([^\/]+)/);
      if (m) return `https://www.instagram.com/${m[1] === 'reels' ? 'reel' : m[1]}/${m[2]}/embed/`;
    }
    if (h === 'facebook.com' || h === 'fb.com' || h === 'fb.watch') {
      const isVid = h === 'fb.watch' || /\/(videos|reel|watch)/.test(x.pathname);
      return `https://www.facebook.com/plugins/${isVid ? 'video' : 'post'}.php?href=${encodeURIComponent(u)}&show_text=false&autoplay=true&width=560`;
    }
  } catch (e) {}
  return u;
}
function yt(id) { return `https://www.youtube.com/embed/${id}?autoplay=1&rel=0&playsinline=1`; }

/* ---------- side window (asli Chrome window) ---------- */
let sideWin = null; // {winId, tabId}
async function openSide(url) {
  try {
    if (sideWin) {
      try { await chrome.windows.get(sideWin.winId); await chrome.tabs.update(sideWin.tabId, { url }); return; }
      catch (e) { sideWin = null; }
    }
    const W = screen.availWidth, H = screen.availHeight, L = screen.availLeft || 0, T = screen.availTop || 0;
    const half = Math.floor(W / 2);
    const cur = await chrome.windows.getCurrent();
    await chrome.windows.update(cur.id, { state: 'normal', left: L, top: T, width: half, height: H });
    const w = await chrome.windows.create({ url, type: 'popup', left: L + half, top: T, width: W - half, height: H, focused: false });
    sideWin = { winId: w.id, tabId: w.tabs[0].id };
    chrome.windows.update(cur.id, { focused: true });
  } catch (e) { console.error('side window error', e); }
}

/* ---------- navigation ---------- */
function nextFrom(from, dir) {
  for (let i = from + dir; i >= 0 && i < items.length; i += dir)
    if (items[i].status !== 'removed') return i;
  return -1;
}
function show(i) {
  if (i < 0 || i >= items.length) { idx = -1; stageEmpty('Sab links dekh li gayi. Ab "Excel Export" dabao.'); renderList(); save(); return; }
  idx = i;
  const it = items[i];
  const stage = $('stage');
  stage.innerHTML = '';
  if ($('chkSide').checked) {
    stage.innerHTML = `<div class="empty">▶ Video <b>side wali Chrome window</b> mein chal rahi hai.<br><br>Yahan se <b>✕ Hatao</b> ya <b>✓ Rakho</b> dabao, agli link wahin khul jayegi.<br><br><button id="btnReopen">🪟 Window dubara kholo</button></div>`;
    $('btnReopen').onclick = () => { sideWin = null; openSide(items[idx].url); };
    openSide(it.url);
    $('curUrl').innerHTML = `#${i + 1} · <a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(it.url)}</a>`;
    renderList(); save();
    const c2 = document.querySelector('.item.cur'); if (c2) c2.scrollIntoView({ block: 'nearest' });
    return;
  }
  const f = document.createElement('iframe');
  f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write';
  f.allowFullscreen = true;
  f.src = $('chkDirect').checked ? it.url : toEmbed(it.url);
  stage.appendChild(f);
  $('curUrl').innerHTML = `#${i + 1} · <a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(it.url)}</a> (naye tab mein kholo)`;
  renderList(); save();
  const cur = document.querySelector('.item.cur'); if (cur) cur.scrollIntoView({ block: 'nearest' });
}
function stageEmpty(msg) { $('stage').innerHTML = `<div class="empty">${msg}</div>`; $('curUrl').textContent = ''; }

function removeCur() {
  if (idx < 0) return;
  items[idx].status = 'removed'; undoStack.push(idx);
  const n = nextFrom(idx, 1);
  const fb = n >= 0 ? n : nextFrom(idx, -1);
  show(n >= 0 ? n : -1);
  if (n < 0 && fb >= 0) { /* last link thi, ab end message dikhega */ }
}
function keepCur() {
  if (idx < 0) return;
  items[idx].status = 'kept';
  const n = nextFrom(idx, 1);
  show(n);
}
function undo() {
  const i = undoStack.pop();
  if (i === undefined) return;
  items[i].status = 'pending'; show(i);
}

/* ---------- render ---------- */
function esc(s) { return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function renderStats() {
  const del = items.filter(i => i.status === 'removed').length;
  const keep = items.filter(i => i.status === 'kept').length;
  $('sTotal').textContent = items.length;
  $('sDel').textContent = del;
  $('sKeep').textContent = keep;
  $('sRem').textContent = items.length - del;
}
function renderList() {
  renderStats();
  $('list').innerHTML = items.map((it, i) =>
    `<div class="item ${it.status} ${i === idx ? 'cur' : ''}" data-i="${i}">
       <span class="n">${i + 1}</span><span class="u" title="${esc(it.url)}">${esc(it.url)}</span>
       <span class="s">${it.status === 'removed' ? '✕ hati' : it.status === 'kept' ? '✓ rakhi' : ''}</span>
     </div>`).join('');
}

/* ---------- xlsx write (no libraries) ---------- */
const enc = new TextEncoder();
const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = -1; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function makeZip(files) {
  const chunks = [], central = []; let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data), len = data.length;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
    lh.setUint16(12, 0x21, true); lh.setUint32(14, crc, true); lh.setUint32(18, len, true); lh.setUint32(22, len, true); lh.setUint16(26, name.length, true);
    chunks.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint16(14, 0x21, true); ch.setUint32(16, crc, true); ch.setUint32(20, len, true); ch.setUint32(24, len, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), name);
    off += 30 + name.length + len;
  }
  const cdSize = central.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdSize, true); end.setUint32(16, off, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function xe(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function buildXlsx(rows) {
  const cell = (r, c, v, style) => {
    const ref = 'ABC'[c] + r;
    return typeof v === 'number'
      ? `<c r="${ref}"><v>${v}</v></c>`
      : `<c r="${ref}" t="inlineStr"${style ? ' s="1"' : ''}><is><t>${xe(v)}</t></is></c>`;
  };
  const sheetRows = rows.map((row, i) => `<row r="${i + 1}">${row.map((v, c) => cell(i + 1, c, v, i === 0)).join('')}</row>`).join('');
  const NS = 'http://schemas.openxmlformats.org/';
  return makeZip([
    { name: '[Content_Types].xml', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { name: '_rels/.rels', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${NS}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${NS}officeDocument/2006/relationships"><sheets><sheet name="Links" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${NS}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${NS}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${NS}spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>` },
    { name: 'xl/worksheets/sheet1.xml', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${NS}spreadsheetml/2006/main"><cols><col min="1" max="1" width="8" customWidth="1"/><col min="2" max="2" width="90" customWidth="1"/><col min="3" max="3" width="16" customWidth="1"/></cols><sheetData>${sheetRows}</sheetData></worksheet>` }
  ]);
}

/* ---------- xlsx read (links nikalna) ---------- */
async function inflateRaw(u8) {
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function readXlsxLinks(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  let e = -1;
  for (let i = buf.byteLength - 22; i >= 0; i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('Ye valid .xlsx file nahi hai');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); let text = '';
  const dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + el + cl;
    if (!/^xl\/(sharedStrings\.xml|worksheets\/[^\/]+\.xml|worksheets\/_rels\/[^\/]+\.rels)$/.test(name)) continue;
    const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
    let data = u8.subarray(start, start + csize);
    if (method === 8) data = await inflateRaw(data);
    text += ' ' + dec.decode(data) + ' ';
  }
  return extractLinks(text.replace(/&amp;/g, '&')).filter(u => !/schemas\.openxmlformats\.org|\/\/www\.w3\.org|purl\.org|schemas\.microsoft\.com/.test(u));
}

/* ---------- export ---------- */
function exportXlsx() {
  const mode = $('exportMode').value;
  const list = items.filter(i => mode === 'kept' ? i.status === 'kept' : i.status !== 'removed');
  if (!list.length) { alert('Export karne ke liye koi link nahi bachi.'); return; }
  const rows = [['S.No', 'Link', 'Status']];
  list.forEach((it, i) => rows.push([i + 1, it.url, it.status === 'kept' ? 'Kept' : 'Not reviewed']));
  const blob = buildXlsx(rows);
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `links_${mode}_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ---------- events ---------- */
$('btnAdd').onclick = () => {
  const l = extractLinks($('paste').value);
  if (!l.length) { alert('Koi valid link nahi mili.'); return; }
  $('paste').value = ''; addLinks(l);
};
$('btnImport').onclick = () => $('file').click();
$('file').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const links = /\.xlsx$/i.test(f.name) ? await readXlsxLinks(await f.arrayBuffer()) : extractLinks(await f.text());
    if (!links.length) alert('File mein koi link nahi mili.'); else addLinks(links);
  } catch (err) { alert('Import error: ' + err.message); }
  e.target.value = '';
};
$('btnExport').onclick = exportXlsx;
$('btnClear').onclick = () => {
  if (!items.length || !confirm('Saari links hata dein?')) return;
  items = []; idx = -1; undoStack = []; save(); renderList(); stageEmpty('Links add ya import karo.');
};
$('btnRemove').onclick = removeCur;
$('btnKeep').onclick = keepCur;
$('btnNext').onclick = () => { const n = nextFrom(idx < 0 ? -1 : idx, 1); if (n >= 0) show(n); };
$('btnPrev').onclick = () => { const n = nextFrom(idx < 0 ? items.length : idx, -1); if (n >= 0) show(n); };
$('btnUndo').onclick = undo;
$('chkDirect').onchange = () => { if (idx >= 0) show(idx); };
$('chkSide').onchange = () => { chrome.storage.local.set({ lvrSide: $('chkSide').checked }); if (idx >= 0) show(idx); };
$('list').onclick = e => { const el = e.target.closest('.item'); if (el) show(+el.dataset.i); };
document.addEventListener('keydown', e => {
  if (['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === 'x' || k === 'delete') removeCur();
  else if (k === 'k' || k === 'enter') keepCur();
  else if (k === 'arrowright') $('btnNext').click();
  else if (k === 'arrowleft') $('btnPrev').click();
  else if (k === 'z') undo();
});
load();
