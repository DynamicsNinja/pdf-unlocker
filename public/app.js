// PDF unlocking runs entirely in the browser with qpdf compiled to WebAssembly.
// Files and passwords never leave the device; the page's Content-Security-Policy
// (see security-headers.conf) only allows requests back to this site for its own assets.

const $ = (id) => document.getElementById(id);
const form = $('form'), sheet = $('sheet'), fileInput = $('file'), pw = $('password');
const title = $('sheetTitle'), sub = $('sheetSub'), message = $('message');
const submit = $('submit'), controls = $('controls'), finish = $('finish'), list = $('files'), stopBtn = $('stop');
const { t } = I18N;

// ---- qpdf ----
// Each unlock gets a fresh qpdf instance so no state carries over between files.
// Results: { ok: true, bytes } or { ok: false, reason: 'password' | 'bad' | 'too-big' }.
async function unlockPdf(bytes, password) {
  const result = await runQpdf(bytes, password);
  // A PDF that only restricts printing or copying opens without a password and rejects
  // any password you give it, so if one was typed (for the other files), try without.
  if (!result.ok && result.reason === 'password' && password) {
    const open = await runQpdf(bytes, '');
    if (open.ok) return open;
  }
  return result;
}

async function runQpdf(bytes, password) {
  // This qpdf build ignores the printErr option and writes errors with console.error,
  // which it binds when an instance is created. Capture it for the life of this instance
  // so we can tell a wrong password apart from a damaged file.
  const stderr = [];
  const realConsoleError = console.error;
  console.error = (...args) => stderr.push(args.join(' '));
  try {
    const qpdf = await Module({
      noInitialRun: true,
      locateFile: (file) => `vendor/${file}`,
    });

    qpdf.FS.writeFile('/in.pdf', bytes);
    let code;
    try {
      // An empty password still opens PDFs that are only restricted (no printing,
      // copying or editing) and removes those restrictions.
      code = qpdf.callMain([`--password=${password}`, '--decrypt', '/in.pdf', '/out.pdf']);
    } catch (e) {
      if (typeof e?.status === 'number') code = e.status;
      else if (looksLikeOutOfMemory(e, stderr)) return { ok: false, reason: 'too-big' };
      else code = 2;
    }

    // qpdf exit codes: 0 = ok, 3 = ok with warnings, 2 = error
    if (code === 0 || code === 3) return { ok: true, bytes: qpdf.FS.readFile('/out.pdf') };
    const text = stderr.join('\n').toLowerCase();
    if (text.includes('invalid password')) return { ok: false, reason: 'password' };
    if (looksLikeOutOfMemory(null, stderr)) return { ok: false, reason: 'too-big' };
    return { ok: false, reason: 'bad' };
  } finally {
    console.error = realConsoleError;
  }
}

function looksLikeOutOfMemory(err, stderr) {
  const text = `${err?.name || ''} ${err?.message || ''} ${stderr.join(' ')}`.toLowerCase();
  return err instanceof RangeError || /out of memory|oom|cannot enlarge memory|allocation failed/.test(text);
}

// Warm the browser cache with the engine once the page is idle, so the first unlock is quick.
(window.requestIdleCallback || setTimeout)(() => fetch('vendor/qpdf.wasm').catch(() => {}));

// Offline support: the service worker keeps a copy of the site on this device.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

// ---- State ----
// Each item: { id, file, status: 'waiting' | 'working' | 'unlocked' | 'failed', reason, blob, url, name }
let items = [];
let nextId = 1;
let busy = false;       // true while unlocking; the file list can't change mid-run
let progress = null;    // { i, n } while unlocking
let stopRequested = false;
let autoSaved = false;  // whether the finished batch was saved without a tap
let zipUrl = null;
let savedZipName = null; // the name the ZIP was actually saved under
let lastMessage = null; // { key, params } so the message can be re-translated

// Touch screens have no drag and drop, so they get "tap" wording.
const isTouch = window.matchMedia('(pointer: coarse)').matches;

