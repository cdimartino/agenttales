/** Reads a PNG and writes smaller JPEGs, with nothing but Node. */
import zlib from 'node:zlib';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
const PIXELS = 25e6;

/** A PNG's pixels, shrunk while they are read so that a large one never sits in memory whole. Null if it can't be read. */
export function shrink(b, side = 1600) {
  if (b.length < 45 || b.readUInt32BE(0) !== 0x89504e47 || b.readUInt32BE(4) !== 0x0d0a1a0a) return null;
  const w = b.readUInt32BE(16),
    h = b.readUInt32BE(20),
    depth = b[24],
    type = b[25],
    n = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  if (b.readUInt32BE(8) !== 13 || b.toString('latin1', 12, 16) !== 'IHDR' || b[26] || b[27]) return null;
  if (
    !w ||
    !h ||
    w * h > PIXELS ||
    !n ||
    b[28] ||
    ![1, 2, 4, 8, 16].includes(depth) ||
    (depth < 8 && type !== 0 && type !== 3) ||
    (depth === 16 && type === 3)
  )
    return null; // b[28]: interlaced
  const parts = [];
  let plte,
    trns,
    end = false;
  for (let i = 33; i + 12 <= b.length;) {
    const len = b.readUInt32BE(i),
      t = b.toString('latin1', i + 4, i + 8);
    if (i + len + 12 > b.length || t === 'acTL' || parts.length > 65536) return null;
    if (zlib.crc32(b.subarray(i + 4, i + 8 + len)) !== b.readUInt32BE(i + 8 + len)) return null;
    const d = b.subarray(i + 8, i + 8 + len);
    if (t === 'IDAT') parts.push(d);
    else if (t === 'PLTE') plte = d;
    else if (t === 'tRNS') trns = d;
    else if (t === 'IEND') {
      end = !len;
      break;
    } else if (/^[A-Z]/.test(t)) return null;
    i += 12 + len;
  }
  if (!end || !parts.length) return null;
  const row = Math.ceil((w * n * depth) / 8),
    bpp = Math.max(1, (n * depth) >> 3),
    want = (row + 1) * h;
  let raw;
  try {
    raw = zlib.inflateSync(Buffer.concat(parts), { maxOutputLength: want });
  } catch {
    return null;
  }
  if (raw.length < want || (type === 3 && !plte)) return null;
  const k = Math.min(1, side / Math.max(w, h)),
    W = Math.max(1, Math.round(w * k)),
    H = Math.max(1, Math.round(h * k));
  const out = new Uint8Array(W * H * 3),
    sum = new Float64Array(W * 4),
    xs = new Uint32Array(w);
  for (let x = 0; x < w; x++) xs[x] = Math.min(W - 1, Math.floor((x * W) / w)) * 4;
  let prev = new Uint8Array(row),
    Y = 0;
  const flush = (y) => {
    for (let x = 0; x < W; x++) {
      const c = sum[x * 4 + 3] || 1,
        o = (y * W + x) * 3;
      out[o] = sum[x * 4] / c;
      out[o + 1] = sum[x * 4 + 1] / c;
      out[o + 2] = sum[x * 4 + 2] / c;
    }
    sum.fill(0);
  };
  for (let y = 0; y < h; y++) {
    const at = y * (row + 1),
      f = raw[at],
      c = raw.subarray(at + 1, at + 1 + row);
    if (f === 1) for (let i = bpp; i < row; i++) c[i] += c[i - bpp];
    else if (f === 2) for (let i = 0; i < row; i++) c[i] += prev[i];
    else if (f === 3) for (let i = 0; i < row; i++) c[i] += ((i >= bpp ? c[i - bpp] : 0) + prev[i]) >> 1;
    else if (f === 4)
      for (let i = 0; i < row; i++) {
        const a = i >= bpp ? c[i - bpp] : 0,
          u = prev[i],
          q = i >= bpp ? prev[i - bpp] : 0,
          p = a + u - q,
          pa = Math.abs(p - a),
          pb = Math.abs(p - u),
          pc = Math.abs(p - q);
        c[i] += pa <= pb && pa <= pc ? a : pb <= pc ? u : q;
      }
    else if (f) return null;
    prev = c;
    const y2 = Math.min(H - 1, Math.floor((y * H) / h));
    if (y2 !== Y) {
      flush(Y);
      Y = y2;
    }
    const step = depth === 16 ? 2 : 1,
      stride = n * step;
    for (let x = 0; x < w; x++) {
      let r,
        g,
        bl,
        al = 255;
      const i = x * stride;
      const sample =
        depth < 8
          ? (c[(x * depth) >> 3] >> (8 - depth - ((x * depth) & 7))) & ((1 << depth) - 1)
          : depth === 16
            ? c[i] * 256 + c[i + 1]
            : c[i];
      if (type === 3) {
        if (sample * 3 + 2 >= plte.length) return null;
        r = plte[sample * 3];
        g = plte[sample * 3 + 1];
        bl = plte[sample * 3 + 2];
        al = trns?.[sample] ?? 255;
      } else if (n < 3) {
        r = g = bl = depth < 8 ? (sample * 255) / ((1 << depth) - 1) : c[i];
        if (n === 2) al = c[i + step];
        else if (trns?.length === 2 && sample === trns.readUInt16BE(0)) al = 0;
      } else {
        r = c[i];
        g = c[i + step];
        bl = c[i + 2 * step];
        if (n === 4) al = c[i + 3 * step];
        else if (
          trns?.length === 6 &&
          [0, 1, 2].every(
            (k) => trns.readUInt16BE(k * 2) === (step === 1 ? c[i + k] : c[i + k * 2] * 256 + c[i + k * 2 + 1]),
          )
        )
          al = 0;
      }
      if (al !== 255) {
        const q = 255 - al;
        r = (r * al + 255 * q) / 255;
        g = (g * al + 255 * q) / 255;
        bl = (bl * al + 255 * q) / 255;
      }
      const o = xs[x];
      sum[o] += r;
      sum[o + 1] += g;
      sum[o + 2] += bl;
      sum[o + 3]++;
    }
  }
  flush(Y);
  return { w: W, h: H, rgb: out };
}

