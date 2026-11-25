/* Full scan only (full.html). Talks to the Ollama program on this computer and to nothing else:
   the page's Content-Security-Policy allows connections to http://localhost:11434 only. */
(function () {
  'use strict';
  var S = window.SelfCheck, A = window.SelfCheckApp;
  var BASE = 'http://localhost:11434';
  var $ = function (id) { return document.getElementById(id); };
  var connected = false, running = false, stopAsked = false;

  // ---- setup instructions: operating system and the exact value Ollama must be told to trust ----
  function setOs(win) {
    $('osMac').setAttribute('aria-pressed', String(!win)); $('osWin').setAttribute('aria-pressed', String(win));
    document.querySelectorAll('.os-mac').forEach(function (e) { e.hidden = win; });
    document.querySelectorAll('.os-win').forEach(function (e) { e.hidden = !win; });
  }
  $('osMac').addEventListener('click', function () { setOs(false); });
  $('osWin').addEventListener('click', function () { setOs(true); });
  setOs(/win/i.test(navigator.platform || navigator.userAgent || ''));
  var hosted = /^https?:$/.test(location.protocol);
  document.querySelectorAll('.originVal').forEach(function (e) { e.textContent = hosted ? location.origin : '*'; });
  $('originWarn').hidden = hosted;

  function say(msg) { $('aiStatus').textContent = msg; }
  function prog(msg) { $('aiProg').textContent = msg; }

  $('aiConnect').addEventListener('click', async function () {
    say('กำลังเชื่อมต่อ…');
    var models;
    try {
      var r = await fetch(BASE + '/api/tags');
      if (!r.ok) throw new Error(String(r.status));
      models = (await r.json()).models || [];
    } catch (e) {
      connected = false; $('aiStart').disabled = true; $('aiModel').hidden = true;
      say('เชื่อมต่อไม่ได้ ตรวจว่าเปิดโปรแกรม Ollama อยู่ และทำข้อ 3 แล้วปิดเปิด Ollama ใหม่หลังตั้งค่า');
      return;
    }
    var local = models.filter(S.isLocalModel);
    if (!local.length) {
      connected = false; $('aiStart').disabled = true; $('aiModel').hidden = true;
      say(models.length ? 'เชื่อมต่อได้ แต่มีเฉพาะโมเดลแบบ cloud ซึ่งส่งข้อความออกนอกเครื่อง จึงไม่ให้ใช้ ดาวน์โหลดโมเดลที่รันในเครื่องตามข้อ 2 ก่อน'
        : 'เชื่อมต่อได้ แต่ยังไม่มีโมเดลในเครื่อง ดาวน์โหลดตามข้อ 2 ก่อน');
      return;
    }
    var sel = $('aiModel'); sel.textContent = '';
    local.forEach(function (m) { var o = document.createElement('option'); o.value = m.name; o.textContent = m.name; sel.appendChild(o); });
    sel.hidden = false; connected = true; $('aiStart').disabled = false;
    say('เชื่อมต่อแล้ว พบโมเดลในเครื่อง ' + local.length + ' ตัว เลือกตัวที่จะใช้ พอเปิดไฟล์ในขั้นที่ ๓ โมเดลจะเริ่มอ่านโพสต์ที่ติดธงเอง');
    prog('พร้อมแล้ว');
    if (A.flagged().length) start('flagged');
  });

  async function ask(model, item, result) {
    var r = await fetch(BASE + '/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      // think:false: models that reason before answering would otherwise spend the whole reply budget on the reasoning and return nothing
      body: JSON.stringify({ model: model, stream: false, think: false, format: S.AI_FORMAT, options: { temperature: 0, num_predict: 400 }, messages: S.aiMessages(item, result) })
    });
    if (!r.ok) throw new Error('Ollama ตอบ ' + r.status);
    var j = await r.json();
    return S.parseAiReply(j.message && j.message.content) || { v: 'error', reason: 'โมเดลตอบไม่เป็นรูปแบบที่อ่านได้' };
  }

  $('aiStop').addEventListener('click', function () { stopAsked = true; prog('กำลังหยุดหลังโพสต์นี้…'); });
  async function start(scope) {
    if (running || !connected) return;
    var model = $('aiModel').value;
    var todo = function (r) { return !A.judged(r.item.id); };
    var queue = A.flagged().filter(todo);
    if (scope === 'all') queue = queue.concat(A.unflagged().filter(todo));
    if (!queue.length) { prog('ไม่มีโพสต์ที่ยังไม่ได้อ่าน'); return; }
    running = true; stopAsked = false; $('aiStart').disabled = true; $('aiStop').hidden = false;
    var t0 = performance.now(), done = 0, failed = null;
    for (var i = 0; i < queue.length && !stopAsked; i++) {
      try { A.setAi(queue[i], await ask(model, queue[i].item, queue[i].result)); }
      catch (e) { failed = e.message || 'เชื่อมต่อ Ollama ไม่ได้'; break; }
      done++;
      var left = Math.round((performance.now() - t0) / done * (queue.length - done) / 60000);
      $('aiBar').style.width = (done / queue.length * 100).toFixed(1) + '%';
      prog('โมเดลอ่านแล้ว ' + done.toLocaleString() + ' จาก ' + queue.length.toLocaleString() + ' โพสต์' + (left >= 1 ? ' เหลือประมาณ ' + left + ' นาที' : ''));
      if (done % 10 === 0) A.refresh();
    }
    running = false; $('aiStart').disabled = false; $('aiStop').hidden = true; A.refresh();
    prog(failed ? 'หยุดที่ ' + done + ' โพสต์ เพราะ ' + failed + ' ตรวจว่า Ollama ยังเปิดอยู่ แล้วกดเริ่มอีกครั้งเพื่ออ่านต่อ'
      : (stopAsked ? 'หยุดแล้ว อ่านไป ' : 'เสร็จแล้ว อ่านไป ') + done.toLocaleString() + ' โพสต์ ดูความเห็นของโมเดลได้ในแต่ละรายการ หรือกรองด้วยเมนูด้านล่าง');
  }
  $('aiStart').addEventListener('click', function () { start($('aiScope').value); });
  // After a file is scanned, read the flagged posts straight away if a model is connected. Reading every post stays a manual choice.
  A.onScanned = function () { if (connected && !running && A.flagged().length) start('flagged'); };
})();
