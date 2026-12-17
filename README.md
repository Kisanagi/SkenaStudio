<p align="center">
  <img src="packages/app/build/icon.png" alt="Skena Logo" width="112" height="112" />
</p>

<h1 align="center">Skena</h1>

<p align="center">
  <strong>All-in-one Test Automation IDE &amp; CLI untuk Web, API, Database, Mobile (Android/iOS), dan Desktop (Windows/macOS/Linux)</strong><br />
  Dibangun 100% dalam strict TypeScript di atas Electron, React, Monaco Editor, dan Playwright — ringan, local-first, dan ramah Git.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Version-0.2.0-6366F1" alt="Version 0.2.0" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Electron-34-47848F?logo=electron&logoColor=white" alt="Electron" />
  <img src="https://img.shields.io/badge/Playwright-Multi--Browser-2EAD33?logo=playwright&logoColor=white" alt="Playwright" />
  <img src="https://img.shields.io/badge/Keywords-69%20Built--in-12B76A" alt="69 Keywords" />
  <img src="https://img.shields.io/badge/Node-%3E%3D20-339933?logo=node.js&logoColor=white" alt="Node >=20" />
  <img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="MIT License" />
</p>

<p align="center">
  <img src="docs/screenshots/ide-manual-mode.png" alt="Skena IDE — Manual Mode (Dark Theme)" width="100%" />
</p>

---

## Mengapa Skena?

Banyak tim QA membutuhkan studio otomasi terpadu yang mudah dipakai oleh QA manual (lewat **Record & Spy** dan **Manual Mode**) sekaligus cukup fleksibel untuk engineer (lewat **Script Mode**, **CLI headless**, dan **CI/CD**).

**Skena** dirancang dengan pendekatan modern:

- **Satu studio, lima platform:** Web (Chromium, Firefox, WebKit), API (REST & SOAP/XML), Database SQL (SQLite, PostgreSQL, MySQL, SQL Server), Mobile (Android & iOS via Appium 2.x W3C), dan Desktop Lintas OS (Windows UIA, macOS Accessibility, Linux AT-SPI2).
- **Local-first & tanpa database:** Seluruh proyek — Test Case, Object Repository, API Request, Test Suite, Profile, dan Report — disimpan sebagai file JSON/CSV/Excel biasa di folder lokal sehingga mudah dibagikan dan di-review lewat **Git**.
- **Engine terpisah dari UI:** Core engine & CLI berjalan sebagai proses terpisah, sehingga eksekusi di CI/CD (GitHub Actions, GitLab CI, Jenkins, Docker) 100% konsisten dengan hasil di IDE desktop.
- **Privasi & AI fleksibel:** Dukung **Ollama lokal** (gratis, 100% offline) maupun **BYOK** (_Bring Your Own Key_: OpenAI, Gemini, Anthropic) dengan enkripsi OS Keychain (`safeStorage`).

---

## Tampilan Aplikasi (Screenshots)

| Script Mode (Monaco Editor Offline)                         | API Request Editor (REST & SOAP)                           |
| ----------------------------------------------------------- | ---------------------------------------------------------- |
| ![Script Mode Monaco](docs/screenshots/ide-script-mode.png) | ![API Request Editor](docs/screenshots/ide-api-editor.png) |

| Test Suite Editor (Tema Terang / Light Mode)                   | Layar Awal & Buat/Buka Proyek                      |
| -------------------------------------------------------------- | -------------------------------------------------- |
| ![Test Suite Light Mode](docs/screenshots/ide-light-suite.png) | ![Welcome Modal](docs/screenshots/ide-welcome.png) |

---

## Fitur Utama

