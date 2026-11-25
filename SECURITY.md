# Security

The promise this project makes is simple: **the page never sends your data anywhere.** Anything that breaks that promise is a security bug, however small.

## What counts
- Any way for `index.html` to make a network request, load outside code, or pass data to another site.
- Any way for the content of an export file (a post, a name, a URL) to run as code in the page.
- Anything saved on the device beyond the one-way row codes described in `PRIVACY.md`.
- Any way for `full.html` to reach anything other than `http://localhost:11434`, or to use a model that is not running locally.
- A committed `index.html` or `full.html` that does not match `node scripts/build.js`.

## How to report
Use GitHub's private vulnerability reporting on this repository (Security → Report a vulnerability). Please do not open a public issue for these, and never attach real posts or a real export; a synthetic example is enough.

## How to check the promise yourself
- Open DevTools → Network while scanning: it stays empty.
- Read the `Content-Security-Policy` tag at the top of `index.html`: `default-src 'none'`, `connect-src 'none'`, scripts allowed by hash only.
- Run `node test/run.js`: it rebuilds the page and fails if the committed file differs or contains a network call.