/** Shrinks pixels that are already small. */
export function resize({ w, h, rgb }, W, H) {
  const out = new Uint8Array(W * H * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const x0 = Math.floor((x * w) / W),
        x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / W)),
        y0 = Math.floor((y * h) / H),
        y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / H));
      let r = 0,
        g = 0,
        b = 0;
      for (let j = y0; j < y1; j++)
        for (let i = x0; i < x1; i++) {
          const o = (j * w + i) * 3;
          r += rgb[o];
          g += rgb[o + 1];
          b += rgb[o + 2];
        }
      const c = (x1 - x0) * (y1 - y0),
        o = (y * W + x) * 3;
      out[o] = r / c;
      out[o + 1] = g / c;
      out[o + 2] = b / c;
    }
  return { w: W, h: H, rgb: out };
}

// JPEG zigzag order and the luminance and chrominance tables from ITU T.81, Annex K.
const ZZ = [
  0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21,
  28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61,
  54, 47, 55, 62, 63,
];
const LQ = [
  16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29,
  51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121,
  120, 101, 72, 92, 95, 98, 112, 100, 103, 99,
];
const CQ = [
  17,
  18,
  24,
  47,
  99,
  99,
  99,
  99,
  18,
  21,
  26,
  66,
  99,
  99,
  99,
  99,
  24,
  26,
  56,
  99,
  99,
  99,
  99,
  99,
  47,
  66,
  99,
  99,
  99,
  99,
  99,
  99,
  ...Array(32).fill(99),
];
const DCB = [
    [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0],
    [0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0],
  ],
  DCV = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const ACB = [
  [0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 125],
  [0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 119],
];
const ACV = [
  '01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9fa',
  '000102031104052131061241510761711322328108144291a1b1c109233352f0156272d10a162434e125f11718191a262728292a35363738393a434445464748494a535455565758595a636465666768696a737475767778797a82838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae2e3e4e5e6e7e8e9eaf2f3f4f5f6f7f8f9fa',
].map((s) => [...Buffer.from(s, 'hex')]);
const codes = (bits, vals) => {
  const t = [];
  let c = 0,
    k = 0;
  for (let l = 1; l <= 16; l++) {
    for (let i = 0; i < bits[l - 1]; i++) t[vals[k++]] = [c++, l];
    c <<= 1;
  }
  return t;
};
const HUFF = [0, 1].map((i) => ({ dc: codes(DCB[i], DCV), ac: codes(ACB[i], ACV[i]) }));
const COS = Array.from({ length: 64 }, (_, i) => {
  const u = i >> 3,
    x = i & 7;
  return (u ? 0.5 : Math.SQRT1_2 / 2) * Math.cos(((2 * x + 1) * u * Math.PI) / 16);
});

