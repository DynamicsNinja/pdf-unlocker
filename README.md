# Unlock PDFs

**[unlockpdf.ficdev.xyz](https://unlockpdf.ficdev.xyz)** removes the password from PDFs, entirely
in your browser. Files and passwords never leave your device.

- Unlock one or many PDFs at once; several are saved as a single ZIP.
- Leave the password empty to remove print/copy/edit restrictions from PDFs that open without one.
- Works offline once loaded (installable as an app).
- English and Croatian.
- No accounts, cookies, analytics or server logs.

## How it works

The page runs [qpdf](https://github.com/qpdf/qpdf) compiled to WebAssembly
([qpdf-wasm](https://github.com/neslinesli93/qpdf-wasm)). For each file it calls
`qpdf --password=… --decrypt in.pdf out.pdf` in the browser and saves the result.
It does not guess or crack passwords.

Privacy is enforced, not just promised: nginx serves every page with a
Content-Security-Policy whose `connect-src 'self'` lets the page talk only to its own origin,
and the server accepts nothing but `GET`/`HEAD` requests.

| Path | What it is |
|---|---|
| `public/index.html` | The app page (layout and styles) |
| `public/app.js` | File handling, unlocking with qpdf, saving |
| `public/zip.js` | Small store-only ZIP writer for multi-file downloads |
| `public/i18n.js` | English and Croatian text |
| `public/sw.js` | Service worker for offline use |
| `public/vendor/` | qpdf compiled to WebAssembly |
| `nginx.conf`, `security-headers.conf` | Server config and security headers |
| `design/` | Sources for the sharing image and icons (not deployed) |

## Run it locally

It's a static site. Serve `public/` with any web server, for example:

```sh
python -m http.server 8000 --directory public
```

Or build the production image (nginx with the security headers):

```sh
docker build -t unlock-pdfs .
docker run -p 8080:80 unlock-pdfs
```

## Security

See [SECURITY.md](SECURITY.md) to report a problem privately.

## License

MIT, see [LICENSE](LICENSE). Third-party components keep their own licenses: see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
