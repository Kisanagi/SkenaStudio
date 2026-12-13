# Roadmap Pengembangan Skena

Status saat ini: **v0.1.0** (Fase 0–9 fondasi IDE, CLI, Web Playwright, API REST/SOAP, Data-Driven CSV/Excel, Recorder & Spy, Self-Healing, AI Ollama/BYOK, Mobile Appium, dan Windows Desktop UIA telah selesai).

Dokumen ini menjadi tracker untuk verifikasi rilis lanjutan dan fitur baru menuju level QA profesional & enterprise.

**Legenda:** `[ ]` belum · `[/]` sedang dikerjakan · `[x]` selesai

## Ringkasan

| Fase | Fokus                                       | Prioritas       | Task   | Selesai  | Status   |
| ---- | ------------------------------------------- | --------------- | ------ | -------- | -------- |
| 10   | Verifikasi Sisa & Publikasi Awal            | P0 (Segera)     | 6      | 2/6      | Berjalan |
| 11   | Eksekusi Fleksibel & Step Debugger          | P1 (Tinggi)     | 5      | 5/5      | Selesai  |
| 12   | Kontrol Alur, Custom Keywords & Script Asli | P1 (Tinggi)     | 5      | 0/5      | Belum    |
| 13   | Data-Driven UI, Database, Visual & Network  | P1 (Tinggi)     | 5      | 0/5      | Belum    |
| 14   | Polish UX & Produktivitas IDE               | P2 (Menengah)   | 5      | 0/5      | Belum    |
| 15   | Kematangan Mobile & Desktop Lintas OS       | P2 (Menengah)   | 4      | 0/4      | Belum    |
| 16   | Integrasi Tim, Cloud & Ekosistem            | P3 (Enterprise) | 5      | 0/5      | Belum    |
|      | **Total**                                   |                 | **35** | **7/35** | **20%**  |

---

## Fase 10 — Verifikasi Sisa & Publikasi Awal _(P0)_

- [x] 10.1 Push repositori **Skena** ke GitHub (`Kisanagi/SkenaStudio`, CI hijau)
- [x] 10.2 Publikasikan rilis perdana `v0.1.0` di GitHub Releases (`Skena Setup 0.1.0.exe` & `Skena 0.1.0.exe`)
- [/] 10.3 Uji instalasi bersih di **macOS** (`.dmg`) dan **Linux** (`.AppImage`/`.deb`) via `.github/workflows/release.yml`
- [/] 10.4 Uji nyata `@skena/plugin-mobile` pada **Android Emulator** & perangkat fisik dengan Appium 2.x
- [/] 10.5 Publikasikan paket `@skena/cli` ke npm registry _(scope `@skena` tersedia & 8/8 paket lulus `pnpm pack --dry-run`; menunggu `npm login`)_
- [/] 10.6 Setup **Code Signing** produksi (sertifikat Windows OV/EV & Apple Notarization) agar bebas peringatan SmartScreen/Gatekeeper

## Fase 11 — Eksekusi Fleksibel & Step Debugger _(P1)_

- [x] 11.1 **Run Single Test Case** langsung dari editor atau Explorer tanpa wajib membuat Test Suite dulu
- [x] 11.2 **Run from Step X** & **Run Selected Steps**
- [x] 11.3 **Breakpoint & Step-by-Step Debugger** (`Pause`, `Resume`, `Step Over`) di runner & UI
- [x] 11.4 **Variable Watch Panel** — inspeksi nilai variabel lokal dan `GlobalVariable` saat eksekusi dijeda
- [x] 11.5 **Static Validator / Pre-flight Check** di IDE (deteksi `objectId` hilang atau argumen wajib kosong sebelum run)

## Fase 12 — Kontrol Alur, Custom Keywords & Script Mode Asli _(P1)_

