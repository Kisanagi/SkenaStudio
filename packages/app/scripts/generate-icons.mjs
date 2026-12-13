/* global Blob, URL, Image, document */
import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const requireFromWeb = createRequire(resolve(__dirname, '../../plugin-web/package.json'));
const { chromium } = requireFromWeb('playwright-core');
const buildDir = resolve(__dirname, '../build');
const sourceSvgPath = resolve(buildDir, 'Skena Logo SVG.svg');
const outPngPath = resolve(buildDir, 'icon.png');
const outIcoPath = resolve(buildDir, 'icon.ico');

const rawSvg = readFileSync(sourceSvgPath, 'utf-8');
const innerMatch = /<svg[^>]*>([\s\S]*?)<\/svg>/i.exec(rawSvg);
if (!innerMatch) {
  throw new Error('Could not parse inner SVG elements from Skena Logo SVG.svg');
}
const innerMarkup = innerMatch[1];

// Original artwork bounds: x in [136..374] (cx=255, w=238), y in [130..332] (cy=231, h=202).
// Center onto 1024x1024 rounded-square app icon badge with balanced padding (~74% width).
const appIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024" fill="none">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1024" y2="1024" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="100%" stop-color="#F1F5F9"/>
    </linearGradient>
  </defs>
  <rect x="24" y="24" width="976" height="976" rx="212" fill="url(#bg)" stroke="#CBD5E1" stroke-width="18"/>
  <g transform="translate(512 512) scale(3.05) translate(-255 -231)">
    ${innerMarkup}
  </g>
</svg>`;

/**
 * Builds a Windows multi-size .ico buffer:
 * - Sizes <= 128 encoded as 32-bit BGRA DIB + AND mask (100% compatible with NSIS/Win32)
 * - Size 256 encoded as embedded PNG (standard Windows Vista+ ICO format)
 */
function buildIco(frames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = 1 (ICO)
  header.writeUInt16LE(frames.length, 4);

  const dirEntries = [];
  const payloads = [];
  let offset = 6 + frames.length * 16;

  for (const frame of frames) {
    const data = frame.kind === 'png' ? frame.png : encodeBmpDib(frame.size, frame.rgba);
    const entry = Buffer.alloc(16);
    entry.writeUInt8(frame.size >= 256 ? 0 : frame.size, 0);
    entry.writeUInt8(frame.size >= 256 ? 0 : frame.size, 1);
    entry.writeUInt8(0, 2); // color palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    payloads.push(data);
    offset += data.length;
  }

  return Buffer.concat([header, ...dirEntries, ...payloads]);
}

function encodeBmpDib(size, rgba) {
  const bmpHeader = Buffer.alloc(40);
  bmpHeader.writeUInt32LE(40, 0); // BITMAPINFOHEADER size
  bmpHeader.writeInt32LE(size, 4); // width
  bmpHeader.writeInt32LE(size * 2, 8); // height * 2 (XOR + AND masks)
  bmpHeader.writeUInt16LE(1, 12); // planes
  bmpHeader.writeUInt16LE(32, 14); // 32 bpp BGRA
  bmpHeader.writeUInt32LE(0, 16); // BI_RGB

  const xorData = Buffer.alloc(size * size * 4);
  const andRowStride = Math.ceil(size / 32) * 4;
  const andData = Buffer.alloc(andRowStride * size);

  // BMP rows are bottom-up
  for (let y = 0; y < size; y++) {
    const srcRow = size - 1 - y;
    for (let x = 0; x < size; x++) {
      const si = (srcRow * size + x) * 4;
      const di = (y * size + x) * 4;
      const r = rgba[si];
      const g = rgba[si + 1];
      const b = rgba[si + 2];
      const a = rgba[si + 3];
      xorData[di] = b;
      xorData[di + 1] = g;
      xorData[di + 2] = r;
      xorData[di + 3] = a;
      if (a < 128) {
        const byteIdx = y * andRowStride + (x >> 3);
        andData[byteIdx] |= 0x80 >> (x & 7);
      }
    }
  }

  bmpHeader.writeUInt32LE(xorData.length + andData.length, 20);
  return Buffer.concat([bmpHeader, xorData, andData]);
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
    await page.setContent(
      `<!doctype html><html><body style="margin:0;background:transparent;">${appIconSvg}</body></html>`,
    );

    // 1024x1024 master PNG (used by Electron window, Linux AppImage/deb, macOS)
    const png1024 = await page.locator('svg').screenshot({ omitBackground: true, type: 'png' });
    writeFileSync(outPngPath, png1024);

    // Multi-size Windows ICO (16, 24, 32, 48, 64, 128 as 32-bit DIB + 256 as PNG)
    const bmpSizes = [16, 24, 32, 48, 64, 128];
    const frames = [];

    for (const size of bmpSizes) {
      const rgbaArray = await page.evaluate(
        async ({ svgMarkup, targetSize }) => {
          const blob = new Blob([svgMarkup], { type: 'image/svg+xml' });
          const url = URL.createObjectURL(blob);
          const img = new Image();
          img.width = targetSize;
          img.height = targetSize;
          await new Promise((res, rej) => {
            img.onload = () => res(undefined);
            img.onerror = rej;
            img.src = url;
          });
          URL.revokeObjectURL(url);
          const canvas = document.createElement('canvas');
          canvas.width = targetSize;
          canvas.height = targetSize;
          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, targetSize, targetSize);
          return Array.from(ctx.getImageData(0, 0, targetSize, targetSize).data);
        },
        { svgMarkup: appIconSvg, targetSize: size },
      );
      frames.push({ kind: 'dib', size, rgba: Uint8Array.from(rgbaArray) });
    }

    await page.setViewportSize({ width: 256, height: 256 });
    await page.setContent(
      `<!doctype html><html><body style="margin:0;background:transparent;">${appIconSvg.replace('width="1024" height="1024"', 'width="256" height="256"')}</body></html>`,
    );
    const png256 = await page.locator('svg').screenshot({ omitBackground: true, type: 'png' });
    frames.push({ kind: 'png', size: 256, png: png256 });

    writeFileSync(outIcoPath, buildIco(frames));
    console.log(`Generated ${outPngPath} (${png1024.length} bytes)`);
    console.log(`Generated ${outIcoPath} (${frames.length} icon sizes)`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
