# Referensi 69 Keyword Bawaan Skena

Semua argumen mendukung interpolasi variabel profil & data-driven seperti `${baseUrl}` atau `${GlobalVariable.username}`.

## Kontrol Alur & Modular (`@skena/core` — 6 keyword)

| Keyword        | Parameter                                     | Deskripsi                                                                      |
| -------------- | --------------------------------------------- | ------------------------------------------------------------------------------ |
| `setVariable`  | `name`, `value`                               | Tetapkan variabel runtime (prefiks `=` untuk evaluasi ekspresi aman)           |
| `if`           | `condition`, `steps`, `elseSteps?`            | Jalankan cabang `steps` jika kondisi benar atau `elseSteps` jika salah         |
| `for`          | `items?`, `from?`, `to?`, `itemVar?`, `steps` | Ulangi `steps` untuk setiap elemen array/rentang angka                         |
| `while`        | `condition`, `maxIterations?`, `steps`        | Ulangi `steps` selama kondisi bernilai benar (dengan batas aman iterasi)       |
| `try`          | `steps`, `catchSteps?`, `finallySteps?`       | Tangani error secara terstruktur dengan blok `catch` dan `finally`             |
| `callTestCase` | `testCase`, `params?`, `outputs?`             | Panggil Test Case lain secara modular dengan input parameter & output variabel |

---

## Web (`@skena/plugin-web` — 32 keyword)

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

### Verifikasi, Wait & Visual Regression

| Keyword                 | Parameter                                                                      | Deskripsi                                                             |
| ----------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| `verifyElementPresent`  | `objectId?`, `selector?`, `timeoutMs?`                                         | Pastikan elemen ada di DOM                                            |
| `verifyElementVisible`  | `objectId?`, `selector?`, `timeoutMs?`                                         | Pastikan elemen terlihat                                              |
| `verifyText`            | `objectId?`, `selector?`, `expected`, `exact?`, `timeoutMs?`                   | Verifikasi teks elemen                                                |
| `verifyUrl`             | `expected`, `contains?`                                                        | Verifikasi URL halaman saat ini                                       |
| `verifyAttribute`       | `objectId?`, `selector?`, `attribute`, `expected`                              | Verifikasi nilai atribut HTML                                         |
| `waitForElementVisible` | `objectId?`, `selector?`, `timeoutMs?`                                         | Tunggu elemen sampai terlihat                                         |
| `waitForElementPresent` | `objectId?`, `selector?`, `timeoutMs?`                                         | Tunggu elemen sampai ada di DOM                                       |
| `verifyVisualSnapshot`  | `name`, `objectId?`, `selector?`, `fullPage?`, `threshold?`, `updateBaseline?` | Bandingkan screenshot piksel terhadap baseline di `Visual Baselines/` |
| `waitForNetworkRequest` | `urlContains`, `method?`, `status?`, `timeoutMs?`, `saveAs?`                   | Tunggu respons HTTP tertentu di browser dan simpan ke variabel        |

### Utilitas & Network Mocking

| Keyword             | Parameter                                                    | Deskripsi                                              |
| ------------------- | ------------------------------------------------------------ | ------------------------------------------------------ |
| `takeScreenshot`    | `fileName?`, `fullPage?`                                     | Ambil screenshot halaman                               |
| `delay`             | `ms`                                                         | Tunggu selama `ms` milidetik                           |
| `executeJS`         | `script`                                                     | Jalankan JavaScript di konteks halaman                 |
| `switchFrame`       | `selector` (`string \| null`)                                | Pindah ke iframe (`null` untuk kembali ke frame utama) |
| `switchTab`         | `index`                                                      | Pindah ke tab browser (indeks mulai 0)                 |
| `handleAlert`       | `action` (`accept`\|`dismiss`), `promptText?`                | Atur penanganan dialog browser berikutnya              |
| `mockNetwork`       | `urlPattern`, `status?`, `body?`, `contentType?`, `headers?` | Intercept & balas request browser dengan respons mock  |
| `clearNetworkMocks` | `urlPattern?`                                                | Hapus mock jaringan aktif                              |
| `getNetworkLog`     | `urlContains?`, `saveAs?`                                    | Simpan log HTTP yang terekam selama sesi ke variabel   |

---

## API & Checkpoint (`@skena/plugin-api` — 8 keyword)