| Modul                                                   | Kapabilitas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Web Testing** (`@skena/plugin-web`)                   | 32 keyword Playwright (navigasi, aksi, verifikasi, wait, iframe, tab, dialog, **Visual Regression** `verifyVisualSnapshot`, **Network Mocking & Interception** `mockNetwork`/`waitForNetworkRequest`), multi-browser, **Trace (`.zip`)**, **Video (`.webm`)**, **HAR (`.har`)**, **Runtime Self-Healing**, dan **Cloud Browser Grid** (BrowserStack, Sauce Labs, LambdaTest, Playwright Grid, CDP).                                                                                                                   |
| **Web Recorder & Spy** (`@skena/recorder`)              | Rekam interaksi browser nyata menjadi Test Object multi-selector berskor + langkah Test Case; bisa diedit sebelum disimpan. Mode **Spy** untuk sorot dan simpan selector elemen secara instan.                                                                                                                                                                                                                                                                                                                        |
| **API Testing** (`@skena/plugin-api`)                   | Pengujian REST & SOAP/XML, autentikasi (`Bearer`, `Basic`, `API Key`), 8 keyword (`verifyStatusCode`, `verifyJsonPath`, `verifySchema`, `verifyXmlPath`, `verifyCheckpoint`, **API Chaining** `extractJsonPath`/`extractHeader`), **Secret Masking**, serta **API Editor ala Postman/Bruno** (paste perintah `curl` otomatis, sinkronisasi `Params ↔ URL`, mode body `None`/`JSON`/`Form URL-Encoded`/`XML`/`Raw Text`, auto `Content-Type: application/json`, dan Response Viewer dengan tab Body/Headers + Copy).   |
| **Database Testing** (`@skena/plugin-db`)               | 5 keyword SQL (`dbConnect`, `dbQuery`, `dbVerifyRowCount`, `dbVerifyCellValue`, `dbDisconnect`) dengan dukungan **SQLite (WASM zero-setup)**, **PostgreSQL**, **MySQL**, dan **SQL Server**.                                                                                                                                                                                                                                                                                                                          |
| **Kontrol Alur, Debugger & Export** (`@skena/core`)     | **Run Single Case**, **Run from Step X**, **Run Selected Steps**, **Breakpoint & Step-by-Step Debugger** (`Pause`, `Continue`, `Step Over`, **Variable Watch**), **Static Pre-flight Validator**, kontrol alur (`if/else`, `for`, `while`, `try/catch/finally`, `callTestCase`), **Custom Keywords (`Keywords/*.ts`)**, **Test Listeners (`Listeners/*.ts`)**, **Bi-directional TypeScript Script Mode**, dan **Export Test Case ke Python Playwright (`.py`)** (`pytest-playwright` & standalone `sync_playwright`). |
| **Data-Driven & Collections** (`@skena/core`)           | **Test Data Viewer (CSV/Excel)** + **Visual Data Binding** di `TestSuiteEditor`, profil variabel, **Checkpoint**, eksekusi paralel (`--workers N`), dan **Test Suite Collection (`.collection.json`)** lintas browser & profil.                                                                                                                                                                                                                                                                                       |
| **Mobile Testing** (`@skena/plugin-mobile`)             | Klien Appium 2.x W3C (Android UiAutomator2 & **iOS XCUITest**), 9 keyword, Device/Simulator Manager (`adb` & `xcrun simctl`), XML Inspector, dan **Mobile Action Recorder → 1-klik simpan ke Test Case**.                                                                                                                                                                                                                                                                                                             |
| **Desktop Lintas OS** (`@skena/plugin-desktop`)         | 9 keyword dengan agen **Windows UI Automation (`.NET 4.8`)**, **macOS Accessibility (JXA)**, dan **Linux AT-SPI2 (Python3)**, plus **Desktop Recorder → 1-klik simpan ke `.tc.json` & `.obj.json`**.                                                                                                                                                                                                                                                                                                                  |
| **AI Test Generator**                                   | Bangkitkan Test Case dari deskripsi bahasa alami memakai **Ollama lokal** atau API Key sendiri (OpenAI, Gemini, Anthropic, Custom) terenkripsi di OS Keychain (`safeStorage`).                                                                                                                                                                                                                                                                                                                                        |
| **IDE Desktop & Enterprise** (`@skena/app`)             | **Panel Explorer & Konsol Adjustable** (drag-resize, collapse/expand, maximize, tersimpan di `localStorage`), **animasi klik smooth** (ripple & micro-interaction), drag-and-drop step & Object, Explorer Context Menu, **Global Search (`Ctrl+Shift+F`)**, **Undo/Redo**, **Analytics & Flaky Test Dashboard**, **Jira/TestRail/Xray/Azure DevOps**, notifikasi **Slack/Teams/Discord/Email**, serta **Plugin SDK & Marketplace** ([docs/plugin-sdk.md](docs/plugin-sdk.md)).                                        |
| **Pelaporan & CI/CD** (`@skena/reporter`, `@skena/cli`) | Laporan otomatis **HTML** (screenshot, trace, video, HAR, tabel self-healing & visual diff), **JSON**, dan **JUnit XML**. Siap pakai dengan GitHub Actions, GitLab CI, Jenkins, dan `Dockerfile.cli`.                                                                                                                                                                                                                                                                                                                 |