/** Pixels as a baseline JPEG, colour at half size. */
export function jpeg({ w, h, rgb }, quality = 80) {
  const s = quality < 50 ? 5000 / quality : 200 - quality * 2,
    q = [LQ, CQ].map((t) => t.map((v) => Math.min(255, Math.max(1, Math.floor((v * s + 50) / 100)))));
  const seg = (m, ...d) => {
    const b = Buffer.from(d.flat());
    return Buffer.concat([Buffer.from([0xff, m, (b.length + 2) >> 8, (b.length + 2) & 255]), b]);
  };
  const head = [
    Buffer.from([0xff, 0xd8]),
    seg(0xe0, [...Buffer.from('JFIF\0')], 1, 1, 0, 0, 1, 0, 1, 0, 0),
    ...q.map((t, i) =>
      seg(
        0xdb,
        i,
        ZZ.map((z) => t[z]),
      ),
    ),
    seg(0xc0, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1),
    ...[0, 1].flatMap((i) => [seg(0xc4, i, DCB[i], DCV), seg(0xc4, 16 + i, ACB[i], ACV[i])]),
    seg(0xda, 3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0),
  ];
  const out = Buffer.alloc(w * h * 6 + 4096);
  let n = 0,
    acc = 0,
    bits = 0;
  const put = ([c, l]) => {
    acc = (acc << l) | c;
    bits += l;
    while (bits >= 8) {
      const v = (acc >> (bits - 8)) & 255;
      out[n++] = v;
      if (v === 255) out[n++] = 0;
      bits -= 8;
    }
    acc &= (1 << bits) - 1;
  };
  const val = (v) => {
    const a = Math.abs(v),
      l = 32 - Math.clz32(a);
    return [v < 0 ? v + (1 << l) - 1 : v, l];
  };
  const pw = Math.ceil(w / 16) * 16,
    ph = Math.ceil(h / 16) * 16,
    Y = new Float32Array(pw * ph),
    cw = pw / 2,
    ch = ph / 2,
    Cb = new Float32Array(cw * ch),
    Cr = new Float32Array(cw * ch);
  for (let y = 0; y < ph; y++)
    for (let x = 0; x < pw; x++) {
      const o = (Math.min(y, h - 1) * w + Math.min(x, w - 1)) * 3,
        r = rgb[o],
        g = rgb[o + 1],
        b = rgb[o + 2],
        c = (y >> 1) * cw + (x >> 1);
      Y[y * pw + x] = 0.299 * r + 0.587 * g + 0.114 * b - 128;
      Cb[c] += (-0.168736 * r - 0.331264 * g + 0.5 * b) / 4;
      Cr[c] += (0.5 * r - 0.418688 * g - 0.081312 * b) / 4;
    }
  const tmp = new Float32Array(64),
    z = new Int32Array(64),
    dc = [0, 0, 0];
  // Cosine transform across, then down. Quantize in zigzag order and encode runs of zeros.
  const block = (p, pitch, ox, oy, t, ci) => {
    for (let y = 0; y < 8; y++)
      for (let u = 0; u < 8; u++) {
        let a = 0;
        for (let x = 0; x < 8; x++) a += p[(oy + y) * pitch + ox + x] * COS[u * 8 + x];
        tmp[y * 8 + u] = a;
      }
    for (let i = 0; i < 64; i++) {
      const m = ZZ[i],
        v = m >> 3,
        u = m & 7;
      let a = 0;
      for (let y = 0; y < 8; y++) a += tmp[y * 8 + u] * COS[v * 8 + y];
      z[i] = Math.round(a / q[t][m]);
    }
    const d = val(z[0] - dc[ci]);
    dc[ci] = z[0];
    put(HUFF[t].dc[d[1]]);
    if (d[1]) put(d);
    let last = 63;
    while (last && !z[last]) last--;
    let run = 0;
    for (let i = 1; i <= last; i++) {
      if (!z[i]) {
        run++;
        continue;
      }
      while (run > 15) {
        put(HUFF[t].ac[0xf0]);
        run -= 16;
      }
      const e = val(z[i]);
      put(HUFF[t].ac[(run << 4) | e[1]]);
      put(e);
      run = 0;
    }
    if (last < 63) put(HUFF[t].ac[0]);
  };
  for (let y = 0; y < ph; y += 16)
    for (let x = 0; x < pw; x += 16) {
      block(Y, pw, x, y, 0, 0);
      block(Y, pw, x + 8, y, 0, 0);
      block(Y, pw, x, y + 8, 0, 0);
      block(Y, pw, x + 8, y + 8, 0, 0);
      block(Cb, cw, x / 2, y / 2, 1, 1);
      block(Cr, cw, x / 2, y / 2, 1, 2);
    }
  if (bits) put([(1 << (8 - bits)) - 1, 8 - bits]); // fill the last byte with ones
  return Buffer.concat([...head, out.subarray(0, n), Buffer.from([0xff, 0xd9])]);
}

