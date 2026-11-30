import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

const W = 1200;
const H = 630;
const pixels = Buffer.alloc(W * H * 4);

const night = [7, 20, 15];
const pine = [16, 48, 34];
const paper = [243, 234, 215];
const ink = [36, 24, 15];
const red = [143, 45, 42];
const gold = [198, 161, 90];
const cream = [247, 241, 228];

function set(x, y, color, a = 255) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4;
  const srcA = a / 255;
  const dstA = pixels[i + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA === 0) return;
  for (let c = 0; c < 3; c++) {
    const src = color[c];
    const dst = pixels[i + c];
    pixels[i + c] = Math.round((src * srcA + dst * dstA * (1 - srcA)) / outA);
  }
  pixels[i + 3] = Math.round(outA * 255);
}

function fillRect(x, y, w, h, color) {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) set(xx, yy, color);
  }
}

function fillCircle(cx, cy, r, color) {
  const r2 = r * r;
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r2) set(x, y, color);
    }
  }
}

function ring(cx, cy, r, thickness, color) {
  const outer = r * r;
  const inner = (r - thickness) * (r - thickness);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      const d = (x - cx) ** 2 + (y - cy) ** 2;
      if (d <= outer && d >= inner) set(x, y, color);
    }
  }
}

const FONT = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10001", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

function drawText(text, x, y, scale, color, gap = Math.round(scale * 0.7)) {
  let cursor = x;
  for (const ch of text) {
    const glyph = FONT[ch] ?? FONT[" "];
    for (let row = 0; row < glyph.length; row++) {
      for (let col = 0; col < glyph[row].length; col++) {
        if (glyph[row][col] === "1") fillRect(cursor + col * scale, y + row * scale, scale, scale, color);
      }
    }
    cursor += 5 * scale + gap;
  }
}

for (let y = 0; y < H; y++) {
  const t = y / H;
  const color = night.map((c, i) => Math.round(c * (1 - t) + pine[i] * t));
  for (let x = 0; x < W; x++) set(x, y, color);
}

for (let i = 0; i < 48; i++) {
  const x = Math.round((Math.sin(i * 12.3) * 0.5 + 0.5) * W);
  const y = Math.round((Math.cos(i * 4.7) * 0.5 + 0.5) * 220);
  fillCircle(x, y, i % 5 === 0 ? 2 : 1, gold);
}

fillRect(78, 78, 1044, 474, paper);
fillRect(98, 98, 1004, 434, cream);
fillRect(98, 98, 1004, 8, gold);

fillCircle(214, 315, 78, red);
ring(214, 315, 62, 3, gold);
drawText("N", 196, 286, 8, cream, 0);

const title = "CARTA DE";
const name = "PAPA NOEL";
drawText(title, 340, 214, 10, ink);
drawText(name, 340, 312, 16, red);
drawText("ANIMADA  ·  PARA VER Y GUARDAR", 340, 460, 4, pine);

const png = encodePng(pixels, W, H);
writeFileSync(new URL("../public/og.png", import.meta.url), png);
console.log("og.png", png.length);

function encodePng(rgba, width, height) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr(width, height)),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function ihdr(width, height) {
  const b = Buffer.alloc(13);
  b.writeUInt32BE(width, 0);
  b.writeUInt32BE(height, 4);
  b[8] = 8;
  b[9] = 6;
  return b;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = crc32(Buffer.concat([typeBuf, data]));
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc >>> 0, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return ~c;
}
