// node test/run.js  - checks parsing, mojibake, scoring, Bangkok time, CSV, zip reading and the built HTML.
const fs = require('fs'), path = require('path'), assert = require('assert');
const S = require('../src/core.js');
const { loadRules, build } = require('../scripts/build.js');
const root = path.join(__dirname, '..');
const C = S.compileRules(loadRules());
let pass = 0;
function t(name, fn) { return Promise.resolve().then(fn).then(() => { pass++; console.log('ok  ', name); }, e => { console.error('FAIL', name, '\n', e.message); process.exitCode = 1; }); }
function diskFiles(dir) {
  const out = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) walk(p);
      else out.push({ path: path.relative(root, p), size: fs.statSync(p).size, text: async () => fs.readFileSync(p, 'utf8') });
    }
  })(dir);
  return out;
}
const expected = JSON.parse(fs.readFileSync(path.join(root, 'fixtures/expected.json'), 'utf8'));

(async () => {
  await t('mojibake: FB latin1-escaped UTF-8 becomes Thai', () => {
    assert.strictEqual(S.fixMojibake('à¸ªà¸§à¸±à¸ªà¸\u0094à¸µ'), 'สวัสดี');
    assert.strictEqual(S.fixMojibake('สวัสดี'), 'สวัสดี');
    assert.strictEqual(S.fixMojibake('café'), 'café'); // invalid UTF-8 stays as is
    assert.strictEqual(S.fixMojibake('plain'), 'plain');
  });

  let fb;
  await t('facebook: reads posts + comments, skips messages', async () => {
    const r = await S.loadFiles(diskFiles(path.join(root, 'fixtures/facebook')));
    fb = r.items.sort((a, b) => a.ts - b.ts);
    assert.strictEqual(fb.length, expected.facebook.length);
    assert.strictEqual(fb[0].text, 'วันนี้กินข้าวมันไก่ อร่อยมาก');
    assert.ok(!fb.some(x => /ข้อความส่วนตัว/.test(x.text)), 'messages must not be scanned');
    assert.strictEqual(fb.filter(x => x.kind === 'comment').length, 2);
    assert.strictEqual(fb[9].text, 'รูปทะเลสวยๆ'); // photo-only post uses media description
  });
  await t('facebook: levels match expected', () => {
    const got = fb.map(x => S.scoreItem(x, C).level || 'none');
    assert.deepStrictEqual(got, expected.facebook);
  });
  await t('facebook: post URL found when present, else null (Activity Log)', () => {
    assert.strictEqual(fb[5].url, 'https://www.facebook.com/example.page/posts/1234567890');
    assert.strictEqual(fb[0].url, null);
  });
  await t('facebook: Bangkok time', () => assert.strictEqual(S.formatBkk(fb[0].ts), '2025-01-01 09:53'));

  let xs;
  await t('x: parses tweets.js and builds URLs with username from account.js', async () => {
    const r = await S.loadFiles(diskFiles(path.join(root, 'fixtures/x')));
    xs = r.items;
    assert.strictEqual(r.username, 'example_user');
    assert.strictEqual(xs.length, 4);
    assert.strictEqual(xs[1].url, 'https://x.com/example_user/status/1000000000000000002');
    assert.strictEqual(xs[2].kind, 'repost');
    assert.strictEqual(xs[3].kind, 'reply');
    assert.ok(xs[3].text.includes('&') && !xs[3].text.includes('&amp;'));
    assert.strictEqual(S.formatBkk(xs[1].ts), '2025-01-01 22:30');
  });
  await t('x: URL falls back to /i/web/status without account.js', () => {
    const one = S.parseX(fs.readFileSync(path.join(root, 'fixtures/x/data/tweets.js'), 'utf8'), null)[0];
    assert.strictEqual(one.url, 'https://x.com/i/web/status/1000000000000000001');
  });
  await t('x: levels match expected', () => {
    assert.deepStrictEqual(xs.map(x => S.scoreItem(x, C).level || 'none'), expected.x);
  });

  await t('x: long posts get their full text, community posts and likes are read', async () => {
    const r = await S.loadFiles(diskFiles(path.join(root, 'fixtures/x-extra')));
    const by = id => r.items.find(x => x.id === id);
    assert.strictEqual(r.items.length, 5);
    const long = by('x-2000000000000000001');
    assert.ok(long.text.includes('ศาลเตี้ย') && !long.text.includes('t.co'), 'full text replaces the shortened copy');
    assert.strictEqual(long.url, 'https://x.com/example_user/status/2000000000000000001');
    assert.ok(S.scoreItem(long, C).level, 'risk past the 280-character cut is found');
    assert.strictEqual(by('xn-3000000000000000002').url, 'https://x.com/example_user');
    assert.strictEqual(by('x-2000000000000000002').kind, 'post');
    const like = by('xl-4000000000000000001');
    assert.strictEqual(like.kind, 'like');
    assert.strictEqual(S.formatBkk(like.ts), '');
    assert.ok(S.scoreItem(like, C).level && !S.scoreItem(by('xl-4000000000000000002'), C).level);
    assert.ok(S.toCsv(S.scanItems([like], C)).includes(',like,กดถูกใจ,'));
  });
  await t('x: old archive name tweet.js is accepted, direct messages are not', () => {
    assert.ok(S.isXTweetsFile('data/tweet.js') && S.isXTweetsFile('data/tweets-part1.js') && S.isXTweetsFile('data/community-tweet.js'));
    assert.ok(!S.isXTweetsFile('data/direct-messages.js') && !S.isXTweetsFile('data/deleted-tweets.js'));
  });

  await t('false-positive guards (ศาลา, สถาบันการเงิน, plain mentions)', () => {
    for (const s of ['ไปไหว้ศาลพระภูมิ', 'นั่งที่ศาลาวัด', 'สถาบันการเงินปรับดอกเบี้ย', 'สถาบันวิจัยเปิดรับสมัคร', 'ไปกินข้าวกับแม่'])
      assert.strictEqual(S.scoreItem({ text: s }, C).level, null, s);
  });
  await t('English word boundaries (no "coup" inside "coupon")', () => {
    assert.strictEqual(S.scoreItem({ text: 'got a coupon today' }, C).level, null);
  });

  await t('csv: BOM, header, quoting, Bangkok date', () => {
    const rows = S.scanItems(fb, C).filter(r => r.result.level);
    const csv = S.toCsv(rows);
    assert.ok(csv.startsWith('\ufefflevel,level_th,score,date_bangkok'));
    assert.strictEqual(csv.split('\r\n').length, rows.length + 1);
    assert.ok(csv.includes('2025-01-01 11:53'));
    const inj = S.toCsv([{ item: { ts: 0, platform: 'x', kind: 'post', text: '=HYPERLINK("http://evil")', url: '+cmd' }, result: { level: 'low', score: 2, categories: [], terms: ['-x'], reasons: ['@a'] } }]).split('\r\n')[1];
    assert.ok(inj.includes("\"'=HYPERLINK(") && inj.includes(",'+cmd,") && inj.includes(",'-x,") && inj.includes(",'@a,"), 'formula cells are neutralised: ' + inj);
    assert.ok(csv.split('\r\n')[0].endsWith(',status,ai_verdict,ai_reason'));
    const marked = S.toCsv(rows, it => (it === rows[0].item ? 'done' : undefined)).split('\r\n');
    assert.ok(marked[1].endsWith(',จัดการแล้ว,,') && marked[2].endsWith(',,,'));
    assert.ok(S.toCsv(rows, null, () => ({ v: 'fine', reason: 'เล่าข่าว' })).split('\r\n')[1].endsWith(',น่าจะไม่เสี่ยง,เล่าข่าว'));
  });
  await t('marks: saved key is a one-way code, stable, and holds no id, date or text', () => {
    const k = S.markKey(xs[1].id);
    assert.strictEqual(k, S.markKey(xs[1].id));
    assert.ok(/^[a-z0-9]{8,14}$/.test(k) && !k.includes('1000000000000000002'));
    const keys = new Set(fb.concat(xs).map(x => S.markKey(x.id)));
    assert.strictEqual(keys.size, fb.length + xs.length);
  });

  await t('zip: reads FB + X straight from .zip (deflate)', async () => {
    const zp = '/tmp/selfcheck-fixture.zip';
    require('child_process').execFileSync('python3', ['-c',
      'import zipfile,os,sys\nz=zipfile.ZipFile(sys.argv[1],"w",zipfile.ZIP_DEFLATED)\n' +
      'for d,_,fs in os.walk("fixtures"):\n  [z.write(os.path.join(d,f)) for f in fs]\nz.close()', zp], { cwd: root });
    const blob = await fs.openAsBlob(zp);
    const files = await S.filesFromZip(blob, 'export.zip');
    const r = await S.loadFiles(files);
    assert.strictEqual(r.items.length, expected.facebook.length + expected.x.length + 5);
    assert.strictEqual(r.username, 'example_user');
  });

  await t('rules: every term has weight 1-3, every category has law + reason', () => {
    const { categories, modifiers } = loadRules();
    for (const c of categories) {
      assert.ok(c.id && c.label_th && c.law && c.reason_th, c.id);
      for (const term of c.terms) assert.ok(term.w >= 1 && term.w <= 3 && (term.t || term.re), JSON.stringify(term));
    }
    for (const co of modifiers.combos) assert.ok(co.reason_th);
  });

  await t('index.html is built from current sources and has no network references', () => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    assert.strictEqual(html, build('basic'), 'run: node scripts/build.js');
    assert.ok(/Content-Security-Policy[^>]*default-src 'none'/.test(html));
    assert.ok(/connect-src 'none'/.test(html));
    const scriptSrc = html.match(/script-src ([^;]*);/)[1];
    assert.ok(!scriptSrc.includes('unsafe') && scriptSrc.split(' ').length === 3 && !html.includes('localhost:11434') && /^('sha256-[A-Za-z0-9+\/=]+' ?)+$/.test(scriptSrc), 'scripts must be allowed by hash only');
    assert.ok(!/ on[a-z]+=/.test(html.replace(/<script>[\s\S]*?<\/script>/g, '')), 'no inline event handlers');
    assert.ok(!/<script[^>]+src=|<link[^>]+href="(?!data:)|fetch\(|XMLHttpRequest|sendBeacon|WebSocket|import\(/.test(html), 'no external loads');
  });

  await t('full.html: same page plus the model script, and it may reach this computer only', () => {
    const html = fs.readFileSync(path.join(root, 'full.html'), 'utf8');
    assert.strictEqual(html, build('full'), 'run: node scripts/build.js');
    assert.strictEqual(html.match(/connect-src ([^;]*);/)[1], 'http://localhost:11434');
    assert.ok(/default-src 'none'/.test(html) && html.match(/script-src ([^;]*);/)[1].split(' ').length === 4 && !/script-src[^;]*unsafe/.test(html));
    const calls = [...html.matchAll(/fetch\(([^,)]*)/g)].map(m => m[1].trim());
    assert.ok(calls.length === 2 && calls.every(c => /^BASE \+ '\/api\/(tags|chat)'$/.test(c)), 'every request goes to BASE: ' + calls.join(' | '));
    assert.ok(!/<script[^>]+src=|<link[^>]+href="(?!data:)|XMLHttpRequest|sendBeacon|WebSocket|import\(/.test(html));
  });
  await t('model helpers: cloud models are refused, replies are parsed strictly, post text is fenced', () => {
    assert.ok(S.isLocalModel({ name: 'gemma3:4b', size: 3.3e9 }));
    assert.ok(!S.isLocalModel({ name: 'deepseek-v4-flash:cloud', size: 332, remote_host: 'https://ollama.com' }));
    assert.ok(!S.isLocalModel({ name: 'some-model-cloud', size: 4e9 }) && !S.isLocalModel({ name: 'x', size: 4e9, remote_model: 'y' }));
    assert.deepStrictEqual(S.parseAiReply('ok {"verdict":"fine","reason":"เล่า   ข่าว"}'), { v: 'fine', reason: 'เล่า ข่าว' });
    assert.strictEqual(S.parseAiReply('{"verdict":"delete everything","reason":"x"}'), null);
    assert.strictEqual(S.parseAiReply('ขอโทษ ตอบไม่ได้'), null);
    const msgs = S.aiMessages({ kind: 'like', text: 'ก'.repeat(5000) });
    assert.ok(msgs[1].content.startsWith('ประเภท: กดถูกใจ\nสแกนด้วยคำพบ: ไม่พบอะไร') && msgs[1].content.length < 1650 && msgs[1].content.includes('<<<'));
    const hinted = S.aiMessages({ kind: 'post', text: 'ศาลเตี้ยชัดๆ' }, S.scoreItem({ text: 'ศาลเตี้ยชัดๆ' }, C))[1].content;
    assert.ok(/สแกนด้วยคำพบ: .+\(คำที่พบ: .*ศาลเตี้ย/.test(hinted), hinted);
    const sys = msgs[0].content;
    assert.ok(['1. สถาบัน', '2. ศาล', '3. คนหรือองค์กร', '4. ข่าวลือ', '5. ข้อมูลส่วนตัว', '6. การพนัน'].every(k => sys.includes(k)), 'all six topics are listed');
  });

  console.log(`\n${pass} tests passed` + (process.exitCode ? ' (some failed)' : ''));
})();
