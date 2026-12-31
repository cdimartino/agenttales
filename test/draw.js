import zlib from 'node:zlib';
export class Canvas {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.p = Buffer.alloc(w * h * 3);
  }
}

function chunk(type, data) {
  const bytes = Buffer.alloc(12 + data.length);
  bytes.writeUInt32BE(data.length);
  bytes.write(type, 4);
  data.copy(bytes, 8);
  bytes.writeUInt32BE(zlib.crc32(bytes.subarray(4, -4)), bytes.length - 4);
  return bytes;
}
export function png(canvas) {
  const { w, h } = canvas,
    rgb = canvas.p,
    stride = w * 3;
  const rows = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    let best = Infinity;
    for (const offset of [3, stride]) {
      const row = Buffer.alloc(stride);
      let sum = 0;
      for (let x = 0; x < stride; x++) {
        const i = y * stride + x;
        row[x] = rgb[i] - (offset === 3 && x < 3 ? 0 : (rgb[i - offset] ?? 0));
        sum += Math.min(row[x], 256 - row[x]);
      }
      if (sum < best) {
        best = sum;
        rows[y * (stride + 1)] = offset === 3 ? 1 : 2;
        row.copy(rows, y * (stride + 1) + 1);
      }
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(w);
  header.writeUInt32BE(h, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