---

## Cara Memakai Skena

### 1. Untuk Pengguna Desktop (Tanpa Coding)

1. Unduh installer atau versi portable dari halaman **GitHub Releases**:
   - **Installer Windows:** `Skena Setup 0.2.0.exe`
   - **Portable Windows (langsung jalan tanpa instal):** `Skena 0.2.0.exe`
2. Buka aplikasi **Skena** → pilih **Buat Proyek Baru** atau buka proyek contoh di `examples/demo-project`.
3. _(Sekali saja)_ Klik ikon **⚙️ Pengaturan** → klik **Unduh Chromium** agar browser otomatisasi terpasang.
4. Klik **Rekam** (`Ctrl+Shift+R`), lakukan aksi di situs target, klik **Stop** → **Simpan ke Proyek**.
5. Masukkan Test Case ke dalam **Test Suite** (`+ Suite` → centang Test Case → `Ctrl+S`), lalu klik **Jalankan** (`F5`).

> Panduan visual langkah demi langkah tersedia di [docs/user-guide.md](docs/user-guide.md) dan [docs/tutorial.md](docs/tutorial.md).

### 2. Menjalankan lewat CLI (Headless & CI/CD)

```powershell
# Buat struktur proyek Skena baru
skena init ./my-tests --name "My Web App"

# Validasi seluruh schema JSON (project, object, case, suite, profile)
skena validate ./my-tests

# Jalankan Test Suite lengkap dengan Trace, Video, Paralel, & Override Variabel
skena run "Test Suites/smoke.suite.json" `
  --project examples/demo-project `
  --browser chromium `
  --profile default `
  --workers 2 `
  --trace `
  --video `
  --var baseUrl=http://127.0.0.1:4173 `
  --report-dir ./reports
```

Opsi utama `skena run`:

| Flag                                 | Fungsi                                                                                       |
| ------------------------------------ | -------------------------------------------------------------------------------------------- |
| `-p, --project <dir>`                | Folder root proyek Skena (default: `.`)                                                      |
| `-b, --browser <name>`               | Browser target: `chromium`, `firefox`, atau `webkit`                                         |
| `--profile <name>`                   | Profil lingkungan eksekusi (mis. `default`, `staging`, `prod`)                               |
| `--headed`                           | Jalankan browser dengan tampilan jendela terlihat                                            |
| `-w, --workers <n>`                  | Jumlah worker paralel                                                                        |
| `--trace` / `--video` / `--har`      | Simpan Playwright Trace (`.zip`), Video (`.webm`), dan HAR (`.har`) per Test Case            |
| `--case` / `--from-step` / `--steps` | Jalankan satu Test Case saja, mulai dari step X, atau hanya step terpilih                    |
| `--debug` / `--breakpoints`          | Jalankan interactive step-by-step debugger via NDJSON stdin/stdout                           |
| `--grid-provider` / `--grid-url`     | Hubungkan browser ke Cloud Grid (BrowserStack, Sauce Labs, LambdaTest, Playwright Grid, CDP) |
| `-o, --report-dir <dir>`             | Folder keluaran laporan (`report.html`, `report.json`, `junit.xml`)                          |
| `--var <key=value>`                  | Timpa variabel profil saat runtime (bisa diulang)                                            |
| `--executable-path <path>`           | Pakai binary browser kustom lokal                                                            |
| `--no-self-healing`                  | Nonaktifkan pemulihan selector otomatis                                                      |
| `--ndjson`                           | Streaming event eksekusi mentah dalam format NDJSON ke `stdout`                              |

---

## Struktur Proyek Tes Skena

Setiap proyek otomatisasi Skena berbentuk folder biasa yang sepenuhnya berbasis teks (ramah Git & tanpa database eksternal):

```text
my-automation-project/
├── project.json                  # Konfigurasi proyek (nama, browser & profil default)
├── Test Cases/
│   └── login.tc.json             # Daftar step Manual/Script Test Case
├── Object Repository/
│   └── btnLogin.obj.json         # Multi-selector berskor (role, testid, css, xpath)
├── API Requests/
│   └── example-get.api.json      # Definisi request REST/SOAP + Auth
├── Test Suites/
│   └── smoke.suite.json          # Daftar Test Case, retry, paralel, & data binding
├── Profiles/
│   └── default.json              # Variabel lingkungan (${baseUrl}, dll.)
├── Test Data/
│   └── users.csv                 # Data uji CSV atau Excel (.xlsx)
├── Keywords/                     # Folder custom keyword proyek
└── Reports/                      # Laporan HTML, JSON, JUnit, screenshot, trace, video
```

---

## Konfigurasi AI (Ollama Lokal & BYOK)

Buka **⚙️ Pengaturan → AI Test Generator** di dalam IDE:

- **Ollama (Lokal — Gratis & Offline):** Skena otomatis mendeteksi model yang terpasang di `http://127.0.0.1:11434`.
  | Kelas Model            | Contoh Model                      | Kebutuhan RAM/VRAM | Cocok Untuk                           |
  | ---------------------- | --------------------------------- | ------------------ | ------------------------------------- |
  | **Minimum (3B)**       | `qwen2.5-coder:3b`, `llama3.2:3b` | ~4–6 GB            | Tes singkat 3–5 langkah               |
  | **Disarankan (7B–8B)** | `qwen2.5-coder:7b`, `llama3.1:8b` | ~8–12 GB           | Alur login, form, & verifikasi stabil |
  | **Optimal (14B+)**     | `qwen2.5-coder:14b`               | ~16 GB+            | Skenario kompleks & multi-langkah     |
