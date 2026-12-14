# Skena Plugin SDK Guide

Skena memiliki arsitektur modular yang memungkinkan tim QA maupun komunitas membuat plugin kustom berisi **keyword baru**, **test listener lifecycle hooks**, atau **integrasi eksternal** dalam TypeScript murni.

---

## 1. Struktur Plugin (`SkenaPlugin`)

```ts
import { defineKeyword, defineSkenaPlugin } from '@skena/core';
import { z } from 'zod';

export default defineSkenaPlugin({
  id: 'skena-plugin-otp',
  name: 'OTP Helper Plugin',
  version: '1.0.0',
  description: 'Fetch and verify OTP tokens in automated tests',
  keywords: [
    defineKeyword({
      name: 'otp.generateTotp',
      category: 'custom',
      description: 'Generate a 6-digit OTP and store it into a runtime variable',
      argsSchema: z.object({
        secret: z.string().min(1),
        saveAs: z.string().min(1).default('otpCode'),
      }),
      async execute(ctx, args) {
        const code = '123456'; // ganti dengan generator TOTP Anda
        ctx.variables[args.saveAs] = code;
        return { status: 'passed', message: `Generated OTP into "${args.saveAs}"` };
      },
    }),
  ],
  listeners: [
    {
      name: 'OTP Cleanup Listener',
      async afterSuite(ctx) {
        ctx.log('info', `[OTP Plugin] Finished suite ${ctx.suiteName}`);
      },
    },
  ],
});
```

---

## 2. Registrasi Plugin di Proyek

Tambahkan field `"plugins"` di file `project.json` proyek Anda — bisa berupa **path lokal `.ts`/`.js`** maupun **nama paket npm**:

```json
{
  "schemaVersion": 1,
  "name": "My Automation Project",
  "defaultProfile": "default",
  "defaultBrowser": "chromium",
  "plugins": ["Plugins/otp-helper.ts", "skena-plugin-kafka"]
}
```

Anda juga dapat mengelola dan men-scaffold starter plugin langsung dari **Skena IDE → Tools → Plugins & Marketplace**.

---

## 3. Cara Kerja Loader

Saat Test Case, Test Suite, atau Test Suite Collection dijalankan melalui IDE maupun CLI (`skena run`):

1. Skena membaca `project.json` → `plugins`.
2. File `.ts` lokal ditranspilasi secara _in-memory_ menggunakan `sucrase` tanpa memerlukan `tsc` tambahan.
3. Paket npm di-resolve dari `node_modules` proyek Anda.
4. Seluruh `keywords`, fungsi `register(registry)`, dan `listeners` otomatis aktif sebelum eksekusi dimulai.

---

## 4. Publikasi ke npm (Marketplace Komunitas)

1. Beri nama paket dengan prefix `skena-plugin-<nama>` dan tambahkan keyword `"skena-plugin"` di `package.json`.
2. Deklarasikan `@skena/core` di `peerDependencies`.
3. Export default objek hasil `defineSkenaPlugin(...)` dari entry point ESM (`"type": "module"`).
4. Uji dengan Vitest menggunakan `KeywordRegistry` dan `runSingleTestCase` dari `@skena/core`.
