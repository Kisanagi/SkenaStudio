# Tutorial: Uji Pertama Anda dengan Skena

Tutorial ini menggunakan proyek contoh di `examples/demo-project` dan situs login lokal di `examples/fixture-site/index.html`.

## Langkah 1 — Jalankan situs login lokal

Buka terminal di root folder repositori Skena dan jalankan server lokal sederhana:

```powershell
node -e "require('http').createServer((q,s)=>{s.writeHead(200,{'Content-Type':'text/html'});s.end(require('fs').readFileSync('examples/fixture-site/index.html'))}).listen(4173,'127.0.0.1',()=>console.log('Fixture siap di http://127.0.0.1:4173'))"
```

## Langkah 2 — Jalankan dari CLI dengan Trace & Video

Di terminal kedua:

```powershell
node packages/cli/dist/bin.js run "Test Suites/smoke.suite.json" `
  --project examples/demo-project `
  --browser chromium `
  --profile default `
  --headed `
  --trace `
  --video `
  --report-dir tmp-report
```

Buka `tmp-report/report.html` di browser untuk melihat ringkasan, tautan Trace `.zip`, dan Video `.webm`.

## Langkah 3 — Jalankan dari IDE Desktop

1. Buka IDE (`pnpm --filter @skena/app dev` atau lewat aplikasi **Skena** yang sudah diinstal).
2. Klik **Buka Folder Proyek** → pilih folder `examples/demo-project`.
3. Buka `Test Cases/login.tc.json` di Explorer kiri untuk melihat langkah dalam **Manual Mode** dan **Script Mode (Monaco)**.
4. Pilih `Test Suites/smoke.suite.json` di toolbar atas lalu klik **Run**.
5. Lihat status per langkah secara langsung di tab **Step Status** dan laporan HTML di tab **Report Viewer**.

## Langkah 4 — Coba Rekam Test Baru (Web Recorder)

1. Klik tombol **Record** di toolbar atas.
2. Pastikan URL berisi `http://127.0.0.1:4173`, lalu klik **Mulai Browser**.
3. Isi `demo` / `secret` lalu klik **Sign in** di browser.
4. Edit deskripsi langkah bila perlu, beri nama Test Case, lalu klik **Simpan ke Proyek**.
