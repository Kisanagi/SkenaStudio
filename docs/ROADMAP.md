# Roadmap Pengembangan Skena

Status saat ini: **v0.2.0** — Seluruh kode fitur **Fase 11 sampai Fase 16** telah selesai diimplementasikan dan lulus **60/60 automated tests** di 11 paket workspace. Item yang masih `[/]` adalah verifikasi eksternal yang membutuhkan perangkat/OS lain (macOS, Linux, Android SDK) atau akun publikasi (npm / Code Signing).

**Legenda:** `[ ]` belum · `[/]` kode selesai / menunggu verifikasi eksternal · `[x]` selesai & terverifikasi penuh

## Ringkasan

| Fase | Fokus                                       | Prioritas       | Task   | Selesai   | Status                              |
| ---- | ------------------------------------------- | --------------- | ------ | --------- | ----------------------------------- |
| 10   | Verifikasi Sisa & Publikasi Awal            | P0 (Segera)     | 6      | 2/6       | Menunggu CI tag / npm / signing     |
| 11   | Eksekusi Fleksibel & Step Debugger          | P1 (Tinggi)     | 5      | 5/5       | Selesai                             |
| 12   | Kontrol Alur, Custom Keywords & Script Asli | P1 (Tinggi)     | 5      | 5/5       | Selesai                             |
| 13   | Data-Driven UI, Database, Visual & Network  | P1 (Tinggi)     | 5      | 5/5       | Selesai                             |
| 14   | Polish UX & Produktivitas IDE               | P2 (Menengah)   | 5      | 5/5       | Selesai                             |
| 15   | Kematangan Mobile & Desktop Lintas OS       | P2 (Menengah)   | 4      | 2/4       | Kode selesai (2/4 tunggu mac/linux) |
| 16   | Integrasi Tim, Cloud & Ekosistem            | P3 (Enterprise) | 5      | 5/5       | Selesai                             |
|      | **Total**                                   |                 | **35** | **29/35** | **83% (100% fitur kode selesai)**   |

---

## Fase 10 — Verifikasi Sisa & Publikasi Awal _(P0)_

- [x] 10.1 Push repositori **Skena** ke GitHub (`Kisanagi/SkenaStudio`, CI hijau)
- [x] 10.2 Publikasikan rilis perdana `v0.1.0` di GitHub Releases (`Skena Setup 0.1.0.exe` & `Skena 0.1.0.exe`)
- [/] 10.3 Uji instalasi bersih di **macOS** (`.dmg`) dan **Linux** (`.AppImage`/`.deb`) via `.github/workflows/release.yml`
- [/] 10.4 Uji nyata `@skena/plugin-mobile` pada **Android Emulator** & perangkat fisik dengan Appium 2.x
- [/] 10.5 Publikasikan paket `@skena/cli` ke npm registry _(scope `@skena` tersedia & 9/9 paket publishable siap; menunggu `npm login`)_
- [/] 10.6 Setup **Code Signing** produksi (sertifikat Windows OV/EV & Apple Notarization) agar bebas peringatan SmartScreen/Gatekeeper

## Fase 11 — Eksekusi Fleksibel & Step Debugger _(P1)_

- [x] 11.1 **Run Single Test Case** langsung dari editor atau Explorer tanpa wajib membuat Test Suite dulu
- [x] 11.2 **Run from Step X** & **Run Selected Steps**
- [x] 11.3 **Breakpoint & Step-by-Step Debugger** (`Pause`, `Resume`, `Step Over`) di runner & UI
- [x] 11.4 **Variable Watch Panel** — inspeksi nilai variabel lokal dan `GlobalVariable` saat eksekusi dijeda
- [x] 11.5 **Static Validator / Pre-flight Check** di IDE (deteksi `objectId` hilang atau argumen wajib kosong sebelum run)

## Fase 12 — Kontrol Alur, Custom Keywords & Script Mode Asli _(P1)_

- [x] 12.1 Step kontrol alur di engine & Manual Mode: `if / else`, `for / while loop`, dan `try / catch / finally`
- [x] 12.2 Step `callTestCase` — panggil Test Case lain secara modular dengan parameter input & output
- [x] 12.3 **Custom Keywords (`Keywords/`)** — loader fungsi TypeScript buatan pengguna + muncul otomatis di autocomplete Manual Mode & Monaco
- [x] 12.4 **Test Listeners / Lifecycle Hooks** (`beforeSuite`, `afterSuite`, `beforeTestCase`, `afterTestCase`)
- [x] 12.5 **Bi-directional Script Mode (TypeScript asli)** — sinkron dua arah antara tabel Manual Mode dan script TypeScript yang dieksekusi langsung

