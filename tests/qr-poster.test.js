import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { renderQrPoster } from '../src/qr-poster.js';

function createTestCanvas() {
  const canvas = { width: 0, height: 0, pixels: null, text: [] };
  const pixels = () => {
    if (!canvas.pixels || canvas.pixels.length !== canvas.width * canvas.height * 4) {
      canvas.pixels = new Uint8ClampedArray(canvas.width * canvas.height * 4);
    }
    return canvas.pixels;
  };
  const context = {
    fillStyle: '#000000',
    createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
    clearRect() {},
    putImageData(image) { pixels().set(image.data); },
    fillRect(x, y, width, height) {
      const color = this.fillStyle.match(/[0-9a-f]{2}/gi).map((part) => parseInt(part, 16));
      const data = pixels();
      for (let row = Math.max(0, y); row < Math.min(canvas.height, y + height); row++) {
        for (let col = Math.max(0, x); col < Math.min(canvas.width, x + width); col++) {
          const offset = (row * canvas.width + col) * 4;
          data.set([...color, 255], offset);
        }
      }
    },
    drawImage(source, x, y, width, height) {
      assert.equal(width, source.width);
      assert.equal(height, source.height);
      const data = pixels();
      for (let row = 0; row < height; row++) {
        const start = row * width * 4;
        data.set(source.pixels.subarray(start, start + width * 4), ((y + row) * canvas.width + x) * 4);
      }
    },
    fillText(text) { canvas.text.push(text); },
    save() {},
    restore() {},
    translate() {},
    transform() {},
  };
  canvas.getContext = () => context;
  return canvas;
}

test('cartaz inclui orientações e um QR Code legível com o acesso gerado', async () => {
  const url = `https://example.com/academiapsg/?checkin=${'a'.repeat(64)}`;
  const qr = createTestCanvas();
  await QRCode.toCanvas(qr, url, { width: 620, margin: 4, color: { dark: '#183d32', light: '#ffffff' } });
  const poster = createTestCanvas();
  renderQrPoster(poster, qr);

  assert.ok(poster.text.some((line) => line.includes('PORTO SÃO GABRIEL')));
  assert.ok(poster.text.some((line) => line.includes('Confirme o check-in')));
  assert.ok(poster.text.some((line) => line.includes('check-out')));
  assert.equal(jsQR(poster.pixels, poster.width, poster.height)?.data, url);
});