const formatSize = (b) => b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`;
const pending = () => items.filter((i) => i.status !== 'unlocked');
const unlocked = () => items.filter((i) => i.status === 'unlocked');

function addFiles(fileList) {
  if (busy) return;
  clearMessage();
  const known = new Set(items.map((i) => `${i.file.name}|${i.file.size}|${i.file.lastModified}`));
  let skipped = 0;
  for (const file of fileList) {
    if (!/\.pdf$/i.test(file.name)) { skipped++; continue; }
    const key = `${file.name}|${file.size}|${file.lastModified}`;
    if (known.has(key)) continue;
    known.add(key);
    items.push({ id: nextId++, file, status: 'waiting' });
  }
  dropZip();
  if (skipped) showError('errSkipped', { n: skipped });
  render();
  if (items.length) pw.focus();
}

function removeItem(id) {
  if (busy) return;
  const item = items.find((i) => i.id === id);
  if (item?.url) URL.revokeObjectURL(item.url);
  items = items.filter((i) => i.id !== id);
  dropZip();
  if (!pending().some((i) => i.status === 'failed')) clearMessage();
  render();
}

// ---- Saving ----
function saveUrl(url, name) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
}
const saveItem = (item) => saveUrl(item.url, item.name);

// One file is saved as the PDF itself; several go into a single ZIP, which is one
// download everywhere (phones block a burst of separate downloads).
async function saveAll() {
  const done = unlocked();
  if (done.length === 1) return saveItem(done[0]);
  if (!zipUrl) {
    const names = uniqueNames(done.map((i) => i.name));
    const entries = await Promise.all(done.map(async (i, n) => ({ name: names[n], bytes: new Uint8Array(await i.blob.arrayBuffer()) })));
    zipUrl = URL.createObjectURL(makeZip(entries));
  }
  savedZipName = t('zipName');
  saveUrl(zipUrl, savedZipName);
}
function dropZip() { if (zipUrl) { URL.revokeObjectURL(zipUrl); zipUrl = null; } }

// ---- Rendering ----
const STATUS_KEY = { waiting: null, working: 'stUnlocking', unlocked: 'stUnlocked' };
const REASON_KEY = { wrong: 'stWrong', needs: 'stNeeds', bad: 'stBad', 'too-big': 'stTooBig', engine: 'stFailed' };

function render() {
  const allDone = items.length > 0 && pending().length === 0;
  form.classList.toggle('done-state', allDone);
  form.classList.toggle('busy', busy);
  form.classList.toggle('has-files', items.length > 0);
  sheet.classList.toggle('stacked', items.length > 1);
  controls.hidden = allDone;
  finish.hidden = !allDone;

  // Sheet label
  if (!items.length) {
    title.textContent = t(isTouch ? 'tapTitle' : 'dropTitle');
    sub.textContent = t(isTouch ? 'tapSub' : 'dropSub');
  } else if (allDone) {
    title.textContent = items.length === 1 ? items[0].name : t('doneTitleMany', { n: items.length });
    const saved = items.length === 1 ? t('savedOne') : t('savedZip', { zip: savedZipName || t('zipName') });
    sub.textContent = autoSaved ? `${saved} ${t('opensFree')}` : t('readyToSave');
  } else {
    const total = items.reduce((s, i) => s + i.file.size, 0);
    title.textContent = t('pdfs', items.length);
    sub.textContent = t('manyFilesSub', { size: formatSize(total), touch: isTouch });
  }

  // Main button
  const left = pending().length;
  if (busy) submit.textContent = progress && progress.n > 1 ? t('unlockingOf', progress) : t('unlocking');
  else if (unlocked().length) submit.textContent = t('unlockRemaining', { n: left });
  else submit.textContent = left > 1 ? t('unlockMany', { n: left }) : t('unlockOne');
  submit.disabled = busy;

  const zip = items.length > 1;
  $('downloadAll').textContent = t(zip ? (autoSaved ? 'downloadZipAgain' : 'downloadZip') : (autoSaved ? 'downloadPdfAgain' : 'downloadPdf'));
  $('reveal').textContent = t(pw.type === 'password' ? 'show' : 'hide');

  // File list: every chosen file, so each one can be checked and removed
  list.replaceChildren(...items.map(renderItem));

  // "Stop" while a batch of several files is running
  stopBtn.hidden = !(busy && progress && progress.n > 1);
  stopBtn.disabled = stopRequested;

  if (lastMessage) message.textContent = t(lastMessage.key, lastMessage.params);
}

function renderItem(item) {
  const li = document.createElement('li');
  li.className = 'file';
  li.dataset.status = item.status;

  const name = document.createElement('span');
  name.className = 'file-name';
  name.textContent = item.file.name;
  name.title = item.file.name;
  const status = document.createElement('span');
  status.className = 'file-status';
  const statusKey = item.status === 'failed' ? REASON_KEY[item.reason] : STATUS_KEY[item.status];
  status.textContent = statusKey ? t(statusKey) : formatSize(item.file.size);

  const action = document.createElement('button');
  action.type = 'button';
  action.className = 'file-action';
  if (item.status === 'unlocked') {
    action.textContent = t('rowDownload');
    action.addEventListener('click', () => saveItem(item));
  } else {
    action.classList.add('remove');
    action.textContent = '×';
    action.setAttribute('aria-label', t('rowRemove', { name: item.file.name }));
    action.disabled = busy;
    if (item.status === 'working') action.style.visibility = 'hidden';
    action.addEventListener('click', () => removeItem(item.id));
  }
  li.append(name, status, action);
  return li;
}

function showError(key, params = {}, focusEl) {
  lastMessage = { key, params };
  message.className = 'message error';
  message.textContent = t(key, params);
  if (focusEl) focusEl.focus();
}
function clearMessage() {
  lastMessage = null;
  message.className = 'message';
  message.textContent = '';
  pw.removeAttribute('aria-invalid');
}

// ---- Events ----
fileInput.addEventListener('change', () => { addFiles(fileInput.files); fileInput.value = ''; });

// Drag and drop: the whole window accepts files. Without this, a PDF dropped just outside
// the drop zone makes the browser open it and leave the page, losing everything chosen.
let dragDepth = 0;
const canDrop = () => !form.classList.contains('done-state') && !busy;
window.addEventListener('dragenter', (e) => {
  if (!e.dataTransfer?.types?.includes('Files')) return;
  e.preventDefault();
  dragDepth++;
  if (canDrop()) sheet.classList.add('dragging');
});
window.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
window.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) sheet.classList.remove('dragging'); });
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  sheet.classList.remove('dragging');
  if (canDrop() && e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
});

stopBtn.addEventListener('click', () => { stopRequested = true; render(); });
sheet.addEventListener('click', (e) => { if (form.classList.contains('done-state') || busy) e.preventDefault(); });

$('reveal').addEventListener('click', (e) => {
  const show = pw.type === 'password';
  pw.type = show ? 'text' : 'password';
  e.currentTarget.textContent = t(show ? 'hide' : 'show');
  e.currentTarget.setAttribute('aria-pressed', String(show));
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearMessage();
  if (!items.length) return showError('errChoose', {}, fileInput);

  const todo = pending();
  const password = pw.value; // may be empty: restricted-only PDFs open without one
  busy = true;
  stopRequested = false;
  let engineFailed = false;

  for (const [index, item] of todo.entries()) {
    if (stopRequested) break; // files not reached yet stay in the list, ready for the next run
    progress = { i: index + 1, n: todo.length };
    item.status = 'working';
    render();
    try {
      const result = await unlockPdf(new Uint8Array(await item.file.arrayBuffer()), password);
      if (result.ok) {
        item.status = 'unlocked';
        item.name = item.file.name.replace(/\.pdf$/i, '') + '_unlocked.pdf';
        item.blob = new Blob([result.bytes], { type: 'application/pdf' });
        item.url = URL.createObjectURL(item.blob);
      } else {
        item.status = 'failed';
        item.reason = result.reason === 'password' ? (password ? 'wrong' : 'needs') : result.reason;
      }
    } catch (err) {
      item.status = 'failed';
      if (looksLikeOutOfMemory(err, [])) item.reason = 'too-big';
      else { item.reason = 'engine'; engineFailed = true; }
    }
  }

  busy = false;
  progress = null;
  // Once the whole batch is unlocked, save it straight to the device: one PDF, or one ZIP.
  // If some files still need a different password, wait so the ZIP holds them all.
  dropZip();
  autoSaved = pending().length === 0 && unlocked().length > 0;
  if (autoSaved) await saveAll();
  render();

  const failed = pending();
  const count = (reason) => failed.filter((i) => i.reason === reason).length;
  if (engineFailed) {
    showError('errEngine');
  } else if (count('wrong') || count('needs')) {
    pw.setAttribute('aria-invalid', 'true');
    const single = items.length === 1;
    if (count('wrong')) showError(single ? 'errWrongOne' : 'errWrongMany', { n: count('wrong') }, pw);
    else showError(single ? 'errNeedsOne' : 'errNeedsMany', { n: count('needs') }, pw);
    pw.select();
  } else if (count('too-big')) {
    showError('errTooBig');
  } else if (count('bad')) {
    showError(items.length === 1 ? 'errBadOne' : 'errBadMany');
  } else if (!failed.length) {
    pw.value = '';
    $('downloadAll').focus();
  } else {
    submit.focus(); // stopped early: the rest are waiting for the next run
  }
  stopRequested = false;
  render();
});

$('downloadAll').addEventListener('click', saveAll);

$('again').addEventListener('click', () => {
  items.forEach((i) => i.url && URL.revokeObjectURL(i.url));
  items = [];
  dropZip();
  autoSaved = false;
  savedZipName = null;
  form.reset();
  pw.type = 'password';
  $('reveal').setAttribute('aria-pressed', 'false');
  clearMessage();
  render();
  fileInput.focus();
});

// Re-render dynamic text when the language changes. (The next ZIP gets the new language's name.)
document.addEventListener('langchange', () => { dropZip(); render(); });

render();
