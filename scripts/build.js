// Inline rules/*.json and src/*.js into single offline pages.
//   index.html  basic scan: the page cannot connect to anything (connect-src 'none')
//   full.html   full scan:  same page plus src/ai.js, allowed to reach the Ollama program on this computer only
// Usage: node scripts/build.js
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..');
const OLLAMA = 'http://localhost:11434';
function loadRules() {
  const dir = path.join(root, 'rules');
  const categories = fs.readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'modifiers.json').sort()
    .map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  const modifiers = JSON.parse(fs.readFileSync(path.join(dir, 'modifiers.json'), 'utf8'));
  return { categories, modifiers };
}
function build(variant) {
  const full = variant === 'full';
  const rules = loadRules();
  const safe = s => s.replace(/<\/script/gi, '<\\/script');
  const src = f => safe(fs.readFileSync(path.join(root, 'src', f), 'utf8'));
  const swap = (html, from, to) => { if (!html.includes(from)) throw new Error('template is missing: ' + from); return html.replace(from, () => to); };
  let html = fs.readFileSync(path.join(root, 'src/template.html'), 'utf8');
  html = swap(html, '/*RULES*/', 'window.SELFCHECK_RULES = ' + safe(JSON.stringify(rules)) + ';');
  html = swap(html, '/*CORE*/', src('core.js'));
  html = swap(html, '/*APP*/', src('app.js'));
  html = swap(html, '<!--AI-->', full ? '<script>' + src('ai.js') + '</script>' : '');
  if (full) {
    html = swap(html, '<body data-build="basic">', '<body data-build="full">');
    html = swap(html, "connect-src 'none'", 'connect-src ' + OLLAMA);
  }
  // Only the exact scripts in this file may run: list their SHA-256 hashes instead of 'unsafe-inline'.
  const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(m => "'sha256-" + crypto.createHash('sha256').update(m[1], 'utf8').digest('base64') + "'");
  if (hashes.length !== (full ? 4 : 3)) throw new Error('unexpected number of scripts: ' + hashes.length);
  return swap(html, "script-src 'unsafe-inline'", 'script-src ' + hashes.join(' '));
}
module.exports = { loadRules, build, OLLAMA };
if (require.main === module) {
  fs.writeFileSync(path.join(root, 'index.html'), build('basic'));
  fs.writeFileSync(path.join(root, 'full.html'), build('full'));
  console.log('wrote index.html and full.html');
}