- **Cloud Provider (BYOK):** Mendukung **OpenAI**, **Google Gemini**, **Anthropic Claude**, dan endpoint **Custom** yang kompatibel dengan OpenAI API. API Key disimpan terenkripsi menggunakan **OS Keychain** (`safeStorage` Electron) dan tidak pernah ditulis ke dalam folder proyek.

---

## Pengembangan dari Source (Developer Setup)

### Prasyarat

- **Node.js** `>= 20`
- **pnpm** `>= 10` (`npm install -g pnpm`)
- _(Khusus Windows Desktop UIA)_ **.NET Framework 4.8** (sudah terpasang bawaan di Windows 10/11 — dipakai untuk mengompilasi `SkenaDesktopAgent.exe`)

### Instalasi & Menjalankan

```powershell
# 1. Instal seluruh dependensi monorepo
pnpm install

# 2. Kompilasi sidecar Windows UIA (opsional di non-Windows)
pnpm --filter @skena/plugin-desktop build:sidecar

# 3. Build seluruh 11 paket
pnpm build

# 4. Unduh browser Chromium Playwright (sekali saja)
pnpm --filter @skena/plugin-web exec playwright-core install chromium

# 5. Jalankan IDE desktop dalam mode development
pnpm --filter @skena/app dev
```

### Pengujian & Kualitas Kode

```powershell
pnpm test          # Jalankan seluruh unit & E2E test (11 paket)
pnpm typecheck     # Pemeriksaan strict TypeScript lintas workspace
pnpm lint          # ESLint
pnpm format:check  # Pemeriksaan format Prettier
```

### Build Installer Desktop

```powershell
# Windows: menghasilkan Skena Setup 0.2.0.exe (NSIS), Skena 0.2.0.exe (Portable), & latest.yml di folder release/
pnpm dist:win

# macOS (.dmg) / Linux (.AppImage & .deb)
pnpm dist:mac
pnpm dist:linux
```

> Untuk _code signing_ di CI/CD, salin `.env.example` dan atur environment variable `CSC_LINK` & `CSC_KEY_PASSWORD` di secrets CI (jangan pernah commit `.env` atau file sertifikat ke Git).

---

## Arsitektur Monorepo

