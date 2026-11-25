# เช็คโพสต์ (CheckPost TH)

Scan **your own** Facebook or X (Twitter) data export for posts that may carry legal risk in Thailand, then delete or hide them yourself.

- Runs 100% in your browser. One HTML file, no server, no network calls (enforced by a Content-Security-Policy). Works with Wi-Fi off.
- Nothing is uploaded, stored, or logged. Close the tab and it is gone.
- Works only on the export you download from your own logged-in account. It cannot look up anyone else's posts.
- **Not legal advice.** It is a keyword screen. It will miss things and flag harmless posts.

## Use it

1. Download your data
   - **Facebook:** Accounts Center → Your information and permissions → Download your information → pick Posts, Comments and reactions, Groups → Date range *All time* → Format **JSON** (not HTML).
   - **X:** Settings → Your account → Download an archive of your data. You need `data/tweets.js` (and `data/account.js` for links).
2. Open `index.html` in Chrome, Edge, Firefox or Safari (double-click it, or download it from Releases).
3. Pick the `.zip` file, the unzipped folder, or the individual `.json` / `tweets.js` files.
4. Sort the table by risk, open each post, delete it or set it to *Only me*. Mark each row *handled* or *not risky* as you go (remembered on this device only, as one-way codes), and export a CSV of what was flagged if you want a checklist.

Facebook exports do not include post URLs, so most Facebook rows link to your Activity Log; filter it by the date shown. X rows link straight to the post.

## Two pages: basic scan and full scan

| Page | What it does | Network |
|---|---|---|
| `index.html` | Basic scan: keyword and tone rules. Nothing to install. | None at all (`connect-src 'none'`) |
| `full.html` | Full scan: the basic scan, then a model running on your own computer (through [Ollama](https://ollama.com)) reads each post again and gives a second opinion with a short reason. It can also read posts the keyword scan did not flag. | Only `http://localhost:11434`, the Ollama program on your computer |

The full scan works on macOS and Windows. The page walks through the setup (install Ollama, `ollama pull gemma3:4b`, run `ollama serve` with `OLLAMA_ORIGINS` set only for that terminal window) and the clean-up afterwards (close that window, `ollama rm`, uninstall). It refuses Ollama "cloud" models, because those send the text off the computer. The model's opinion is a second read, not a verdict: small models are unreliable on Thai sarcasm.

They are separate files on purpose, so the basic page stays provably unable to connect to anything.

## What it checks

| Rule file | Topic | Law (Thailand) |
|---|---|---|
| `rules/monarchy.json` | Mentions of the monarchy | Criminal Code s.112 |
| `rules/court.json` | Courts and judges | Criminal Code s.198, Civil Procedure s.31-33 |
| `rules/election_officials.json` | Elections, state agencies, officials | Criminal Code s.136, s.326/328 |
| `rules/accusation.json` | Accusing a person or company of wrongdoing | Criminal Code s.326/328, Computer Crime Act s.14 |
| `rules/insult.json` | Insulting or vulgar words | Criminal Code s.393, s.136 |
| `rules/false_info.json` | Rumours, security, panic | Computer Crime Act s.14(2)(3), Criminal Code s.116 |
| `rules/personal_data.json` | Other people's phone / ID / account numbers | PDPA |
| `rules/promotion.json` | Gambling or guaranteed-return promotion | Gambling Act, Digital Asset Decree |
| `rules/modifiers.json` | Tone (sarcasm, threats, hearsay, a named target) and the combos that raise risk | - |

A mention alone scores **low** (for example a birthday wish to the King). Risk rises when a sensitive topic appears together with sarcasm, insults, accusations or hearsay. Levels: low ≥ 2, medium ≥ 4, high ≥ 7.

Rule files hold neutral terms with a weight (1-3) and a short reason. **They must never contain real posts by real people.** Test fixtures are synthetic.

## Develop

```bash
node scripts/build.js   # inlines rules/ + src/ into index.html
node test/run.js        # parsing, mojibake, scoring, zip, CSV, and a no-network check on index.html
```

`src/core.js` is pure logic shared by the browser and the tests. Facebook's JSON writes UTF-8 bytes as `\u00XX` escapes ("mojibake"); `fixMojibake` turns them back into Thai.

Contributions to `rules/` are welcome: add a term, a weight, and a neutral reason. Do not paste real posts into issues or pull requests.

---

## ภาษาไทย (ย่อ)

เครื่องมือเช็คโพสต์ **ของตัวเอง** บน Facebook และ X ว่ามีโพสต์ไหนอาจเสี่ยงกฎหมาย เช่น ม.112 พ.ร.บ.คอมฯ ม.14 หมิ่นประมาท ดูหมิ่นศาล แล้วไปลบหรือซ่อนเอง

- ทำงานในเบราว์เซอร์ล้วน เป็นไฟล์ HTML ไฟล์เดียว ไม่ส่งข้อมูลออก ปิดเน็ตแล้วใช้ได้
- ใช้ได้กับไฟล์ข้อมูลที่ดาวน์โหลดจากบัญชีตัวเองเท่านั้น เอาไปส่องคนอื่นไม่ได้
- **ไม่ใช่คำปรึกษาทางกฎหมาย** เป็นแค่การคัดกรองด้วยคำค้น อาจพลาดหรือติดธงเกินได้

วิธีใช้: ดาวน์โหลดข้อมูล Facebook (แบบ JSON) หรือ X archive → เปิด `index.html` → เลือกไฟล์ .zip หรือโฟลเดอร์ → ดูผลเรียงตามความเสี่ยง แล้วไปลบหรือตั้งเป็น "เฉพาะฉัน"
