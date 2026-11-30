import { BEATS, behaviorLine } from "../../shared/catalog";
import type { LetterData } from "./LetterStage";

const W = 1080;
const H = 1920;
const PAGE = { x: 90, y: 140, w: 900, h: 1620 };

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
  photo: ImageBitmap,
  time: number,
) {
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

  const open = smooth((time - BEATS.open) / 1.05);
  const toYear = smooth((time - (BEATS.year - 0.85)) / 0.85);
  const toMessage = smooth((time - (BEATS.message - 0.85)) / 0.85);
  const toSign = smooth((time - (BEATS.sign - 0.85)) / 0.85);
  const local = Math.min(1, Math.max(0, (time - BEATS.photo) / 6.6));

  drawSign(ctx, data);
  if (toSign < 1) drawTurning(ctx, toSign, () => drawMessage(ctx, data));
  if (toMessage < 1) drawTurning(ctx, toMessage, () => drawYear(ctx, data));
  if (toYear < 1) drawTurning(ctx, toYear, () => drawPhoto(ctx, data, photo, 1.14 - local * 0.14));
  if (open < 1) drawTurning(ctx, open, () => drawCover(ctx, data));
}

function drawTurning(ctx: CanvasRenderingContext2D, progress: number, paint: () => void) {
  const width = PAGE.w * (1 - progress);
  if (width < 8) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(PAGE.x, PAGE.y, width, PAGE.h);
  ctx.clip();
  paint();
  ctx.restore();
  ctx.fillStyle = `rgba(8, 16, 12, ${0.18 + progress * 0.25})`;
  ctx.fillRect(PAGE.x + width - 18, PAGE.y, 18, PAGE.h);
}

function drawCover(ctx: CanvasRenderingContext2D, data: LetterData) {
  fillPage(ctx, "#4c1716");
  ctx.fillStyle = "#e7c98a";
  ctx.font = "600 28px Literata, Palatino, serif";
  ctx.fillText("NOCHEBUENA", PAGE.x + 70, PAGE.y + PAGE.h - 430);
  ctx.fillStyle = "#f7f1e4";
  ctx.font = "560 92px Fraunces, Georgia, serif";
  wrap(ctx, `Para ${data.childName}`, 740)
    .slice(0, 3)
    .forEach((line, index) => {
      ctx.fillText(line, PAGE.x + 70, PAGE.y + PAGE.h - 320 + index * 100);
    });
  ctx.fillStyle = "#6d221f";
  ctx.beginPath();
  ctx.arc(PAGE.x + 120, PAGE.y + PAGE.h - 120, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#c6a15a";
  ctx.stroke();
  ctx.fillStyle = "#f3ead7";
  ctx.font = "560 42px Fraunces, Georgia, serif";
  ctx.fillText("N", PAGE.x + 104, PAGE.y + PAGE.h - 106);
}

function drawPhoto(
  ctx: CanvasRenderingContext2D,
  data: LetterData,
  photo: ImageBitmap,
  scale: number,
) {
  ctx.save();
  roundRect(ctx, PAGE.x, PAGE.y, PAGE.w, PAGE.h, 18);
  ctx.clip();
  const fit = Math.max(PAGE.w / (photo.width * scale), PAGE.h / (photo.height * scale));
  const dw = photo.width * scale * fit;
  const dh = photo.height * scale * fit;
  ctx.drawImage(photo, PAGE.x + (PAGE.w - dw) / 2, PAGE.y + (PAGE.h - dh) / 2, dw, dh);
  const shade = ctx.createLinearGradient(0, PAGE.y + PAGE.h - 520, 0, PAGE.y + PAGE.h);
  shade.addColorStop(0, "rgba(8,16,12,0)");
  shade.addColorStop(1, "rgba(8,16,12,0.88)");
  ctx.fillStyle = shade;
  ctx.fillRect(PAGE.x, PAGE.y + PAGE.h - 520, PAGE.w, 520);
  ctx.restore();
  caption(ctx, "NOCHEBUENA", `Para ${data.childName}`, 84);
}

function drawYear(ctx: CanvasRenderingContext2D, data: LetterData) {
  fillPage(ctx, "#10261c");
  ctx.fillStyle = "#f4ead7";
  ctx.beginPath();
  ctx.arc(PAGE.x + 700, PAGE.y + 220, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1e4a34";
  triangle(ctx, PAGE.x + 280, PAGE.y + 980, 150, 280);
  triangle(ctx, PAGE.x + 620, PAGE.y + 900, 100, 190);
  caption(ctx, "ESTE AÑO", behaviorLine(data.behavior), 44);
}

function drawMessage(ctx: CanvasRenderingContext2D, data: LetterData) {
  fillPage(ctx, "#f7f1e4");
  ctx.fillStyle = "rgba(143,45,42,0.12)";
  ctx.fillRect(PAGE.x, PAGE.y, 28, PAGE.h);
  ctx.fillStyle = "#8f2d2a";
  ctx.font = "600 28px Literata, Palatino, serif";
  ctx.fillText("DE TU CASA", PAGE.x + 80, PAGE.y + 280);
  ctx.fillStyle = data.audioUrl ? "#8f2d2a" : "#24180f";
  ctx.font = data.audioUrl
    ? "italic 560 64px Fraunces, Georgia, serif"
    : "italic 520 52px Fraunces, Georgia, serif";
  const text = data.audioUrl ? "Escuchá lo que te dejaron en casa." : data.messageText;
  wrap(ctx, text, 740)
    .slice(0, 8)
    .forEach((line, index) => {
      ctx.fillText(line, PAGE.x + 80, PAGE.y + 420 + index * 78);
    });
}

function drawSign(ctx: CanvasRenderingContext2D, data: LetterData) {
  fillPage(ctx, "#143326");
  ctx.fillStyle = "#e7c98a";
  ctx.font = "600 28px Literata, Palatino, serif";
  ctx.fillText("POLO NORTE", PAGE.x + 80, PAGE.y + PAGE.h - 360);
  ctx.fillStyle = "#f7f1e4";
  ctx.font = "italic 560 92px Fraunces, Georgia, serif";
  ctx.fillText("Papá Noel", PAGE.x + 80, PAGE.y + PAGE.h - 250);
  ctx.font = "600 26px Literata, Palatino, serif";
  ctx.fillStyle = "rgba(247,241,228,0.7)";
  ctx.fillText(`N.º ${data.folio}`, PAGE.x + 80, PAGE.y + PAGE.h - 170);
}

function caption(ctx: CanvasRenderingContext2D, kicker: string, text: string, size: number) {
  ctx.fillStyle = "#e7c98a";
  ctx.font = "600 26px Literata, Palatino, serif";
  ctx.fillText(kicker, PAGE.x + 70, PAGE.y + PAGE.h - 280);
  ctx.fillStyle = "#f7f1e4";
  ctx.font = `560 ${size}px Fraunces, Georgia, serif`;
  wrap(ctx, text, 760)
    .slice(0, 4)
    .forEach((line, index) => {
      ctx.fillText(line, PAGE.x + 70, PAGE.y + PAGE.h - 200 + index * (size + 14));
    });
}

function fillPage(ctx: CanvasRenderingContext2D, color: string) {
  roundRect(ctx, PAGE.x, PAGE.y, PAGE.w, PAGE.h, 18);
  ctx.fillStyle = color;
  ctx.fill();
}

function triangle(ctx: CanvasRenderingContext2D, x: number, y: number, half: number, height: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - height);
  ctx.lineTo(x + half, y);
  ctx.lineTo(x - half, y);
  ctx.closePath();
  ctx.fill();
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