// Compare steps in brightness as well as colour. A flat frame is often a fade.
function appearance(pixels) {
  const grid = resize(pixels, 17, 16).rgb,
    tiny = resize(pixels, 160, 90).rgb;
  const grey = [],
    edges = [];
  for (let i = 0; i < grid.length; i += 3) grey.push(0.299 * grid[i] + 0.587 * grid[i + 1] + 0.114 * grid[i + 2]);
  for (let i = 0; i < grey.length; i++) if (i % 17 !== 16) edges.push(grey[i] > grey[i + 1]);
  let spread = 0;
  for (let c = 0; c < 3; c++) {
    let sum = 0,
      squares = 0;
    for (let i = c; i < tiny.length; i += 3) {
      sum += tiny[i];
      squares += tiny[i] ** 2;
    }
    const count = tiny.length / 3;
    spread = Math.max(spread, Math.sqrt(squares / count - (sum / count) ** 2));
  }
  return { ratio: pixels.w / pixels.h, edges, rgb: resize(pixels, 32, 32).rgb, spread };
}

function encode(pixels, length) {
  const { w, h } = pixels;
  const k = Math.min(1, Math.max(640 / w, 400 / h));
  const tile = k < 1 ? resize(pixels, Math.round(w * k), Math.round(h * k)) : pixels;
  const view = length > 200000 ? jpeg(pixels, 80) : null;
  return { small: length > 60000 ? jpeg(tile, 78) : null, view: view?.length < length ? view : null };
}

// Keep one worker, with at most one job in flight. A failed job doesn't poison the queue.
let worker,
  queue = Promise.resolve();
function job(message, transfer = []) {
  queue = queue
    .then(
      () =>
        new Promise((resolve) => {
          if (!worker) {
            const current = (worker = new Worker(new URL(import.meta.url), { workerData: 'small' }));
            current.on('error', () => {}); // exit settles the pending job
            current.once('exit', () => {
              if (worker === current) worker = null;
            });
          }
          const active = worker;
          function finish(value) {
            active.off('exit', failed);
            active.off('message', finish);
            active.unref();
            resolve(value);
          }
          function failed() {
            finish(null);
          }
          active.once('exit', failed);
          active.once('message', finish);
          active.ref();
          try {
            active.postMessage(message, transfer);
          } catch {
            failed();
          }
        }),
    )
    .catch(() => null);
  return queue;
}

export const picture = (bytes) => job({ bytes });
export const copies = (pixels, length) => job({ pixels, length }, [pixels.rgb.buffer]);

if (!isMainThread && workerData === 'small') {
  parentPort.on('message', ({ bytes, pixels, length }) => {
    if (pixels) return parentPort.postMessage(encode(pixels, length));
    const image = shrink(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    if (!image) return parentPort.postMessage(null);
    parentPort.postMessage({ look: appearance(image), pixels: image }, [image.rgb.buffer]);
  });
}