- [ ] 12.1 Step kontrol alur di engine & Manual Mode: `if / else`, `for / while loop`, dan `try / catch / finally`
- [ ] 12.2 Step `callTestCase` — panggil Test Case lain secara modular dengan parameter input & output
- [ ] 12.3 **Custom Keywords (`Keywords/`)** — loader fungsi TypeScript buatan pengguna + muncul otomatis di autocomplete Manual Mode & Monaco
- [ ] 12.4 **Test Listeners / Lifecycle Hooks** (`beforeSuite`, `afterSuite`, `beforeTestCase`, `afterTestCase`)
- [ ] 12.5 **Bi-directional Script Mode (TypeScript asli)** — sinkron dua arah antara tabel Manual Mode dan script TypeScript yang dieksekusi langsung

## Fase 13 — Data-Driven UI, Database, Visual & Network Testing _(P1)_

- [ ] 13.1 **UI Test Data Viewer & Visual Data Binding** — preview tabel CSV/Excel dan mapping kolom ke variabel Test Case di `TestSuiteEditor`
- [ ] 13.2 **Database Testing (`@skena/plugin-db`)** — konektor PostgreSQL, MySQL, SQL Server, SQLite + keyword query & validasi DB
- [ ] 13.3 **Visual Regression Testing** — simpan screenshot baseline & tampilkan diff piksel/layout di laporan HTML
- [ ] 13.4 **Network Mocking, Interception & HAR Capture** — memanfaatkan `page.route()` Playwright untuk stubbing API dan inspeksi trafik
- [ ] 13.5 **API Chaining & Secret Masking** — simpan nilai respons API ke variabel step berikutnya + sensor otomatis nilai rahasia di log & laporan

## Fase 14 — Polish UX & Produktivitas IDE _(P2)_

- [ ] 14.1 **Drag-and-drop** urutan step di Manual Mode & drag Test Object dari Explorer langsung ke kolom argumen
- [ ] 14.2 **Rename, Duplicate, Buat Subfolder & Klik Kanan (Context Menu)** di Project Explorer
- [ ] 14.3 **Global Search & Find Usages** — cari teks lintas proyek & cek Test Case mana yang memakai suatu Test Object sebelum dihapus
- [ ] 14.4 **Undo / Redo** di Manual Mode, Object Repository, dan Test Suite Editor
- [ ] 14.5 **Test Suite Collection** — gabungkan beberapa Test Suite lintas browser/profile dan jalankan paralel dalam 1 klik

## Fase 15 — Kematangan Mobile & Desktop Lintas OS _(P2)_

- [ ] 15.1 **Mobile Action Recorder** — rekam aksi tap, ketik, dan swipe dari layar emulator menjadi `.tc.json` & `.obj.json`
- [ ] 15.2 Dukungan & pengujian nyata **iOS (XCUITest)** di macOS
- [ ] 15.3 **Desktop Recorder → Simpan 1 Klik ke `.tc.json` & `.obj.json`** (setara Web Recorder)
- [ ] 15.4 Dukungan **Desktop Automation macOS** (Accessibility API) & **Linux** (AT-SPI2)

## Fase 16 — Integrasi Tim, Cloud & Ekosistem Enterprise _(P3)_

- [ ] 16.1 Integrasi **Cloud Device Farm & Browser Grid** (BrowserStack, Sauce Labs, LambdaTest, Playwright Grid)
- [ ] 16.2 Integrasi **Test Management & Issue Tracker** (Jira auto-create bug, TestRail, Xray, Azure DevOps)
- [ ] 16.3 Notifikasi otomatis hasil eksekusi ke **Slack, Microsoft Teams, Discord, & Email**
- [ ] 16.4 **Analytics & Flaky Test Dashboard** — riwayat tren pass/fail lintas eksekusi dan deteksi test tidak stabil
- [ ] 16.5 **Plugin SDK & Marketplace** — dokumentasi API plugin agar komunitas dapat memasang dan membagikan paket keyword pihak ketiga
