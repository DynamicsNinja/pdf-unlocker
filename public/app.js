// PDF unlocking runs entirely in the browser with qpdf compiled to WebAssembly.
// Files and passwords never leave the device; the page's Content-Security-Policy
// (see security-headers.conf) only allows requests back to this site for its own assets.

const $ = (id) => document.getElementById(id);
const form = $('form'), sheet = $('sheet'), fileInput = $('file'), pw = $('password');
const title = $('sheetTitle'), sub = $('sheetSub'), message = $('message');
const submit = $('submit'), controls = $('controls'), finish = $('finish'), list = $('files');

// ---- qpdf ----
// Each unlock gets a fresh qpdf instance so no state carries over between files.
// The instance loads vendor/qpdf.wasm itself; the server marks it cacheable, so after
// the first load it comes from the browser cache.
async function unlockPdf(bytes, password) {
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
      code = qpdf.callMain([`--password=${password}`, '--decrypt', '/in.pdf', '/out.pdf']);
    } catch (e) {
      code = typeof e?.status === 'number' ? e.status : 2;
    }

    // qpdf exit codes: 0 = ok, 3 = ok with warnings, 2 = error
    if (code === 0 || code === 3) return { ok: true, bytes: qpdf.FS.readFile('/out.pdf') };
    return { ok: false, wrongPassword: stderr.join('\n').toLowerCase().includes('invalid password') };
  } finally {
    console.error = realConsoleError;
  }
}

// Warm the browser cache with the engine once the page is idle, so the first unlock is quick.
(window.requestIdleCallback || setTimeout)(() => fetch('vendor/qpdf.wasm').catch(() => {}));

// ---- State ----
// Each item: { id, file, status: 'waiting' | 'working' | 'unlocked' | 'failed', note, url, blob, name }
let items = [];
let nextId = 1;
let busy = false;      // true while unlocking; the file list can't change mid-run
let autoSaved = false; // whether the finished batch was saved without a tap
let zipUrl = null;

// Touch screens have no drag and drop, so they get "tap" wording.
const isTouch = window.matchMedia('(pointer: coarse)').matches;
const pick = isTouch ? 'tap' : 'click';
const ZIP_NAME = 'Unlocked PDFs.zip';

const formatSize = (b) => b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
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
    items.push({ id: nextId++, file, status: 'waiting', note: formatSize(file.size) });
  }
  if (skipped) showError(`${plural(skipped, 'file was', 'files were')} skipped because ${skipped === 1 ? 'it isn’t' : 'they aren’t'} a PDF.`);
  render();
  if (items.length) pw.focus();
}

function removeItem(id) {
  if (busy) return;
  const item = items.find((i) => i.id === id);
  if (item?.url) URL.revokeObjectURL(item.url);
  items = items.filter((i) => i.id !== id);
  dropZip();
  render();
}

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
  saveUrl(zipUrl, ZIP_NAME);
}
function dropZip() { if (zipUrl) { URL.revokeObjectURL(zipUrl); zipUrl = null; } }

// ---- Rendering ----
function render() {
  const allDone = items.length > 0 && pending().length === 0;
  form.classList.toggle('done-state', allDone);
  form.classList.toggle('busy', busy);
  sheet.classList.toggle('stacked', items.length > 1);
  controls.hidden = allDone;
  finish.hidden = !allDone;

  // Sheet label
  if (!items.length) {
    title.textContent = isTouch ? 'Choose PDFs' : 'Drop PDFs here';
    sub.textContent = isTouch ? 'Tap here to pick files' : 'or click to choose files';
  } else if (allDone) {
    title.textContent = items.length === 1 ? items[0].name : `${plural(items.length, 'PDF', 'PDFs')} unlocked`;
    const saved = items.length === 1 ? 'Downloaded.' : `Downloaded as ${ZIP_NAME}.`;
    sub.textContent = autoSaved ? `${saved} Opens without a password.` : 'Ready to save. Opens without a password.';
  } else if (items.length === 1) {
    title.textContent = items[0].file.name;
    sub.textContent = `${formatSize(items[0].file.size)}, ${pick} to add more files`;
  } else {
    const total = items.reduce((s, i) => s + i.file.size, 0);
    title.textContent = plural(items.length, 'PDF', 'PDFs');
    sub.textContent = `${formatSize(total)} in total, ${pick} to add more files`;
  }

  // Main button
  const left = pending().length;
  if (busy) submit.textContent = 'Unlocking…';
  else if (unlocked().length) submit.textContent = `Unlock ${plural(left, 'remaining PDF', 'remaining PDFs')}`;
  else submit.textContent = left > 1 ? `Unlock ${left} PDFs` : 'Unlock PDF';
  submit.disabled = busy;
  const what = items.length > 1 ? 'ZIP' : 'PDF';
  $('downloadAll').textContent = autoSaved ? `Download ${what} again` : `Download ${what}`;

  // File list (only worth showing for more than one file, or when something needs attention)
  const showList = items.length > 1 || items.some((i) => i.status === 'failed');
  list.replaceChildren(...(showList ? items.map(renderItem) : []));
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
  status.textContent = item.note;

  const action = document.createElement('button');
  action.type = 'button';
  action.className = 'file-action';
  if (item.status === 'unlocked') {
    action.textContent = 'Download';
    action.addEventListener('click', () => saveItem(item));
  } else {
    action.classList.add('remove');
    action.textContent = '×';
    action.setAttribute('aria-label', `Remove ${item.file.name}`);
    action.disabled = busy;
    if (item.status === 'working') action.style.visibility = 'hidden';
    action.addEventListener('click', () => removeItem(item.id));
  }
  li.append(name, status, action);
  return li;
}

