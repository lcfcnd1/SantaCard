import { BEATS, behaviorLine, letterTimeline } from "../../shared/catalog";
import type { LetterData } from "./LetterStage";

const W = 1080;
const H = 1920;
const PAGE_PREVIEW = { x: 90, y: 140, w: 900, h: 1620 };
const PAGE_VIDEO = { x: 0, y: 0, w: W, h: H };
let PAGE = PAGE_PREVIEW;

export type PaintMode = "preview" | "video";

let pageBuffer: HTMLCanvasElement | null = null;

function smooth(value: number) {
  const x = Math.min(1, Math.max(0, value));
  return x * x * (3 - 2 * x);
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function loadPhoto(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("No se pudo leer la foto");
  const blob = await response.blob();
  return createImageBitmap(blob);
}

export function paintFrame(
  ctx: CanvasRenderingContext2D,
  data: LetterData,
  photos: ImageBitmap[],
  time: number,
  mode: PaintMode = "preview",
) {
  PAGE = mode === "video" ? PAGE_VIDEO : PAGE_PREVIEW;
  if (mode === "video") {
    ctx.fillStyle = "#08140f";
    ctx.fillRect(0, 0, W, H);
  } else {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#1a4632");
    sky.addColorStop(1, "#08140f");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#e7c98a";
    for (let i = 0; i < 36; i += 1) {
      const px = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % W;
      const py = Math.abs(Math.cos(i * 78.233) * 12345.6789) % 520;
      ctx.globalAlpha = 0.35 + (i % 4) * 0.12;
      ctx.beginPath();
      ctx.arc(px, py, i % 5 === 0 ? 3 : 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const timeline = letterTimeline(photos.length || 1);
  const coverTurn = smooth((time - timeline.coverTurn) / BEATS.turn);
  const yearTurn = smooth((time - timeline.yearTurn) / BEATS.turn);
  const messageTurn = smooth((time - timeline.messageTurn) / BEATS.turn);

  drawSign(ctx, data);
  if (messageTurn < 1) drawPageTurn(ctx, messageTurn, (layer) => drawMessage(layer, data, time));
  if (yearTurn < 1) drawPageTurn(ctx, yearTurn, (layer) => drawYear(layer, data, time));
  for (let index = photos.length - 1; index >= 0; index -= 1) {
    const progress = smooth((time - timeline.imageTurns[index]) / BEATS.turn);
    const shownAt = index === 0 ? BEATS.cover : timeline.imageTurns[index - 1] + BEATS.turn;
    const local = Math.min(1, Math.max(0, (time - shownAt) / BEATS.image));
    if (progress < 1) {
      drawPageTurn(ctx, progress, (layer) => drawPhoto(layer, photos[index], 1.12 - local * 0.12));
    }
  }
  if (coverTurn < 1) drawPageTurn(ctx, coverTurn, (layer) => drawCover(layer, data));
}

function pageLayer() {
  if (!pageBuffer) pageBuffer = document.createElement("canvas");
  pageBuffer.width = PAGE.w;
  pageBuffer.height = PAGE.h;
  const layer = pageBuffer.getContext("2d", { alpha: true });
  if (!layer) throw new Error("No se pudo preparar la página.");
  return layer;
}

function drawPageTurn(ctx: CanvasRenderingContext2D, progress: number, paint: (layer: CanvasRenderingContext2D) => void) {
  if (progress >= 1) return;
  if (progress <= 0.001) {
    paint(ctx);
    return;
  }
  const layer = pageLayer();
  layer.setTransform(1, 0, 0, 1, 0, 0);
  layer.clearRect(0, 0, PAGE.w, PAGE.h);
  layer.save();
  layer.translate(-PAGE.x, -PAGE.y);
  paint(layer);
  layer.restore();

  const scaleX = Math.max(0.004, Math.cos(progress * Math.PI));
  const drawW = PAGE.w * scaleX;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(pageBuffer!, 0, 0, PAGE.w, PAGE.h, PAGE.x, PAGE.y, drawW, PAGE.h);
  ctx.fillStyle = `rgba(8, 16, 12, ${0.22 + progress * 0.42})`;
  ctx.fillRect(PAGE.x + Math.max(0, drawW - 10), PAGE.y, 14, PAGE.h);
  ctx.restore();
}

let coverArt: ImageBitmap | null = null;

export async function loadCoverArt() {
  if (coverArt) return coverArt;
  const response = await fetch("/cover-santa.jpg");
  if (!response.ok) return null;
  coverArt = await createImageBitmap(await response.blob());
  return coverArt;
}

function drawCover(ctx: CanvasRenderingContext2D, data: LetterData) {
  ctx.save();
  roundRect(ctx, PAGE.x, PAGE.y, PAGE.w, PAGE.h, 18);
  ctx.clip();
  ctx.fillStyle = "#c1121f";
  ctx.fillRect(PAGE.x, PAGE.y, PAGE.w, PAGE.h);
  if (coverArt) {
    const fit = Math.max(PAGE.w / coverArt.width, PAGE.h / coverArt.height);
    const dw = coverArt.width * fit;
    const dh = coverArt.height * fit;
    ctx.drawImage(coverArt, PAGE.x + (PAGE.w - dw) / 2, PAGE.y + PAGE.h - dh, dw, dh);
  }
  const center = PAGE.x + PAGE.w / 2;
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.font = "560 108px Fraunces, Georgia, serif";
  const title = "Feliz Navidad!";
  const titleY = PAGE.y + PAGE.h * 0.19;
  ctx.lineWidth = 16;
  ctx.strokeStyle = "#7c1218";
  ctx.strokeText(title, center, titleY);
  ctx.fillStyle = "#e8c56b";
  ctx.fillText(title, center, titleY + 8);
  ctx.fillStyle = "#fffaf0";
  ctx.fillText(title, center, titleY);
  const from = data.buyerName.trim() || "tu familia";
  const subtitle = `Te lo desea ${from}`;
  ctx.font = "italic 560 42px Fraunces, Georgia, serif";
  const width = Math.min(720, ctx.measureText(subtitle).width + 72);
  const pillY = titleY + 46;
  roundRect(ctx, center - width / 2, pillY, width, 78, 39);
  ctx.fillStyle = "#fff6e4";
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#e8c56b";
  ctx.stroke();
  ctx.fillStyle = "#9b1b24";
  ctx.fillText(subtitle, center, pillY + 52);
  ctx.restore();
  ctx.textAlign = "left";
}

function drawPhoto(ctx: CanvasRenderingContext2D, photo: ImageBitmap, scale: number) {
  ctx.save();
  roundRect(ctx, PAGE.x, PAGE.y, PAGE.w, PAGE.h, 18);
  ctx.clip();
  const fit = Math.max(PAGE.w / (photo.width * scale), PAGE.h / (photo.height * scale));
  const dw = photo.width * scale * fit;
  const dh = photo.height * scale * fit;
  ctx.drawImage(photo, PAGE.x + (PAGE.w - dw) / 2, PAGE.y + (PAGE.h - dh) / 2, dw, dh);
  ctx.restore();
}

function drawYear(ctx: CanvasRenderingContext2D, data: LetterData, time: number) {
  drawFestive(ctx, time, "ESTE AÑO", behaviorLine(data.behavior));
}

function drawMessage(ctx: CanvasRenderingContext2D, data: LetterData, time: number) {
  const text = data.audioUrl ? "Escuchá lo que te dejaron en casa." : data.messageText;
  drawFestive(ctx, time, "DE TU CASA", text);
}

function drawFestive(ctx: CanvasRenderingContext2D, time: number, kicker: string, body: string) {
  ctx.save();
  roundRect(ctx, PAGE.x, PAGE.y, PAGE.w, PAGE.h, 18);
  ctx.clip();
  const face = ctx.createLinearGradient(0, PAGE.y, 0, PAGE.y + PAGE.h);
  face.addColorStop(0, "#c1121f");
  face.addColorStop(0.48, "#8f2d2a");
  face.addColorStop(1, "#1f6b45");
  ctx.fillStyle = face;
  ctx.fillRect(PAGE.x, PAGE.y, PAGE.w, PAGE.h);
  const emojis: Array<[string, number, number]> = [
    ["❄️", 0.16, 0.1],
    ["🔔", 0.5, 0.08],
    ["⭐", 0.82, 0.12],
    ["🍬", 0.12, 0.24],
    ["🎁", 0.86, 0.26],
    ["🎄", 0.18, 0.84],
    ["❄️", 0.5, 0.88],
    ["⭐", 0.8, 0.82],
  ];
  ctx.font = "72px Segoe UI Emoji, serif";
  ctx.textAlign = "center";
  emojis.forEach(([emoji, x, y], index) => {
    const bob = Math.sin(time * 2.2 + index) * 14;
    ctx.fillText(emoji, PAGE.x + PAGE.w * x, PAGE.y + PAGE.h * y + bob);
  });
  const center = PAGE.x + PAGE.w / 2;
  const textTop = PAGE.y + PAGE.h * 0.42;
  ctx.fillStyle = "#e8c56b";
  ctx.font = "600 32px Fraunces, Georgia, serif";
  ctx.fillText(kicker, center, textTop);
  ctx.fillStyle = "#fffaf0";
  ctx.font = "italic 560 54px Fraunces, Georgia, serif";
  const lines = wrap(ctx, body, PAGE.w * 0.82).slice(0, 8);
  const size = lines.length > 5 ? 40 : 54;
  ctx.font = `italic 560 ${size}px Fraunces, Georgia, serif`;
  lines.forEach((line, index) => {
    ctx.fillText(line, center, textTop + 90 + index * (size + 18));
  });
  ctx.restore();
  ctx.textAlign = "left";
}

function drawSign(ctx: CanvasRenderingContext2D, data: LetterData) {
  ctx.save();
  roundRect(ctx, PAGE.x, PAGE.y, PAGE.w, PAGE.h, 18);
  ctx.clip();
  ctx.fillStyle = "#c1121f";
  ctx.fillRect(PAGE.x, PAGE.y, PAGE.w, PAGE.h);
  if (coverArt) {
    const fit = Math.max(PAGE.w / coverArt.width, PAGE.h / coverArt.height);
    const dw = coverArt.width * fit;
    const dh = coverArt.height * fit;
    ctx.drawImage(coverArt, PAGE.x + (PAGE.w - dw) / 2, PAGE.y + PAGE.h - dh, dw, dh);
  }
  const center = PAGE.x + PAGE.w / 2;
  const titleY = PAGE.y + PAGE.h * 0.4;
  ctx.textAlign = "center";
  ctx.fillStyle = "#e8c56b";
  ctx.font = "600 32px Fraunces, Georgia, serif";
  ctx.fillText("POLO NORTE", center, titleY - 90);
  ctx.lineJoin = "round";
  ctx.font = "italic 560 108px Fraunces, Georgia, serif";
  ctx.lineWidth = 14;
  ctx.strokeStyle = "#7c1218";
  ctx.strokeText("Papá Noel", center, titleY);
  ctx.fillStyle = "#e8c56b";
  ctx.fillText("Papá Noel", center, titleY + 8);
  ctx.fillStyle = "#fffaf0";
  ctx.fillText("Papá Noel", center, titleY);
  const folio = `N.º ${data.folio}`;
  ctx.font = "italic 560 40px Fraunces, Georgia, serif";
  const width = ctx.measureText(folio).width + 64;
  roundRect(ctx, center - width / 2, titleY + 36, width, 70, 35);
  ctx.fillStyle = "#fff6e4";
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#e8c56b";
  ctx.stroke();
  ctx.fillStyle = "#9b1b24";
  ctx.fillText(folio, center, titleY + 84);
  ctx.restore();
  ctx.textAlign = "left";
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export const FRAME = { width: W, height: H };