| Keyword            | Parameter                                                                             | Deskripsi                                                         |
| ------------------ | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `sendRequest`      | `requestId?`, `method?`, `url?`, `protocol?`, `headers?`, `auth?`, `body?`, `saveAs?` | Kirim HTTP REST/SOAP request                                      |
| `verifyStatusCode` | `expected`                                                                            | Verifikasi kode status HTTP terakhir                              |
| `verifyJsonPath`   | `path`, `expected`                                                                    | Verifikasi nilai field JSON (mis. `$.user.name`)                  |
| `verifySchema`     | `schema`                                                                              | Validasi respons JSON terhadap JSON Schema (Ajv)                  |
| `verifyXmlPath`    | `path`, `expected`                                                                    | Verifikasi nilai node XML/SOAP                                    |
| `verifyCheckpoint` | `checkpointId`, `source?`, `variableName?`, `dataFile?`                               | Bandingkan data aktual dengan snapshot Checkpoint                 |
| `extractJsonPath`  | `path`, `saveAs`                                                                      | Ambil nilai JSONPath dari respons terakhir ke variabel (chaining) |
| `extractHeader`    | `headerName`, `saveAs`                                                                | Ambil header HTTP dari respons terakhir ke variabel               |

---

## Database (`@skena/plugin-db` — 5 keyword)

| Keyword             | Parameter                                                                                                                                | Deskripsi                                                 |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `dbConnect`         | `engine` (`sqlite`\|`postgres`\|`mysql`\|`mssql`), `connectionString?`, `filePath?`, `host?`, `port?`, `user?`, `password?`, `database?` | Buka koneksi database (SQLite berjalan langsung via WASM) |
| `dbQuery`           | `sql`, `params?`, `saveAs?`, `connectionName?`                                                                                           | Eksekusi query SQL berparameter & simpan baris hasil      |
| `dbVerifyRowCount`  | `expected`, `operator?` (`eq`\|`gt`\|`gte`\|`lt`\|`lte`), `connectionName?`                                                              | Verifikasi jumlah baris dari query terakhir               |
| `dbVerifyCellValue` | `column`, `expected`, `rowIndex?`, `connectionName?`                                                                                     | Verifikasi nilai sel kolom tertentu dari query terakhir   |
| `dbDisconnect`      | `connectionName?`                                                                                                                        | Tutup koneksi database aktif                              |

---

## Mobile (`@skena/plugin-mobile` — 9 keyword)

| Keyword                      | Parameter                                                                                                                                        | Deskripsi                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| `startApplication`           | `serverUrl?`, `platformName?`, `deviceName?`, `app?`, `appPackage?`, `appActivity?`, `bundleId?`, `platformVersion?`, `udid?`, `automationName?` | Buka sesi aplikasi Android/iOS via Appium 2.x |
| `tap`                        | `objectId?`, `using?`, `value?`                                                                                                                  | Ketuk elemen mobile                           |
| `mobileSetText`              | `objectId?`, `using?`, `value?`, `text`                                                                                                          | Isi teks pada input mobile                    |
| `swipe`                      | `startX`, `startY`, `endX`, `endY`, `durationMs?`                                                                                                | Geser layar dengan gestur sentuh              |
| `pressBack`                  | —                                                                                                                                                | Tekan tombol Back perangkat                   |
| `mobileVerifyText`           | `objectId?`, `using?`, `value?`, `expected`, `exact?`                                                                                            | Verifikasi teks elemen mobile                 |
| `mobileVerifyElementVisible` | `objectId?`, `using?`, `value?`                                                                                                                  | Verifikasi elemen mobile tampil               |
| `mobileTakeScreenshot`       | `fileName?`                                                                                                                                      | Ambil screenshot layar perangkat              |
| `closeApplication`           | —                                                                                                                                                | Tutup sesi Appium                             |

---

## Desktop Lintas OS (`@skena/plugin-desktop` — 9 keyword)

| Keyword              | Parameter                                                                   | Deskripsi                                                                  |
| -------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `launchDesktopApp`   | `appPath`, `arguments?`, `windowTitleContains?`, `timeoutMs?`               | Luncurkan aplikasi desktop native (Windows UIA / macOS AX / Linux AT-SPI2) |
| `attachDesktopApp`   | `windowTitleContains?`, `pid?`, `timeoutMs?`                                | Hubungkan ke jendela desktop yang sedang terbuka lintas OS                 |
| `launchWindowsApp`   | `appPath`, `arguments?`, `windowTitleContains?`, `timeoutMs?`               | Alias kompatibel Windows untuk meluncurkan aplikasi native                 |
| `attachWindowsApp`   | `windowTitleContains?`, `pid?`, `timeoutMs?`                                | Alias kompatibel Windows untuk attach ke jendela berjalan                  |
| `desktopClick`       | `objectId?`, `automationId?`, `name?`, `controlType?`                       | Klik/invoke kontrol desktop                                                |
| `desktopSetText`     | `objectId?`, `automationId?`, `name?`, `controlType?`, `text`               | Isi teks pada kontrol desktop                                              |
| `desktopVerifyText`  | `objectId?`, `automationId?`, `name?`, `controlType?`, `expected`, `exact?` | Verifikasi teks kontrol desktop                                            |
| `desktopInspectTree` | `maxNodes?`                                                                 | Inspeksi pohon elemen jendela desktop aktif                                |
| `closeWindowsApp`    | —                                                                           | Tutup aplikasi desktop dan agen platform                                   |