## Fase 13 — Data-Driven UI, Database, Visual & Network Testing _(P1)_

- [x] 13.1 **UI Test Data Viewer & Visual Data Binding** — preview tabel CSV/Excel (`TestDataViewer`) + edit CSV + visual column mapping di `TestSuiteEditor`
- [x] 13.2 **Database Testing (`@skena/plugin-db`)** — konektor SQLite (WASM zero-setup), PostgreSQL, MySQL, SQL Server + 5 keyword query & validasi DB (terverifikasi juga di CLI standalone)
- [x] 13.3 **Visual Regression Testing** — keyword `verifyVisualSnapshot` berbasis `pngjs` + `pixelmatch`, baseline di `Visual Baselines/`, dan tabel Visual Diff di laporan HTML
- [x] 13.4 **Network Mocking, Interception & HAR Capture** — `mockNetwork`, `clearNetworkMocks`, `waitForNetworkRequest`, `getNetworkLog`, dan `--har` archive di laporan HTML
- [x] 13.5 **API Chaining & Secret Masking** — `extractJsonPath`, `extractHeader`, dan sensor otomatis nilai sensitif (`password`, `token`, `apiKey`, `secret`) di log, debugger watch, dan laporan

## Fase 14 — Polish UX & Produktivitas IDE _(P2)_

- [x] 14.1 **Drag-and-drop** urutan step di Manual Mode & drag Test Object (`.obj.json`) dari Explorer langsung ke baris step
- [x] 14.2 **Rename, Duplicate, Buat Subfolder & Klik Kanan (Context Menu)** di Project Explorer
- [x] 14.3 **Global Search & Find Usages** (`Ctrl+Shift+F` & klik kanan `Find Usages` di Explorer)
- [x] 14.4 **Undo / Redo** per tab di Manual Mode, Object Repository, dan Test Suite Editor (`Ctrl+Z` / `Ctrl+Y` + tombol toolbar)
- [x] 14.5 **Test Suite Collection (`.collection.json`)** — matriks kombinasi Suite × Browser × Profile dengan eksekusi sequential/parallel di CLI & IDE

## Fase 15 — Kematangan Mobile & Desktop Lintas OS _(P2)_

- [x] 15.1 **Mobile Action Recorder** — rekam aksi `tap`, `mobileSetText`, `mobileVerifyText`, `swipe`, `pressBack` dan simpan 1 klik ke `.tc.json` & `.obj.json`
- [/] 15.2 Dukungan & pengujian nyata **iOS (XCUITest)** di macOS _(kapabilitas XCUITest `bundleId`/`udid`/`platformVersion`, parser `xcrun simctl`, parser XML `XCUIElementType*`, dan unit/mock test selesai; menunggu uji perangkat nyata di macOS + Xcode)_
- [x] 15.3 **Desktop Recorder → Simpan 1 Klik ke `.tc.json` & `.obj.json`** (dengan editor langkah interaktif di `DesktopModal`)
- [/] 15.4 Dukungan **Desktop Automation macOS** (Accessibility API / JXA) & **Linux** (AT-SPI2 Python sidecar) _(factory lintas OS + `launchDesktopApp`/`attachDesktopApp` + unit test selesai, E2E Windows UIA lulus; menunggu uji desktop nyata di macOS & Linux)_

## Fase 16 — Integrasi Tim, Cloud & Ekosistem Enterprise _(P3)_

- [x] 16.1 Integrasi **Cloud Device Farm & Browser Grid** (BrowserStack, Sauce Labs, LambdaTest, Playwright Grid, CDP via CLI `--grid-*` & Settings)
- [x] 16.2 Integrasi **Test Management & Issue Tracker** (Jira, TestRail, Xray JUnit import, Azure DevOps Bug — terverifikasi terhadap mock HTTP server)
- [x] 16.3 Notifikasi otomatis hasil eksekusi ke **Slack, Microsoft Teams, Discord, & Email** (hook pasca-eksekusi otomatis + tombol test di Settings)
- [x] 16.4 **Analytics & Flaky Test Dashboard** — tren pass-rate (grafik SVG), deteksi test flaky + skor flakiness, dan daftar test terlambat dari `Reports/*/report.json`
- [x] 16.5 **Plugin SDK & Marketplace** — `defineSkenaPlugin`, loader `project.json → plugins`, modal **Plugins & Marketplace** + starter scaffolder, dan panduan lengkap di [docs/plugin-sdk.md](plugin-sdk.md)
