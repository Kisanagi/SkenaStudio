# Panduan Pengguna Skena

## 1. Struktur Proyek Skena

Setiap proyek Skena adalah folder biasa yang mudah dikelola di Git:

```text
my-project/
├── project.json                # Konfigurasi default (browser, profile, timeout, retry)
├── Profiles/
│   └── default.json            # Variabel global (${baseUrl}, ${username}, dll.)
├── Object Repository/
│   └── *.obj.json              # Elemen UI dengan multi-selector & skor (0–1)
├── API Requests/
│   └── *.api.json              # Definisi HTTP REST / SOAP request
├── Test Cases/
│   └── *.tc.json               # Langkah uji (Manual Mode & Script Mode Monaco)
├── Test Suites/
│   └── *.suite.json            # Kumpulan Test Case, dataBindings (CSV/Excel), workers
├── Test Data/
│   └── *.csv / *.xlsx          # Data uji untuk data-driven testing
├── Checkpoints/
│   └── *.checkpoint.json       # Snapshot data untuk verifikasi Checkpoint
└── Reports/                    # Laporan JSON, JUnit XML, HTML, screenshot, trace, video
```

## 2. Menggunakan IDE Desktop

1. **Buka / Buat Proyek:** Klik **Open Project** di toolbar kiri atas. Anda bisa memilih folder proyek yang ada (misalnya `examples/demo-project`) atau membuat proyek baru.
2. **Edit Test Case:** Klik file `.tc.json` di Explorer untuk membuka **Manual Mode** (tabel step dengan dropdown keyword & Object ID) atau beralih ke **Script Mode (Monaco)** dengan autocomplete keyword. Tekan `Ctrl+S` untuk menyimpan.
3. **Jalankan Test Suite:** Pilih Test Suite, Browser (`chromium`/`firefox`/`webkit`), dan Profile di toolbar atas, lalu klik **Run**. Log live, status per step, saran Self-Healing, dan laporan HTML langsung tampil di panel bawah.

## 3. Web Recorder & Spy

- Klik **Record** di toolbar atas, masukkan URL, lalu klik **Mulai Browser**.
- Lakukan aksi di browser (klik, ketik, pilih dropdown, checkbox, iframe, atau tab baru).
- Sebelum menyimpan, Anda dapat mengedit deskripsi, mengurutkan ulang, atau menghapus langkah. Klik **Simpan ke Proyek** untuk otomatis menghasilkan Test Object dan Test Case.
- Klik **Spy** untuk menyorot elemen dengan kotak biru dan menyimpan selector multi-kandidatnya ke `Object Repository/`.

## 4. API Testing (REST & SOAP)

- Klik **`+ API`** di Explorer untuk membuat file `.api.json`.
- Pilih protokol (`REST` / `SOAP`), method HTTP, URL (mendukung `${var}`), tipe Auth (`None`, `Bearer`, `Basic`, `API Key`), Headers, dan Body.
- Klik **Send** untuk menguji langsung dan melihat status HTTP, durasi, serta respons JSON/XML.

## 5. Self-Healing & AI Test Generator

- **Self-Healing (100% lokal, tanpa AI):** Saat selector utama gagal, engine otomatis mencoba kandidat selector cadangan. Jika pulih, tab **Self-Healing** menampilkan tombol **Terima** (untuk memperbarui file `.obj.json`) atau **Tolak**.
- **AI Generator:** Buka **Settings → AI** untuk memilih:
  - **Ollama (Lokal — gratis, tanpa API key):** rekomendasi minimal model **3B** (`qwen2.5-coder:3b`, RAM 8 GB), disarankan **7B–8B** (`qwen2.5-coder:7b`, RAM 16 GB), optimal **14B+**. Klik **Deteksi Model** untuk memuat model Ollama lokal.
  - **BYOK (OpenAI / Gemini / Anthropic / Custom):** masukkan API key Anda sendiri; key dienkripsi oleh OS Keychain (`safeStorage` Electron) dan tidak pernah disimpan teks polos di folder proyek.

## 6. Mobile & Windows Desktop

- **Mobile:** Klik **Mobile** di toolbar atas untuk mengecek status `adb` & Appium server (`http://127.0.0.1:4723`) serta melakukan Spy layar aplikasi Android/iOS.
- **Desktop Windows:** Klik **Desktop** di toolbar atas, isi nama executable (misalnya `notepad.exe` atau `calc.exe`), klik **Launch & Inspect** untuk membaca pohon Microsoft UI Automation (UIA) dan merekam kontrol yang diklik.

## 7. CLI & CI/CD

```powershell
# Validasi proyek
skena validate ./my-project

# Jalankan suite dengan paralel, trace, dan video
skena run "Test Suites/smoke.suite.json" \
  --project ./my-project \
  --browser chromium \
  --profile default \
  --workers 2 \
  --trace \
  --video \
  --report-dir ./Reports/ci
```

Template CI siap pakai tersedia di `templates/ci/` (`github-actions.yml`, `.gitlab-ci.yml`, `Jenkinsfile`) serta image Docker di `Dockerfile.cli`.