function showError(text, focusEl) {
  message.className = 'message error';
  message.textContent = text;
  if (focusEl) focusEl.focus();
}
function clearMessage() { message.className = 'message'; message.textContent = ''; pw.removeAttribute('aria-invalid'); }

// ---- Events ----
fileInput.addEventListener('change', () => { addFiles(fileInput.files); fileInput.value = ''; });

['dragenter', 'dragover'].forEach((t) => sheet.addEventListener(t, (e) => {
  e.preventDefault();
  if (!form.classList.contains('done-state')) sheet.classList.add('dragging');
}));
['dragleave', 'drop'].forEach((t) => sheet.addEventListener(t, () => sheet.classList.remove('dragging')));
sheet.addEventListener('drop', (e) => {
  e.preventDefault();
  if (form.classList.contains('done-state') || !e.dataTransfer.files.length) return;
  addFiles(e.dataTransfer.files);
});
sheet.addEventListener('click', (e) => { if (form.classList.contains('done-state')) e.preventDefault(); });

$('reveal').addEventListener('click', (e) => {
  const show = pw.type === 'password';
  pw.type = show ? 'text' : 'password';
  e.currentTarget.textContent = show ? 'Hide' : 'Show';
  e.currentTarget.setAttribute('aria-pressed', String(show));
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearMessage();
  const todo = pending();
  if (!items.length) return showError('Choose at least one PDF first.', fileInput);
  if (!pw.value) { pw.setAttribute('aria-invalid', 'true'); return showError('Enter the password for these PDFs.', pw); }

  busy = true;
  let engineFailed = false;

  for (const item of todo) {
    item.status = 'working';
    item.note = 'Unlocking…';
    render();
    try {
      const result = await unlockPdf(new Uint8Array(await item.file.arrayBuffer()), pw.value);
      if (result.ok) {
        item.status = 'unlocked';
        item.note = 'Unlocked';
        item.name = item.file.name.replace(/\.pdf$/i, '') + '_unlocked.pdf';
        item.blob = new Blob([result.bytes], { type: 'application/pdf' });
        item.url = URL.createObjectURL(item.blob);
      } else {
        item.status = 'failed';
        item.note = result.wrongPassword ? 'Wrong password' : 'Couldn’t be read as a PDF';
      }
    } catch {
      item.status = 'failed';
      item.note = 'Not unlocked';
      engineFailed = true;
    }
  }

  busy = false;
  // Once the whole batch is unlocked, save it straight to the device: one PDF, or one ZIP.
  // If some files still need a different password, wait so the ZIP holds them all.
  dropZip();
  autoSaved = pending().length === 0 && unlocked().length > 0;
  if (autoSaved) await saveAll();
  render();

  const failed = pending();
  if (engineFailed) {
    showError('The unlocking engine didn’t load. Refresh the page and try again.');
  } else if (failed.length) {
    const wrong = failed.filter((i) => i.note === 'Wrong password').length;
    pw.setAttribute('aria-invalid', 'true');
    pw.select();
    if (items.length === 1) {
      showError(wrong ? 'That password didn’t open the file. Check it and try again.' : 'This file couldn’t be read as a PDF. Check that it’s a complete PDF.', pw);
    } else if (wrong) {
      showError(`That password didn’t open ${plural(wrong, 'file', 'files')}. Enter the password for ${wrong === 1 ? 'it' : 'them'} and unlock again.`, pw);
    } else {
      showError('Some files couldn’t be read as PDFs. Remove them to finish.', pw);
    }
  } else {
    pw.value = '';
    $('downloadAll').focus();
  }
});

$('downloadAll').addEventListener('click', saveAll);

$('again').addEventListener('click', () => {
  items.forEach((i) => i.url && URL.revokeObjectURL(i.url));
  items = [];
  dropZip();
  autoSaved = false;
  form.reset();
  pw.type = 'password';
  $('reveal').textContent = 'Show';
  $('reveal').setAttribute('aria-pressed', 'false');
  clearMessage();
  render();
  fileInput.focus();
});

render();
