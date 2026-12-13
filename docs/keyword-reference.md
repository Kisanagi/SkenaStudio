# Referensi 49 Keyword Bawaan Skena

Semua argumen mendukung interpolasi variabel profil & data-driven seperti `${baseUrl}` atau `${GlobalVariable.username}`.

## Web (`@skena/plugin-web` — 27 keyword)

### Navigasi

| Keyword        | Parameter | Deskripsi                                             |
| -------------- | --------- | ----------------------------------------------------- |
| `openBrowser`  | `url?`    | Membuka browser Playwright dan (opsional) membuka URL |
| `navigateTo`   | `url`     | Berpindah ke URL pada tab aktif                       |
| `closeBrowser` | —         | Menutup sesi browser aktif                            |
| `refresh`      | —         | Muat ulang halaman aktif                              |
| `back`         | —         | Kembali ke halaman sebelumnya di riwayat browser      |

### Aksi

| Keyword        | Parameter                                              | Deskripsi                                     |
| -------------- | ------------------------------------------------------ | --------------------------------------------- |
| `click`        | `objectId?`, `selector?`                               | Klik elemen                                   |
| `doubleClick`  | `objectId?`, `selector?`                               | Klik ganda elemen                             |
| `setText`      | `objectId?`, `selector?`, `text`, `clear?`             | Mengisi teks ke input                         |
| `sendKeys`     | `objectId?`, `selector?`, `keys`                       | Menekan tombol keyboard (mis. `Enter`, `Tab`) |
| `selectOption` | `objectId?`, `selector?`, `value?`, `label?`, `index?` | Memilih opsi `<select>`                       |
| `check`        | `objectId?`, `selector?`                               | Mencentang checkbox/radio                     |
| `uncheck`      | `objectId?`, `selector?`                               | Menghapus centang checkbox                    |
| `hover`        | `objectId?`, `selector?`                               | Arahkan kursor ke elemen                      |
| `uploadFile`   | `objectId?`, `selector?`, `filePath`                   | Unggah file ke `<input type="file">`          |

### Verifikasi & Wait

| Keyword                 | Parameter                                                    | Deskripsi                       |
| ----------------------- | ------------------------------------------------------------ | ------------------------------- |
| `verifyElementPresent`  | `objectId?`, `selector?`, `timeoutMs?`                       | Pastikan elemen ada di DOM      |
| `verifyElementVisible`  | `objectId?`, `selector?`, `timeoutMs?`                       | Pastikan elemen terlihat        |
| `verifyText`            | `objectId?`, `selector?`, `expected`, `exact?`, `timeoutMs?` | Verifikasi teks elemen          |
| `verifyUrl`             | `expected`, `contains?`                                      | Verifikasi URL halaman saat ini |
| `verifyAttribute`       | `objectId?`, `selector?`, `attribute`, `expected`            | Verifikasi nilai atribut HTML   |
| `waitForElementVisible` | `objectId?`, `selector?`, `timeoutMs?`                       | Tunggu elemen sampai terlihat   |
| `waitForElementPresent` | `objectId?`, `selector?`, `timeoutMs?`                       | Tunggu elemen sampai ada di DOM |

### Utilitas

| Keyword          | Parameter                                     | Deskripsi                                              |
| ---------------- | --------------------------------------------- | ------------------------------------------------------ |
| `takeScreenshot` | `fileName?`, `fullPage?`                      | Ambil screenshot halaman                               |
| `delay`          | `ms`                                          | Tunggu selama `ms` milidetik                           |
| `executeJS`      | `script`                                      | Jalankan JavaScript di konteks halaman                 |
| `switchFrame`    | `selector` (`string \| null`)                 | Pindah ke iframe (`null` untuk kembali ke frame utama) |
| `switchTab`      | `index`                                       | Pindah ke tab browser (indeks mulai 0)                 |
| `handleAlert`    | `action` (`accept`\|`dismiss`), `promptText?` | Atur penanganan dialog browser berikutnya              |

---

## API & Checkpoint (`@skena/plugin-api` — 6 keyword)

| Keyword            | Parameter                                                                             | Deskripsi                                         |
| ------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `sendRequest`      | `requestId?`, `method?`, `url?`, `protocol?`, `headers?`, `auth?`, `body?`, `saveAs?` | Kirim HTTP REST/SOAP request                      |
| `verifyStatusCode` | `expected`                                                                            | Verifikasi kode status HTTP terakhir              |
| `verifyJsonPath`   | `path`, `expected`                                                                    | Verifikasi nilai field JSON (mis. `$.user.name`)  |
| `verifySchema`     | `schema`                                                                              | Validasi respons JSON terhadap JSON Schema (Ajv)  |
| `verifyXmlPath`    | `path`, `expected`                                                                    | Verifikasi nilai node XML/SOAP                    |
| `verifyCheckpoint` | `checkpointId`, `source?`, `variableName?`, `dataFile?`                               | Bandingkan data aktual dengan snapshot Checkpoint |

---

## Mobile (`@skena/plugin-mobile` — 9 keyword)

| Keyword                      | Parameter                                                                                              | Deskripsi                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| `startApplication`           | `serverUrl?`, `platformName?`, `deviceName?`, `app?`, `appPackage?`, `appActivity?`, `automationName?` | Buka sesi aplikasi Android/iOS via Appium |
| `tap`                        | `objectId?`, `using?`, `value?`                                                                        | Ketuk elemen mobile                       |
| `mobileSetText`              | `objectId?`, `using?`, `value?`, `text`                                                                | Isi teks pada input mobile                |
| `swipe`                      | `startX`, `startY`, `endX`, `endY`, `durationMs?`                                                      | Geser layar dengan gestur sentuh          |
| `pressBack`                  | —                                                                                                      | Tekan tombol Back perangkat               |
| `mobileVerifyText`           | `objectId?`, `using?`, `value?`, `expected`, `exact?`                                                  | Verifikasi teks elemen mobile             |
| `mobileVerifyElementVisible` | `objectId?`, `using?`, `value?`                                                                        | Verifikasi elemen mobile tampil           |
| `mobileTakeScreenshot`       | `fileName?`                                                                                            | Ambil screenshot layar perangkat          |
| `closeApplication`           | —                                                                                                      | Tutup sesi Appium                         |

---

## Desktop Windows (`@skena/plugin-desktop` — 7 keyword)

| Keyword              | Parameter                                                                   | Deskripsi                                         |
| -------------------- | --------------------------------------------------------------------------- | ------------------------------------------------- |
| `launchWindowsApp`   | `appPath`, `arguments?`, `windowTitleContains?`, `timeoutMs?`               | Luncurkan aplikasi Windows native via UIA sidecar |
| `attachWindowsApp`   | `windowTitleContains?`, `pid?`, `timeoutMs?`                                | Hubungkan ke jendela Windows yang sedang terbuka  |
| `desktopClick`       | `objectId?`, `automationId?`, `name?`, `controlType?`                       | Klik/invoke kontrol UIA Windows                   |
| `desktopSetText`     | `objectId?`, `automationId?`, `name?`, `controlType?`, `text`               | Isi teks pada kontrol UIA Windows                 |
| `desktopVerifyText`  | `objectId?`, `automationId?`, `name?`, `controlType?`, `expected`, `exact?` | Verifikasi teks kontrol UIA Windows               |
| `desktopInspectTree` | `maxNodes?`                                                                 | Inspeksi pohon elemen UIA jendela aktif           |
| `closeWindowsApp`    | —                                                                           | Tutup aplikasi Windows dan sidecar                |
