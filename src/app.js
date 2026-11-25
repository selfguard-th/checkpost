/* Browser UI. Depends on window.SelfCheck (core.js) and window.SELFCHECK_RULES (inlined at build). */
(function () {
  'use strict';
  var S = window.SelfCheck;
  var compiled = S.compileRules(window.SELFCHECK_RULES);
  var rows = [];              // {item, result} for flagged items only
  var others = [];            // scanned but not flagged; only the full scan reads these
  var ai = {};                // item id -> {v, reason} from the local model (full scan only)
  var scanned = 0;
  
  var ICON_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.2-8.3L2 3h6.4l4.4 5.8L17.8 3zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5z"/></svg>';
  var ICON_FB = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#fff"/><path fill="#1b66d1" d="M13.6 21v-7.2h2.4l.4-2.9h-2.8V9.1c0-.8.3-1.4 1.5-1.4h1.4V5.1c-.3 0-1.1-.1-2.1-.1-2.1 0-3.5 1.3-3.5 3.6v2.3H8.5v2.9h2.4V21h2.7z"/></svg>';
  var LV_ORDER = { high: 3, medium: 2, low: 1 };
  var $ = function (id) { return document.getElementById(id); };

  // ---- per-row marks, kept only in this browser's localStorage as one-way codes ----
  var STORE_KEY = 'selfcheck.marks.v1';
  var marks = {};
  try { marks = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (e) { marks = {}; }
  function saveMarks() { try { localStorage.setItem(STORE_KEY, JSON.stringify(marks)); } catch (e) { /* private mode: marks last until the tab closes */ } }
  function markOf(item) { return marks[S.markKey(item.id)]; }
  function setMark(id, m) { var k = S.markKey(id); if (marks[k] === m) delete marks[k]; else marks[k] = m; saveMarks(); }

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function status(msg) { $('status').textContent = msg; }

  // ---- collect files from inputs / drag-drop ----
  function wrapFile(f, path) { return { path: path || f.webkitRelativePath || f.name, size: f.size, text: function () { return f.text(); }, blob: f }; }
  async function expand(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (/\.zip$/i.test(f.path)) {
        try { out = out.concat(await S.filesFromZip(f.blob, f.path)); }
        catch (e) { status('เปิด zip ไม่ได้: ' + f.path + ' (' + e.message + ')'); }
      } else out.push(f);
    }
    return out;
  }
  function readEntry(entry, prefix) {
    return new Promise(function (resolve) {
      if (entry.isFile) entry.file(function (f) { resolve([wrapFile(f, prefix + entry.name)]); }, function () { resolve([]); });
      else if (entry.isDirectory) {
        var reader = entry.createReader(), all = [];
        (function more() {
          reader.readEntries(async function (ents) {
            if (!ents.length) {
              var res = [];
              for (var i = 0; i < all.length; i++) res = res.concat(await readEntry(all[i], prefix + entry.name + '/'));
              resolve(res);
            } else { all = all.concat(Array.from(ents)); more(); }
          }, function () { resolve([]); });
        })();
      } else resolve([]);
    });
  }

  async function run(list) {
    status('กำลังเตรียมไฟล์…');
    var files = await expand(list);
    var t0 = performance.now();
    var loaded = await S.loadFiles(files, function (i, n) { status('กำลังอ่านไฟล์ ' + i + '/' + n + '…'); });
    if (loaded.notes.indexOf('html') >= 0 && !loaded.items.length) {
      status('ไฟล์ที่เลือกเป็นรูปแบบ HTML กรุณาดาวน์โหลดข้อมูล Facebook ใหม่แบบ JSON'); return;
    }
    if (!loaded.items.length) { status('ไม่พบโพสต์ในไฟล์ที่เลือก ลองเลือกไฟล์ .zip ทั้งไฟล์ หรือโฟลเดอร์ที่แตกแล้ว'); return; }
    status('กำลังสแกน ' + loaded.items.length.toLocaleString() + ' รายการ…');
    await new Promise(function (r) { setTimeout(r, 10); });
    var all = S.scanItems(loaded.items, compiled);
    scanned += all.length;
    var have = {}; rows.forEach(function (r) { have[r.item.id] = 1; });
    others.forEach(function (r) { have[r.item.id] = 1; });
    all.forEach(function (r) { if (have[r.item.id]) return; (r.result.level ? rows : others).push(r); });
    status('เสร็จแล้ว อ่าน ' + loaded.filesUsed + ' ไฟล์ สแกน ' + all.length.toLocaleString() + ' รายการ ใช้เวลา ' + ((performance.now() - t0) / 1000).toFixed(1) + ' วินาที' +
      (loaded.notes.length ? ' (มีไฟล์ที่อ่านไม่ได้ ' + loaded.notes.filter(function (n) { return n !== 'html'; }).length + ' ไฟล์)' : ''));
    fillCatFilter(); render();
    if (window.SelfCheckApp.onScanned) window.SelfCheckApp.onScanned();   // full scan: let the local model start on its own
  }

  function fillCatFilter() {
    var sel = $('fltCat'), cur = sel.value, seen = {};
    rows.forEach(function (r) { r.result.categories.forEach(function (c) { seen[c.id] = c.label_th; }); });
    sel.innerHTML = '<option value="">ทุกหมวด</option>' + Object.keys(seen).map(function (k) { return '<option value="' + esc(k) + '">' + esc(seen[k]) + '</option>'; }).join('');
    sel.value = cur;
  }

  function filtered() {
    var lv = {}; document.querySelectorAll('.flt').forEach(function (c) { lv[c.value] = c.checked; });
    var plat = $('fltPlat').value, cat = $('fltCat').value, q = $('q').value.trim().toLowerCase(), mk = $('fltMark').value, kd = $('fltKind').value, av = $('fltAi').value;
    var out = rows.filter(function (r) {
      var m = markOf(r.item) || 'todo';
      return lv[r.result.level] && (mk === 'all' || mk === m) && (!av || ((ai[r.item.id] || {}).v || 'none') === av) && (!kd || r.item.kind === kd) && (!plat || r.item.platform === plat) &&
        (!cat || r.result.categories.some(function (c) { return c.id === cat; })) &&
        (!q || r.item.text.toLowerCase().indexOf(q) >= 0);
    });
    var mode = $('sort').value;
    var key = function (r) { return mode === 'level' ? LV_ORDER[r.result.level] * 1000 + r.result.score : (r.item.ts || 0); };
    var dir = mode === 'old' ? 1 : -1;
    out.sort(function (a, b) { var x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * dir || (b.item.ts || 0) - (a.item.ts || 0); });
    return out;
  }

  function highlight(text, result) {
    var snip = S.snippet(text, result.hits, 300), ranges = [];
    compiled.groups.forEach(function (g) {
      g.terms.forEach(function (t) {
        if (result.terms.indexOf(t.label) < 0) return;
        var re = new RegExp(t.re.source, t.re.flags), m;
        while ((m = re.exec(snip))) { if (!m[0].length) { re.lastIndex++; continue; } ranges.push([m.index, m.index + m[0].length]); }
      });
    });
    ranges.sort(function (a, b) { return a[0] - b[0]; });
    var html = '', pos = 0;
    ranges.forEach(function (r) {
      if (r[0] < pos) return;
      html += esc(snip.slice(pos, r[0])) + '<mark>' + esc(snip.slice(r[0], r[1])) + '</mark>'; pos = r[1];
    });
    return html + esc(snip.slice(pos));
  }

  function render() {
    $('results').hidden = false; $('noresults').hidden = true;
    var c = { high: 0, medium: 0, low: 0 }, left = 0;
    rows.forEach(function (r) { c[r.result.level]++; if (!markOf(r.item)) left++; });
    $('stats').innerHTML =
      '<div class="stat">สแกนแล้ว<b>' + scanned.toLocaleString() + '</b></div>' +
      '<div class="stat">ติดธง<b>' + rows.length.toLocaleString() + '</b></div>' +
      '<div class="stat">ยังไม่จัดการ<b>' + left.toLocaleString() + '</b></div>' +
      '<div class="stat"><span class="lv high">สูง</span><b>' + c.high + '</b></div>' +
      '<div class="stat"><span class="lv medium">กลาง</span><b>' + c.medium + '</b></div>' +
      '<div class="stat"><span class="lv low">ต่ำ</span><b>' + c.low + '</b></div>';
    var list = filtered();
    $('shown').textContent = 'แสดง ' + list.length.toLocaleString() + ' จาก ' + rows.length.toLocaleString() + ' รายการที่ติดธง';
    var shownMax = 1000;
    var LV_FULL = { high: 'เสี่ยงสูง', medium: 'เสี่ยงกลาง', low: 'เสี่ยงต่ำ' };
    $('list').innerHTML = (list.length ? '' : '<p class="empty">ไม่มีรายการตามตัวกรองนี้</p>') + list.slice(0, shownMax).map(function (r) {
      var it = r.item, res = r.result, m = markOf(it), when = S.formatBkk(it.ts);
      var href, text, hint = '';
      if (it.kind === 'like') { href = it.url; text = 'เปิดโพสต์ที่เคยกดถูกใจ'; hint = 'เป็นโพสต์ของคนอื่นที่คุณกดถูกใจไว้ เปิดแล้วกดรูปหัวใจอีกครั้งเพื่อยกเลิกการถูกใจ'; }
      else if (it.url) { href = it.url; text = it.platform === 'x' ? 'เปิดโพสต์บน X' : 'เปิดโพสต์บน Facebook'; }
      else { href = S.fbActivityLogUrl(); text = 'เปิดบันทึกกิจกรรม Facebook'; hint = 'ไฟล์ของ Facebook ไม่มีลิงก์โพสต์ ให้หาโพสต์วันที่ ' + when + ' ในบันทึกกิจกรรม'; }
      var btn = function (v) { return '<button type="button" class="mk' + (m === v ? ' on' : '') + '" data-id="' + esc(it.id) + '" data-mark="' + v + '" aria-pressed="' + (m === v) + '">' + (m === v ? '✓ ' : '') + S.MARK_TH[v] + '</button>'; };
      var said = { post: 'คุณโพสต์', comment: 'คุณคอมเมนต์', group_post: 'คุณโพสต์ในกลุ่ม', reply: 'คุณตอบกลับ', repost: 'คุณรีโพสต์', like: 'คุณกดถูกใจโพสต์นี้ของคนอื่น' }[it.kind] || 'คุณโพสต์';
      var a = ai[it.id];
      return '<article class="item ' + res.level + (m ? ' marked' : '') + '">' +
        '<div class="meta"><span class="lv ' + res.level + '">' + LV_FULL[res.level] + '</span>' +
        '<b>' + res.categories.map(function (c) { return esc(c.label_th); }).join(', ') + '</b></div>' +
        '<figure class="post ' + (it.platform === 'x' ? 'x' : 'fb') + '">' +
        '<figcaption><span class="plat">' + (it.platform === 'x' ? ICON_X + 'X' : ICON_FB + 'Facebook') + '</span><span>' + said + '</span><span>' + (when ? 'เมื่อ ' + esc(when) : 'ไม่มีวันที่ในไฟล์') + '</span></figcaption>' +
        '<blockquote>' + highlight(it.text, res) + '</blockquote></figure>' +
        '<p class="why"><b>ทำไมถึงติดธง:</b> ' + esc(res.reasons[0] || '') + '</p>' +
        (a ? '<p class="ai ' + esc(a.v) + '"><b>โมเดลในเครื่องเห็นว่า ' + esc(S.AI_TH[a.v] || '') + '</b>' + (a.reason ? ' ' + esc(a.reason) : '') + (a.v === 'fine' ? '<span class="caveat">โมเดลพลาดได้ ถ้าโพสต์นี้ติดธง ให้อ่านเองก่อนตัดสินใจ</span>' : '') + '</p>' : '') +
        (res.categories.some(function (c) { return c.law; }) ? '<details class="law"><summary>กฎหมายที่เกี่ยวข้อง</summary>' + res.categories.map(function (c) { return '<div>' + esc(c.law) + '</div>'; }).join('') + '</details>' : '') +
        '<div class="acts"><a class="btn" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + text + '</a>' +
        '<span class="grow"></span>' + btn('done') + btn('safe') + '</div>' +
        (hint ? '<div class="hint">' + esc(hint) + '</div>' : '') + '</article>';
    }).join('') + (list.length > shownMax ? '<p class="empty">แสดง ' + shownMax + ' รายการแรก ใช้ตัวกรองหรือดาวน์โหลด CSV เพื่อดูทั้งหมด</p>' : '');
  }

  // ---- wiring ----
  $('pickFiles').addEventListener('change', function (e) { run(Array.from(e.target.files).map(function (f) { return wrapFile(f); })); e.target.value = ''; });
  $('pickDir').addEventListener('change', function (e) { run(Array.from(e.target.files).map(function (f) { return wrapFile(f); })); e.target.value = ''; });
  var drop = $('drop');
  ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
  drop.addEventListener('drop', async function (e) {
    var items = Array.from(e.dataTransfer.items || []), list = [];
    for (var i = 0; i < items.length; i++) {
      var en = items[i].webkitGetAsEntry && items[i].webkitGetAsEntry();
      if (en) list = list.concat(await readEntry(en, ''));
      else if (items[i].getAsFile()) list.push(wrapFile(items[i].getAsFile()));
    }
    run(list);
  });
  document.querySelectorAll('.flt').forEach(function (c) { c.addEventListener('change', render); });
  ['fltPlat', 'fltCat', 'fltMark', 'fltKind', 'fltAi', 'sort'].forEach(function (id) { $(id).addEventListener('change', render); });
  $('q').addEventListener('input', render);
  $('csv').addEventListener('click', function () {
    var blob = new Blob([S.toCsv(filtered(), markOf, function (it) { return ai[it.id]; })], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'checkpost-flagged.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  });
  $('list').addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button.mk');
    if (!b) return;
    setMark(b.dataset.id, b.dataset.mark); render();
  });
  $('forget').addEventListener('click', function () {
    marks = {}; try { localStorage.removeItem(STORE_KEY); } catch (e) { /* nothing saved */ }
    render(); status('ลบสถานะที่บันทึกไว้ในเครื่องนี้แล้ว');
  });
  $('clear').addEventListener('click', function () {
    rows = []; others = []; ai = {}; scanned = 0; $('results').hidden = true; $('noresults').hidden = false; $('list').innerHTML = ''; status('ล้างผลสแกนออกจากหน้านี้แล้ว');
  });
  window.SelfCheckApp = {
    flagged: function () { return rows; },
    unflagged: function () { return others; },
    judged: function (id) { return !!ai[id]; },
    // Record the local model's opinion. A post the word scan missed is added to the list when the model says it needs a look.
    setAi: function (r, verdict) {
      ai[r.item.id] = verdict;
      var i = others.indexOf(r);
      if (i >= 0 && (verdict.v === 'risky' || verdict.v === 'unclear')) {
        others.splice(i, 1);
        r.result.level = verdict.v === 'risky' ? 'medium' : 'low';
        r.result.categories = [{ id: 'ai', label_th: 'พบโดยโมเดลในเครื่อง', law: '' }];
        r.result.reasons = ['รายการคำไม่พบ แต่โมเดลในเครื่องเห็นว่าควรอ่านอีกรอบ'];
        rows.push(r);
      }
    },
    refresh: function () { fillCatFilter(); render(); }
  };
})();
