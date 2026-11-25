# Brief: เช็คโพสต์ (CheckPost TH), handoff to Claude Code

> Name decided 25 Nov 2026: เช็คโพสต์ / CheckPost TH, repo `checkpost` under the umbrella GitHub org `selfguard-th` (chosen 25 Nov 2026; `selfguard` alone was taken). Earlier drafts used Post Detox TH.

## Goal
An open-source, privacy-first tool that lets Thai people scan THEIR OWN social media data export for legal-risk posts (lese majeste s.112, Computer Crime Act s.14, defamation, contempt of court, election or official defamation, other people's personal data, gambling or investment ads), so they can make those posts private or delete them ("detox"). Not legal advice.

## Non-negotiable principles
1. **Own data only.** Input is the user's own downloaded export (Facebook "Download your information" JSON; X archive `data/tweets.js`). No login-based scanning, no scraping, and no way to look up someone else's account, to prevent abuse such as hunting people's posts to file complaints.
2. **No data leaves the device.** A single static `index.html` that runs entirely in the browser and works offline. A strict CSP blocks all network calls (`connect-src 'none'`), with no CDN, analytics, accounts or server.
3. **Verifiable.** The code is public on GitHub, served via GitHub Pages (`selfguard-th.github.io/checkpost`), and builds reproducibly.
4. **Repo is not a collection of risky content.** Rules are neutral, categorized terms with weights and reasons. Fixtures are synthetic and mild. No real posts from anyone, and never commit real exports (`.gitignore` already covers this).
5. **Neutral branding.** No "112" or political words in the name or org. "s.112" may appear in the description and SEO.
6. **Disclaimer everywhere:** not legal advice, it may miss things, and it may flag too much.

## Current state (v0 prototype, in this folder)
- `index.html` is built from `src/core.js` (parsing and scoring), `src/app.js` (UI) and `src/template.html` via `node scripts/build.js`.
- `rules/` has 8 categories as JSON with weights 1-3. `modifiers.json` holds tone words (sarcasm, threat, hearsay, naming a person) that only add score alongside a risk category. Thresholds are low ≥2, medium ≥4, high ≥7.
- Parsers: the FB JSON (fixes the latin1 mojibake, reads posts, comments and group posts, skips messages) and X `tweets.js` (builds status URLs). It can also read a .zip directly.
- The UI is in Thai, with a sortable and filterable table (Bangkok time, level, category and section, reason, highlighted snippet, link) and CSV export (UTF-8 BOM).
- Tests: `node test/run.js` (14 passing).
- Benchmark against a manual review of a real account (6,331 FB posts): high plus medium recall was 13/13 and low recall was 26/35. Precision at medium and above was only about 37%, so there are many false positives. The numbers are optimistic because the rules were tuned on the same set.
- See `CONCEPT.md` (Thai) for the product concept, safeguards and roadmap.

## Tasks for v1 (suggested order)
1. **Reduce false positives:** better context rules (respectful vs sarcastic, quotes and news shares), a per-row "not risky / handled" toggle saved only in localStorage, and an option to export the list of handled rows.
2. **Optional local AI context check:** re-check ONLY the flagged posts with a small model running locally (WebGPU in-browser such as WebLLM with a small Gemma/Qwen, or a localhost Ollama endpoint the user opts into). The default stays off, and when it is on, CSP must allow only localhost. Show the AI's reason next to the rule reason.
3. **Facebook links:** the FB export has no post URLs. Improve the guidance, for example a deep link to the Activity Log filtered by year and month.
4. **More inputs:** the FB HTML export (or a clear message to re-download as JSON), plus Instagram and Threads exports later.
5. **Text in images:** later, optional local OCR (tesseract.js with a Thai model, bundled with no CDN).
6. **Repo hygiene:** GitHub Actions to run the tests, build, verify that `index.html` matches the build and deploy to Pages; SECURITY.md; CONTRIBUTING.md with rules for adding terms (neutral wording, no real posts).
7. **i18n:** Thai default plus English.

## Out of scope
Any server, login or OAuth, scraping, telemetry, or storing user data. Auto-deleting posts (the user acts themselves via the links). Collecting real examples of offending posts.

## Before public launch (owner decisions)
- The owner creates the GitHub org `selfguard-th` and the repo `checkpost` themselves (separate email suggested).
- A rights lawyer reviews the UI wording, disclaimer and rules.
- Invite security or digital-rights community reviewers to audit the code publicly.
