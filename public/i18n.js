// English and Croatian text for every page. The language comes from the visitor's choice
// (saved on this device) or else their browser language. Text pages carry both languages
// in [data-lang] blocks; this script shows the right one.

const I18N = (() => {
  const LANGS = ['en', 'hr'];

  // Croatian plural forms: 1 PDF, 2 PDF-a, 5 PDF-ova (21 PDF, 22 PDF-a, 25 PDF-ova)
  const hrForm = (n, one, few, many) => {
    const d = n % 10, h = n % 100;
    if (d === 1 && h !== 11) return one;
    if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
    return many;
  };

  const STRINGS = {
    en: {
      pageTitle: 'Unlock PDFs: remove a PDF password in your browser',
      h1: 'Unlock PDFs',
      intro: 'Remove the password from your PDFs. It all happens in your browser, so your files never leave your device.',
      heroA: 'Open the lock.', heroB: 'Keep the files.',
      proofOfflineT: 'Works offline', proofOfflineD: 'Load the page, then disconnect.',
      proofUploadT: 'No uploads', proofUploadD: 'Nothing is sent to a server.',
      proofOpenT: 'Open source', proofOpenD: 'Read every line yourself.',
      footFree: 'Free, private, no account.',
      panelLabel: 'Unlock files',
      navSite: 'Site', navAbout: 'About this site',
      stop: 'Stop after this file',
      passwordLabel: 'PDF password (if it has one)',
      show: 'Show', hide: 'Hide',
      note: 'Unlocking runs in your browser. Your PDFs and passwords are never uploaded, and once the page has loaded it keeps working without an internet connection.',
      filesLabel: 'Chosen PDFs',
      linkHow: 'How it works', linkPrivacy: 'Privacy', linkTerms: 'Terms', linkSource: 'Source code',
      switchTo: 'Hrvatski',

      pdfs: (n) => `${n} ${n === 1 ? 'PDF' : 'PDFs'}`,
      dropTitle: 'Drop PDFs here', dropSub: 'or click to choose files',
      tapTitle: 'Choose PDFs', tapSub: 'Tap here to pick files',
      oneFileSub: ({ size, touch }) => `${size}, ${touch ? 'tap' : 'click'} to add more files`,
      manyFilesSub: ({ size, touch }) => `${size} in total, ${touch ? 'tap' : 'click'} to add more files`,
      doneTitleMany: ({ n }) => `${n} PDFs unlocked`,
      savedOne: 'Downloaded.',
      savedZip: ({ zip }) => `Downloaded as ${zip}.`,
      opensFree: 'Opens without a password.',
      readyToSave: 'Ready to save. Opens without a password.',

      unlockOne: 'Unlock PDF',
      unlockMany: ({ n }) => `Unlock ${n} PDFs`,
      unlockRemaining: ({ n }) => `Unlock ${n} remaining ${n === 1 ? 'PDF' : 'PDFs'}`,
      unlocking: 'Unlocking…',
      unlockingOf: ({ i, n }) => `Unlocking ${i} of ${n}…`,
      downloadPdf: 'Download PDF', downloadPdfAgain: 'Download PDF again',
      downloadZip: 'Download ZIP', downloadZipAgain: 'Download ZIP again',
      again: 'Unlock more PDFs',
      zipName: 'Unlocked PDFs.zip',

      rowDownload: 'Download',
      rowRemove: ({ name }) => `Remove ${name}`,
      stUnlocking: 'Unlocking…', stUnlocked: 'Unlocked', stWrong: 'Wrong password', stNeeds: 'Needs a password',
      stBad: 'Couldn’t be read as a PDF', stTooBig: 'Too large for this device', stFailed: 'Not unlocked',

      errSkipped: ({ n }) => n === 1 ? '1 file was skipped because it isn’t a PDF.' : `${n} files were skipped because they aren’t PDFs.`,
      errChoose: 'Choose at least one PDF first.',
      errWrongOne: 'That password didn’t open the file. Check it and try again.',
      errNeedsOne: 'This PDF needs a password to open. Enter it and unlock again.',
      errWrongMany: ({ n }) => `That password didn’t open ${n === 1 ? '1 file' : `${n} files`}. Enter the password for ${n === 1 ? 'it' : 'them'} and unlock again.`,
      errNeedsMany: ({ n }) => `${n === 1 ? '1 file needs' : `${n} files need`} a password to open. Enter it and unlock again.`,
      errBadOne: 'This file couldn’t be read as a PDF. Check that it’s a complete PDF.',
      errBadMany: 'Some files couldn’t be read as PDFs. Remove them to finish.',
      errTooBig: 'A file is too large to unlock on this device. Try it on a computer.',
      errEngine: 'The unlocking engine didn’t load. Refresh the page and try again.',
    },

    hr: {
      pageTitle: 'Otključaj PDF: uklonite lozinku s PDF-a u pregledniku',
      h1: 'Otključaj PDF',
      intro: 'Uklonite lozinku s PDF datoteka. Sve se događa u vašem pregledniku, pa datoteke nikad ne napuštaju vaš uređaj.',
      heroA: 'Otvorite bravu.', heroB: 'Zadržite datoteke.',
      proofOfflineT: 'Radi bez interneta', proofOfflineD: 'Učitajte stranicu, pa prekinite vezu.',
      proofUploadT: 'Ništa se ne šalje', proofUploadD: 'Datoteke ne idu ni na jedan poslužitelj.',
      proofOpenT: 'Otvoreni kod', proofOpenD: 'Svaki redak možete sami pročitati.',
      footFree: 'Besplatno, privatno, bez računa.',
      panelLabel: 'Otključavanje datoteka',
      navSite: 'Stranica', navAbout: 'O ovoj stranici',
      stop: 'Zaustavi nakon ove datoteke',
      passwordLabel: 'Lozinka PDF-a (ako je ima)',
      show: 'Prikaži', hide: 'Sakrij',
      note: 'Otključavanje se odvija u vašem pregledniku. PDF-ovi i lozinke nikad se ne šalju, a nakon što se stranica učita radi i bez internetske veze.',
      filesLabel: 'Odabrani PDF-ovi',
      linkHow: 'Kako radi', linkPrivacy: 'Privatnost', linkTerms: 'Uvjeti', linkSource: 'Izvorni kod',
      switchTo: 'English',

      pdfs: (n) => `${n} ${hrForm(n, 'PDF', 'PDF-a', 'PDF-ova')}`,
      dropTitle: 'Ispustite PDF-ove ovdje', dropSub: 'ili kliknite za odabir datoteka',
      tapTitle: 'Odaberite PDF-ove', tapSub: 'Dodirnite za odabir datoteka',
      oneFileSub: ({ size, touch }) => `${size}, ${touch ? 'dodirnite' : 'kliknite'} za dodavanje datoteka`,
      manyFilesSub: ({ size, touch }) => `Ukupno ${size}, ${touch ? 'dodirnite' : 'kliknite'} za dodavanje datoteka`,
      doneTitleMany: ({ n }) => `Otključano: ${n} ${hrForm(n, 'PDF', 'PDF-a', 'PDF-ova')}`,
      savedOne: 'Preuzeto.',
      savedZip: ({ zip }) => `Preuzeto kao ${zip}.`,
      opensFree: 'Otvara se bez lozinke.',
      readyToSave: 'Spremno za preuzimanje. Otvara se bez lozinke.',

      unlockOne: 'Otključaj PDF',
      unlockMany: ({ n }) => `Otključaj ${n} ${hrForm(n, 'PDF', 'PDF-a', 'PDF-ova')}`,
      unlockRemaining: ({ n }) => `Otključaj preostale (${n})`,
      unlocking: 'Otključavanje…',
      unlockingOf: ({ i, n }) => `Otključavanje ${i} od ${n}…`,
      downloadPdf: 'Preuzmi PDF', downloadPdfAgain: 'Ponovno preuzmi PDF',
      downloadZip: 'Preuzmi ZIP', downloadZipAgain: 'Ponovno preuzmi ZIP',
      again: 'Otključaj još PDF-ova',
      zipName: 'Otkljucani PDF-ovi.zip',

      rowDownload: 'Preuzmi',
      rowRemove: ({ name }) => `Ukloni ${name}`,
      stUnlocking: 'Otključavanje…', stUnlocked: 'Otključano', stWrong: 'Pogrešna lozinka', stNeeds: 'Treba lozinka',
      stBad: 'Nije ispravan PDF', stTooBig: 'Prevelik za ovaj uređaj', stFailed: 'Nije otključano',

      errSkipped: ({ n }) => `Preskočeno ${n} ${hrForm(n, 'datoteka koja nije', 'datoteke koje nisu', 'datoteka koje nisu')} PDF.`,
      errChoose: 'Najprije odaberite barem jedan PDF.',
      errWrongOne: 'Ta lozinka ne otvara datoteku. Provjerite je i pokušajte ponovno.',
      errNeedsOne: 'Za otvaranje ovog PDF-a potrebna je lozinka. Upišite je i ponovno otključajte.',
      errWrongMany: ({ n }) => `Ta lozinka ne otvara ${n} ${hrForm(n, 'datoteku', 'datoteke', 'datoteka')}. Upišite lozinku za ${n === 1 ? 'nju' : 'njih'} i ponovno otključajte.`,
      errNeedsMany: ({ n }) => `Za ${n} ${hrForm(n, 'datoteku', 'datoteke', 'datoteka')} potrebna je lozinka. Upišite je i ponovno otključajte.`,
      errBadOne: 'Ova datoteka nije ispravan PDF. Provjerite je li cijela.',
      errBadMany: 'Neke datoteke nisu ispravni PDF-ovi. Uklonite ih za nastavak.',
      errTooBig: 'Datoteka je prevelika za otključavanje na ovom uređaju. Pokušajte na računalu.',
      errEngine: 'Alat za otključavanje nije se učitao. Osvježite stranicu i pokušajte ponovno.',
    },
  };

  function detect() {
    try {
      const saved = localStorage.getItem('lang');
      if (LANGS.includes(saved)) return saved;
    } catch { /* storage blocked */ }
    const browser = (navigator.languages || [navigator.language || 'en']).map((l) => l.toLowerCase());
    return browser.some((l) => /^(hr|bs|sr)\b/.test(l)) ? 'hr' : 'en';
  }

  let lang = detect();

  function t(key, params = {}) {
    const v = STRINGS[lang][key] ?? STRINGS.en[key];
    return typeof v === 'function' ? v(params) : v;
  }

  // Static text: elements with data-i18n="key" get their text; data-i18n-attr="attr:key" sets an attribute.
  // Text pages: blocks with data-lang="en" / "hr" are shown for the matching language only.
  function apply() {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-attr]').forEach((el) => {
      const [attr, key] = el.dataset.i18nAttr.split(':');
      el.setAttribute(attr, t(key));
    });
    document.querySelectorAll('[data-lang]').forEach((el) => { el.hidden = el.dataset.lang !== lang; });
    // The switch is written in the other language: mark it so screen readers pronounce it right
    document.querySelectorAll('[data-lang-switch]').forEach((el) => { el.lang = lang === 'en' ? 'hr' : 'en'; });
    // <html data-title-en="…" data-title-hr="…"> on text pages; the app page uses its string table
    const root = document.documentElement.dataset;
    const pageTitle = lang === 'hr' ? root.titleHr : root.titleEn;
    document.title = pageTitle || t('pageTitle');
  }

  function set(next) {
    lang = next;
    try { localStorage.setItem('lang', lang); } catch { /* storage blocked */ }
    apply();
    document.dispatchEvent(new CustomEvent('langchange'));
  }

  document.addEventListener('DOMContentLoaded', () => {
    apply();
    document.querySelectorAll('[data-lang-switch]').forEach((btn) => {
      btn.addEventListener('click', () => set(lang === 'en' ? 'hr' : 'en'));
    });
  });

  return { t, get lang() { return lang; }, set, apply };
})();
