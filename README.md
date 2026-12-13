# Skena

All-in-one desktop IDE & CLI test automation studio (Web, API, Mobile, and Windows Desktop) built in strict TypeScript.

## Fitur Utama

- **Web Testing (`@skena/plugin-web`):** 27 keyword Playwright (Chromium, Firefox, WebKit), auto-wait, screenshot gagal otomatis, Playwright Trace (`.zip`), Video (`.webm`), dan **Runtime Self-Healing** selector.
- **Web Recorder & Spy (`@skena/recorder`):** Rekam klik/ketik/select/iframe/tab baru menjadi Test Object (multi-selector + skor) & Test Case, bisa diedit sebelum disimpan, plus mode **Spy**.
- **API Testing (`@skena/plugin-api`):** REST & SOAP/XML, auth (`Bearer`, `Basic`, `API Key`), `verifyStatusCode`, `verifyJsonPath`, `verifySchema` (JSON Schema), `verifyXmlPath`, `verifyCheckpoint`, plus editor request & response viewer ala Postman.
- **Data-Driven & Paralel (`@skena/core`):** Binding data **CSV** & **Excel (`.xlsx`)** per iterasi dan eksekusi paralel (`--workers N`).
- **Mobile Testing (`@skena/plugin-mobile`):** Klien Appium 2.x W3C (9 keyword), Device/Emulator Manager (`adb`), dan Mobile XML Inspector/Spy.
- **Windows Desktop Testing (`@skena/plugin-desktop`):** Sidecar native **.NET 4.8 + Microsoft UI Automation** (`SkenaDesktopAgent.exe`), 7 keyword, inspektor pohon UIA, dan perekam fokus live.
- **AI Test Generator (Ollama Lokal & BYOK):** Generate Test Case dari deskripsi bahasa alami dengan Ollama lokal (gratis/offline) atau API key sendiri (OpenAI, Gemini, Anthropic) yang disimpan terenkripsi di OS Keychain (`safeStorage`).
- **Git UI & CI/CD:** Status, stage, unstage, diff, commit di IDE; template GitHub Actions, GitLab CI, Jenkins, dan `Dockerfile.cli`.

## Struktur Monorepo

| Paket                     | Peran                                                                                                             |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `packages/schema`         | Skema Zod untuk project, Test Object, Test Case, Test Suite, Profile, API Request, Checkpoint                     |
| `packages/core`           | Engine inti, keyword registry, loader proyek, data-driven CSV/Excel, checkpoint, runner paralel, event bus NDJSON |
| `packages/plugin-web`     | 27 keyword Web Playwright + self-healing + trace/video                                                            |
| `packages/plugin-api`     | 6 keyword API REST/SOAP + JSON Schema + Checkpoint                                                                |
| `packages/plugin-mobile`  | 9 keyword Mobile Appium + ADB Device Manager + XML Spy                                                            |
| `packages/plugin-desktop` | 7 keyword Windows UI Automation + sidecar `.NET 4.8`                                                              |
| `packages/recorder`       | Web Recorder & Spy multi-frame/multi-tab + generator selector berskor                                             |
| `packages/reporter`       | Reporter JSON, JUnit XML, dan HTML (screenshot, trace, video, self-healing)                                       |
| `packages/cli`            | CLI `skena run`, `init`, `validate` untuk CI/CD                                                                   |
| `packages/app`            | Aplikasi desktop Electron + React + Zustand + Monaco Editor                                                       |

## Mulai Cepat

```powershell
# 1. Instal dependensi
pnpm install

# 2. Build seluruh paket (dan sidecar Windows UIA di Windows)
pnpm --filter @skena/plugin-desktop build:sidecar
pnpm build

# 3. Unduh browser Chromium Playwright (sekali saja)
pnpm --filter @skena/plugin-web exec playwright-core install chromium

# 4. Jalankan IDE desktop dalam mode dev
pnpm --filter @skena/app dev

# 5. Jalankan semua test (unit + E2E)
pnpm test
```

## Build Installer Desktop (`.exe` / `.dmg` / `.AppImage`)

```powershell
# Windows (menghasilkan NSIS Setup .exe & Portable .exe di folder release/)
pnpm dist:win
```

Untuk code signing di pipeline rilis, salin `.env.example` dan isi variabel `CSC_LINK` & `CSC_KEY_PASSWORD` (jangan pernah commit `.env` atau sertifikat ke Git).

## Dokumentasi

- [Panduan Pengguna](docs/user-guide.md)
- [Referensi 49 Keyword](docs/keyword-reference.md)
- [Tutorial Langkah demi Langkah](docs/tutorial.md)
- [Roadmap Pengembangan](docs/ROADMAP.md)