| Paket                                                | Peran                                                                                                                                                 |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`packages/schema`](packages/schema)                 | Skema Zod terpusat untuk Project, Test Object, Test Case, Test Suite, Profile, API Request, dan Checkpoint                                            |
| [`packages/core`](packages/core)                     | Engine inti, Keyword Registry, Project Loader, Variable & Object Resolver, CSV/Excel Data Loader, Checkpoint, Runner paralel, Event Bus NDJSON        |
| [`packages/plugin-web`](packages/plugin-web)         | 32 keyword Playwright Web, visual regression, network mocking/HAR, runtime self-healing selector, Cloud Browser Grid, trace `.zip`, dan video `.webm` |
| [`packages/plugin-api`](packages/plugin-api)         | 8 keyword API REST/SOAP, auth handler, auto `Content-Type` fallback, validasi JSONPath, JSON Schema (Ajv), XMLPath, API Chaining, dan Checkpoint      |
| [`packages/plugin-db`](packages/plugin-db)           | 5 keyword SQL Database (SQLite WASM, PostgreSQL, MySQL, SQL Server) dengan path guard SQLite                                                          |
| [`packages/plugin-mobile`](packages/plugin-mobile)   | 9 keyword Mobile Appium 2.x W3C (Android UiAutomator2 & iOS XCUITest), Device/Simulator Manager, XML Inspector, dan Mobile Recorder                   |
| [`packages/plugin-desktop`](packages/plugin-desktop) | 9 keyword Desktop Lintas OS (Windows UIA `.NET 4.8`, macOS Accessibility JXA, Linux AT-SPI2 Python3) + Desktop Recorder                               |
| [`packages/recorder`](packages/recorder)             | Skrip injeksi Recorder & Spy multi-frame/multi-tab + generator selector multi-kandidat berskor                                                        |
| [`packages/reporter`](packages/reporter)             | Generator laporan HTML (dengan logo & artefak), JSON, dan JUnit XML                                                                                   |
| [`packages/cli`](packages/cli)                       | CLI headless `skena run`, `init`, dan `validate` untuk terminal dan pipeline CI/CD                                                                    |
| [`packages/app`](packages/app)                       | Aplikasi desktop Electron + React 18 + Zustand + Monaco Editor offline + IPC tervalidasi Zod                                                          |

---

## CI/CD & Docker

Template siap pakai tersedia di folder `templates/ci/` dan root:

- **GitHub Actions:** [templates/ci/github-actions.yml](templates/ci/github-actions.yml)
- **GitLab CI:** [templates/ci/.gitlab-ci.yml](templates/ci/.gitlab-ci.yml)
- **Jenkins:** [templates/ci/Jenkinsfile](templates/ci/Jenkinsfile)
- **Docker CLI Runner:** [Dockerfile.cli](Dockerfile.cli)

---

## Keamanan & Privasi

- **Workspace Trust (Mode Terbatas):** Proyek baru yang dibuka dari pihak eksternal masuk ke mode terbatas secara default — eksekusi test, custom script/plugin TypeScript, API send, Desktop inspect, dan Git commit diblokir sampai pengguna secara eksplisit memilih **Trust Project**.
- **Electron hardened:** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webviewTag: false`, kunci navigasi `will-navigate` & `setWindowOpenHandler`, validasi origin pengirim IPC, CSP ketat, dan seluruh payload IPC divalidasi dengan **Zod**.
- **Anti command-injection, prototype-pollution & path-traversal:** Perintah Git & proses anak dipanggil dengan `execFile`/`spawn` tanpa shell; akses file proyek, Report Viewer (`Reports/*.html`), `uploadFile`, dan SQLite DB dijaga agar tidak keluar dari folder proyek; ekspresi Watch & JSONPath memblokir rantai `__proto__`/`constructor`/`prototype`.
- **Recorder hardened:** Komunikasi injeksi halaman dilindungi token sesi 128-bit acak, validasi skema ketat, rate-limit, dan batas jumlah step untuk mencegah injeksi dari halaman web tidak tepercaya.
- **Privasi & update aman:** Telemetri & crash reporting eksternal bersifat **opt-in (mati secara default)**, API key AI terenkripsi di OS Keychain (`safeStorage`), dan auto-updater hanya mengizinkan feed **HTTPS**.

---

## Dokumentasi & Roadmap

- [Panduan Pengguna Lengkap](docs/user-guide.md)
- [Referensi 69 Keyword Bawaan](docs/keyword-reference.md)
- [Tutorial Langkah demi Langkah](docs/tutorial.md)
- [Panduan Plugin SDK](docs/plugin-sdk.md)
- [Roadmap Pengembangan (Fase 10–16)](docs/ROADMAP.md)

---

## Lisensi

Dirilis di bawah lisensi [MIT](LICENSE).
