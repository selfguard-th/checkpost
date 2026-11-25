# Privacy

**Short version: your data never leaves your device. We do not collect anything.**

## What the tool does with your files
- `index.html` reads the files you pick using the browser's File API, entirely in memory on your device.
- Parsing, scoring and the CSV export all happen in that page. The CSV is generated locally and saved by your browser.
- When you close or reload the tab, your posts and the scan results are gone. Nothing is written to IndexedDB, cookies or the cache.
- **One thing is remembered, only if you use it:** when you mark a row "handled" or "not risky", the page saves that mark in this browser's localStorage so the row stays marked next time. What is saved is a short one-way code of the row plus the mark. It holds no post text, no date and no link, and it never leaves the device. The "ลบสถานะที่บันทึกไว้" button deletes it, and so does clearing the browser's site data.

## What the tool does not do
- No server, no upload, no analytics, no fonts or scripts from a CDN.
- The page carries a Content-Security-Policy of `default-src 'none'; connect-src 'none'`, so the browser itself blocks any network request the page might try to make. Scripts are allowed by SHA-256 hash only, so nothing except the code in this file can run in the page. You can check this in DevTools → Network: it stays empty. You can also turn Wi-Fi off before using it.
- It does not read private messages (`messages/`), photos or videos. Only posts, comments and group posts.
- It does not log in to Facebook or X, and it cannot read anyone else's account. It only works on an export that the account owner downloaded.

## Full scan (`full.html`)
- This page is the same as `index.html` plus one script that sends each post's text to the Ollama program running on your own computer, at `http://localhost:11434`, and reads back its opinion. Its policy is `connect-src http://localhost:11434`, so the browser blocks every other destination.
- The text does not leave your computer as long as the model you pick runs locally. Ollama also offers "cloud" models that process text on Ollama's servers; the page hides those and will not use them.
- To let the page reach Ollama you quit the Ollama app and run `ollama serve` in a terminal with `OLLAMA_ORIGINS` set for that one process. The permission ends when you close that window; nothing is left set on the computer. If you open the page from a file, the value has to be `*`, which lets any website you visit call your local model while that window is open, so close other tabs during the scan and close the window as soon as you finish. A hosted copy uses its exact address instead.
- Model opinions live only in the open tab. They are not saved.

## Links
Rows link to facebook.com (Activity Log) or x.com. Clicking a link opens that site in a new tab, like any normal link. The page itself sends nothing.

## The project
- The code is MIT-licensed and public, so anyone can audit it.
- The repo holds no real user posts. Rules are neutral keyword lists, fixtures are synthetic.
- If a hosted copy is ever offered (for example on GitHub Pages), it is the same static file with the same policy. No backend will be added.

## ภาษาไทย
ไฟล์ของคุณถูกอ่านในเบราว์เซอร์บนเครื่องคุณเท่านั้น ไม่มีการอัปโหลด ไม่มีเซิร์ฟเวอร์ ไม่มีระบบเก็บสถิติ หน้าเว็บถูกล็อกด้วย Content-Security-Policy ให้เชื่อมต่อเน็ตไม่ได้เลย ปิดแท็บแล้วข้อมูลหายหมด และไม่อ่านแชทส่วนตัว รูป หรือวิดีโอ
