import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { parseQrAccess } from '../src/qr-access.js';

const page = 'https://example.com/academiapsg/';
const code = 'a'.repeat(64);

test('aceita o QR Code da página atual', () => {
  assert.equal(parseQrAccess(`${page}?checkin=${code}`, page), code);
});

test('lê um QR Code gerado pela aplicação', () => {
  const qr = QRCode.create(`${page}?checkin=${code}`);
  const scale = 4;
  const margin = 4;
  const width = (qr.modules.size + margin * 2) * scale;
  const pixels = new Uint8ClampedArray(width * width * 4);
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      const row = Math.floor(y / scale) - margin;
      const col = Math.floor(x / scale) - margin;
      const dark = row >= 0 && col >= 0 && row < qr.modules.size && col < qr.modules.size && qr.modules.get(row, col);
      const offset = (y * width + x) * 4;
      pixels.fill(dark ? 0 : 255, offset, offset + 3);
      pixels[offset + 3] = 255;
    }
  }
  const result = jsQR(pixels, width, width);
  assert.ok(result);
  assert.equal(parseQrAccess(result.data, page), code);
});

test('rejeita outros links e códigos inválidos', () => {
  for (const value of [
    'não é uma URL',
    `https://other.example/academiapsg/?checkin=${code}`,
    `https://example.com/outra/?checkin=${code}`,
    `${page}?checkin=abc`,
    `${page}`,
  ]) {
    assert.equal(parseQrAccess(value, page), null);
  }
});
