<p align="center">
  <img src="packages/app/build/icon.png" alt="Skena Logo" width="104" height="104" />
</p>

<h1 align="center">Skena</h1>

<p align="center">
  <strong>All-in-one Test Automation IDE &amp; CLI untuk Web, API, Database, Mobile, dan Desktop</strong><br />
  100% TypeScript di atas Electron, React, Monaco Editor, dan Playwright. Ringan, local-first, tanpa database, ramah Git.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Version-0.2.4-12B76A" alt="Version 0.2.4" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Electron-34-47848F?logo=electron&logoColor=white" alt="Electron" />
  <img src="https://img.shields.io/badge/Playwright-Multi--Browser-2EAD33?logo=playwright&logoColor=white" alt="Playwright" />
  <img src="https://img.shields.io/badge/Keywords-69%20Built--in-12B76A" alt="69 Keywords" />
  <img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="MIT License" />
</p>

<p align="center">
  <img src="docs/screenshots/ide-manual-mode.png" alt="Skena IDE: Manual Mode" width="100%" />
</p>

---

## Fitur Utama

- **Web Automation & Recorder (`Playwright`):** 32 keyword, multi-browser (Chromium, Firefox, WebKit), **Record & Spy**, Self-Healing selector, Visual Regression, Network Mocking, Trace/Video/HAR, dan Cloud Grid.
- **API Testing (ala Postman/Bruno):** REST & SOAP/XML, paste perintah `curl` otomatis, sinkronisasi `Params ↔ URL`, mode body (`JSON`, `Form URL-Encoded`, `XML`, `Raw Text`), auto `Content-Type`, Auth (`Bearer`/`Basic`/`API Key`), API Chaining, dan validasi JSON Schema.
- **Database, Mobile & Desktop:** SQL (`SQLite`, `PostgreSQL`, `MySQL`, `SQL Server`), Mobile (`Android`/`iOS` via Appium 2.x), dan Desktop lintas OS (`Windows UIA`, `macOS Accessibility`, `Linux AT-SPI2`) lengkap dengan Recorder.
- **Manual ↔ Script Mode & Export Python:** Editor visual, TypeScript Script Mode (Monaco), **Breakpoint & Step-by-Step Debugger**, Data-Driven (`CSV`/`Excel`), Custom Keywords (`*.ts`), serta **Export Test Case ke Python Playwright (`.py`)**.
- **AI Generator, UI & Keamanan:** Dukung **Ollama lokal** (gratis & offline) atau **BYOK** (OpenAI, Gemini, Anthropic) terenkripsi di OS Keychain, **Workspace Trust**, titlebar menyatu dengan toolbar, tema **Skena Emerald** (Dark/Light WCAG AA), aksesibilitas keyboard (`Escape`/Tab), panel Explorer/Konsol yang bisa di-resize, serta laporan **HTML / JSON / JUnit XML** siap CI/CD.

---

## Tampilan Aplikasi

| Script Mode (Monaco Editor)                                 | API Request Editor (REST & SOAP)                           |
| ----------------------------------------------------------- | ---------------------------------------------------------- |
| ![Script Mode Monaco](docs/screenshots/ide-script-mode.png) | ![API Request Editor](docs/screenshots/ide-api-editor.png) |

| Test Suite Editor (Light Mode)                                 | Layar Awal Proyek                                  |
| -------------------------------------------------------------- | -------------------------------------------------- |
| ![Test Suite Light Mode](docs/screenshots/ide-light-suite.png) | ![Welcome Modal](docs/screenshots/ide-welcome.png) |

---

## Mulai Cepat

### Desktop App (Tanpa Coding)

1. Unduh dari halaman **GitHub Releases** (`Skena Setup 0.2.4.exe` atau portable `Skena 0.2.4.exe`).
2. Buka **Skena** -> buat proyek baru atau buka `examples/demo-project`.
3. _(Sekali saja)_ Masuk ke **Pengaturan** -> klik **Unduh Chromium**.
4. Klik **Rekam** (`Ctrl+Shift+R`) atau buat Test Case/API Request -> klik **Jalankan** (`F5`).

### CLI (Headless & CI/CD)

```powershell
skena init ./my-tests --name "My App"
skena validate ./my-tests
skena run "Test Suites/smoke.suite.json" --project examples/demo-project --browser chromium --workers 2 --report-dir ./reports
```

---

## Pengembangan (Developer Setup)

Prasyarat: **Node.js `>= 20`** dan **pnpm `>= 10`**.

```powershell
pnpm install
pnpm build
pnpm --filter @skena/plugin-web exec playwright-core install chromium
pnpm --filter @skena/app dev
```

Perintah kualitas kode & build installer:

```powershell
pnpm test          # Unit & E2E test seluruh monorepo (11 paket)
pnpm typecheck     # Strict TypeScript check
pnpm lint          # ESLint
pnpm dist:win      # Build installer Windows (.exe) di folder release/
```

---

## Dokumentasi

- [Panduan Pengguna](docs/user-guide.md)
- [Tutorial Langkah demi Langkah](docs/tutorial.md)
- [Referensi Keyword Bawaan](docs/keyword-reference.md)
- [Panduan Plugin SDK](docs/plugin-sdk.md)
- [Panduan Desain UI](DESIGN.md)
- [Roadmap](docs/ROADMAP.md)

## Lisensi

Dirilis di bawah lisensi [MIT](LICENSE).
