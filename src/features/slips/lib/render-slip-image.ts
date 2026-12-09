import { bankName } from "@/features/banks";
import { bahtText } from "@/shared/utils/baht-text";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import { SLIP_ACCENTS, type SlipAccent, type SlipData } from "../models/slip.model";

/**
 * Draws the slip onto a canvas, the same design as <PaymentSlip>, so it can be saved as a PNG the way a bank slip is.
 * Drawing it directly (instead of screenshotting the page) keeps Thai fonts exact and needs no extra library.
 * Browser only: it uses the page's loaded fonts.
 */

const PAPER = "#ffffff";
const INK = "#0f1117";
const MUTED = "#6b7280";
const LINE = "#e5e7eb";
const BOX = "#f6f7fb";
const BACKDROP = "#eef0f5";

const CARD_WIDTH = 380;
const MARGIN = 20;
const PADDING = 24;
const SCALE = 3;
const RADIUS = 28;

interface Ctx {
  c: CanvasRenderingContext2D;
  family: string;
}

function font(ctx: Ctx, weight: number, size: number, mono = false): void {
  ctx.c.font = `${weight} ${size}px ${mono ? "ui-monospace, SFMono-Regular, Menlo, monospace" : ctx.family}`;
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

/** Single line that fits `maxWidth`, shortened with an ellipsis when needed. */
function fit(ctx: Ctx, text: string, maxWidth: number): string {
  if (ctx.c.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.c.measureText(`${out}…`).width > maxWidth) out = out.slice(0, -1);
  return `${out}…`;
}

/** Breaks text into words; Thai has no spaces, so use the browser's Thai word dictionary when it is available. */
function words(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter("th", { granularity: "word" });
    return [...segmenter.segment(text)].map((part) => part.segment);
  }
  return [...text];
}

/** Wraps text into at most `maxLines` lines no wider than `maxWidth`, breaking between words where it can. */
function wrap(ctx: Ctx, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  let current = "";
  const push = (piece: string) => {
    if (ctx.c.measureText(current + piece).width <= maxWidth || !current) {
      current += piece;
      return;
    }
    lines.push(current.trimEnd());
    current = piece.trimStart();
  };
  for (const word of words(text)) {
    if (ctx.c.measureText(word).width > maxWidth) [...word].forEach(push);
    else push(word);
  }
  if (current) lines.push(current.trimEnd());
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = fit(ctx, `${kept[maxLines - 1]}…`, maxWidth);
    return kept;
  }
  return lines;
}

function maskedAccount(accountNo: string): string {
  const digits = accountNo.replace(/\D/g, "");
  return digits.length >= 4 ? `xxx-x-x${digits.slice(-4)}-x` : digits || "—";
}

function initialOf(name: string): string {
  const trimmed = name.replace(/^(นางสาว|นาย|นาง|น\.ส\.|mr\.?|mrs\.?|miss|ms\.?)\s*/i, "").trim();
  const first = [...trimmed].find((char) => !/[เแโใไ]/.test(char));
  return (first ?? "?").toUpperCase();
}

function withAlpha(hex: string, alpha: number): string {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function dashedLine(c: CanvasRenderingContext2D, x1: number, x2: number, y: number): void {
  c.save();
  c.strokeStyle = LINE;
  c.lineWidth = 1;
  c.setLineDash([4, 4]);
  c.beginPath();
  c.moveTo(x1, y);
  c.lineTo(x2, y);
  c.stroke();
  c.restore();
}

function logo(c: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  const k = size / 32;
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  roundRect(c, 0, 0, 32, 32, 9);
  c.fillStyle = INK;
  c.fill();
  c.strokeStyle = PAPER;
  c.lineWidth = 2.2;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  c.arc(16, 16, 8.5, 0, Math.PI * 2);
  c.stroke();
  c.beginPath();
  c.moveTo(12.4, 16.3);
  c.lineTo(15, 18.9);
  c.lineTo(19.8, 13.5);
  c.stroke();
  c.restore();
}

function party(
  ctx: Ctx,
  x: number,
  y: number,
  label: string,
  p: SlipData["from"],
  color: string,
  width: number,
): number {
  const c = ctx.c;
  c.beginPath();
  c.arc(x + 20, y + 24, 20, 0, Math.PI * 2);
  c.fillStyle = withAlpha(color, 0.1);
  c.fill();
  c.fillStyle = color;
  c.textAlign = "center";
  c.textBaseline = "middle";
  font(ctx, 600, 15);
  c.fillText(initialOf(p.name), x + 20, y + 25);

  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  const textX = x + 52;
  const textWidth = width - 52;
  c.fillStyle = MUTED;
  font(ctx, 400, 11);
  c.fillText(label, textX, y + 12);
  c.fillStyle = INK;
  font(ctx, 600, 15);
  c.fillText(fit(ctx, p.name || "—", textWidth), textX, y + 30);
  c.fillStyle = MUTED;
  font(ctx, 400, 12);
  c.fillText(fit(ctx, `${bankName(p.bank)} · ${maskedAccount(p.accountNo)}`, textWidth), textX, y + 47);
  return y + 48;
}

function draw(ctx: Ctx, data: SlipData, color: string, sample: boolean, originY: number): number {
  const c = ctx.c;
  const left = MARGIN;
  const inner = CARD_WIDTH - PADDING * 2;
  const x0 = left + PADDING;
  const center = left + CARD_WIDTH / 2;
  let y = originY;

  // Accent bar and header
  c.fillStyle = color;
  c.fillRect(left, y, CARD_WIDTH, 8);
  y += 8 + 22;
  logo(c, x0, y, 28);
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  c.fillStyle = INK;
  font(ctx, 600, 14);
  const pillWidth = 84;
  c.fillText(fit(ctx, data.shopName || "ร้านค้า", inner - 36 - pillWidth - 8), x0 + 38, y + 12);
  c.fillStyle = MUTED;
  font(ctx, 400, 11);
  c.fillText("ใบสลิปการชำระเงิน", x0 + 38, y + 27);
  roundRect(c, left + CARD_WIDTH - PADDING - pillWidth, y + 2, pillWidth, 24, 12);
  c.fillStyle = withAlpha(color, 0.1);
  c.fill();
  c.fillStyle = color;
  c.textAlign = "center";
  font(ctx, 600, 11);
  c.fillText("ชำระสำเร็จ", left + CARD_WIDTH - PADDING - pillWidth / 2, y + 18);
  y += 28 + 24;

  // Status and amount
  c.beginPath();
  c.arc(center, y + 24, 24, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
  c.strokeStyle = "#ffffff";
  c.lineWidth = 2.6;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(center - 8.5, y + 24.5);
  c.lineTo(center - 2.5, y + 30.5);
  c.lineTo(center + 8.5, y + 18.5);
  c.stroke();
  y += 48 + 18;

  c.fillStyle = MUTED;
  c.textAlign = "center";
  font(ctx, 400, 12);
  c.fillText("จำนวนเงิน", center, y);
  y += 38;
  c.fillStyle = INK;
  font(ctx, 600, 38);
  c.fillText(`฿${formatBaht(data.amountSatang)}`, center, y);
  const words = bahtText(data.amountSatang);
  if (words) {
    y += 22;
    c.fillStyle = MUTED;
    let size = 12;
    font(ctx, 400, size);
    while (size > 9 && c.measureText(`(${words})`).width > inner) font(ctx, 400, --size);
    c.fillText(fit(ctx, `(${words})`, inner), center, y);
  }
  y += 24;
  c.fillStyle = INK;
  font(ctx, 500, 13);
  c.fillText(formatDateTime(data.paidAt), center, y);
  y += 24;
  dashedLine(c, x0, x0 + inner, y);

  // Parties
  y += 20;
  y = party(ctx, x0, y, "จาก", data.from, color, inner);
  c.strokeStyle = LINE;
  c.lineWidth = 2;
  c.setLineDash([1, 4]);
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(x0 + 20, y + 4);
  c.lineTo(x0 + 20, y + 20);
  c.stroke();
  c.setLineDash([]);
  y += 24;
  y = party(ctx, x0, y, "ถึง", data.to, color, inner);
  y += 20;
  dashedLine(c, x0, x0 + inner, y);

  // Details
  y += 12;
  const row = (label: string, value: string, mono = false): void => {
    c.textAlign = "left";
    c.fillStyle = MUTED;
    font(ctx, 400, 13);
    c.fillText(label, x0, y + 20);
    c.fillStyle = INK;
    c.textAlign = "right";
    font(ctx, mono ? 400 : 500, mono ? 12 : 13, mono);
    const lines = wrap(ctx, value, inner - 110, 2);
    lines.forEach((line, index) => c.fillText(line, x0 + inner, y + 20 + index * 17));
    y += 12 + 16 + Math.max(0, lines.length - 1) * 17 + 8;
  };
  row("เลขที่รายการ", data.reference || "—", true);
  if (data.feeSatang > 0) row("ค่าธรรมเนียม", `฿${formatBaht(data.feeSatang)}`);
  if (data.memo) row("บันทึกช่วยจำ", data.memo);

  // Verification and footer
  y += 8;
  roundRect(c, x0, y, inner, 56, 16);
  c.fillStyle = BOX;
  c.fill();
  c.textAlign = "center";
  c.fillStyle = MUTED;
  font(ctx, 400, 10);
  c.fillText("รหัสตรวจสอบ", center, y + 20);
  c.fillStyle = INK;
  font(ctx, 600, 14, true);
  const spaced = c as CanvasRenderingContext2D & { letterSpacing?: string };
  spaced.letterSpacing = "2.5px";
  c.fillText(data.verifyCode, center, y + 42);
  spaced.letterSpacing = "0px";
  y += 56 + 16;

  c.fillStyle = MUTED;
  font(ctx, 400, 10.5);
  const note = sample
    ? "สลิปตัวอย่างสำหรับดูรูปแบบ ไม่ใช่หลักฐานการชำระเงินจริง"
    : `ออกโดย ${data.shopName || "ร้านค้า"} ผ่านระบบ Payment Gateway`;
  const noteLines = wrap(ctx, note, inner, 2);
  noteLines.forEach((line, index) => c.fillText(line, center, y + index * 15));
  y += noteLines.length * 15 + 22;
  return y;
}

/** Renders the slip to a PNG blob (3× for sharpness, on a soft backdrop so the rounded corners show). */
export async function renderSlipImage(data: SlipData, accent: SlipAccent = "green", sample = false): Promise<Blob> {
  await document.fonts.ready;
  const color = SLIP_ACCENTS.find((item) => item.key === accent)?.color ?? SLIP_ACCENTS[0].color;
  const family = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";

  // Pass 1 measures the height; pass 2 draws on a canvas of exactly that size.
  const probe = document.createElement("canvas");
  probe.width = 10;
  probe.height = 10;
  const probeCtx = probe.getContext("2d");
  if (!probeCtx) throw new Error("canvas_unavailable");
  const height = draw({ c: probeCtx, family }, data, color, sample, 0);

  const canvas = document.createElement("canvas");
  canvas.width = (CARD_WIDTH + MARGIN * 2) * SCALE;
  canvas.height = (height + MARGIN * 2) * SCALE;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("canvas_unavailable");
  c.scale(SCALE, SCALE);

  c.fillStyle = BACKDROP;
  c.fillRect(0, 0, canvas.width, canvas.height);

  // The card: soft shadow, then clip everything to its rounded shape.
  c.save();
  c.shadowColor = "rgba(15,17,23,0.18)";
  c.shadowBlur = 24;
  c.shadowOffsetY = 10;
  roundRect(c, MARGIN, MARGIN, CARD_WIDTH, height, RADIUS);
  c.fillStyle = PAPER;
  c.fill();
  c.restore();

  c.save();
  roundRect(c, MARGIN, MARGIN, CARD_WIDTH, height, RADIUS);
  c.clip();
  c.translate(0, MARGIN);
  draw({ c, family }, data, color, sample, 0);
  if (sample) {
    c.save();
    c.translate(MARGIN + CARD_WIDTH / 2, height / 2);
    c.rotate((-24 * Math.PI) / 180);
    c.globalAlpha = 0.06;
    c.fillStyle = INK;
    c.textAlign = "center";
    c.textBaseline = "middle";
    font({ c, family }, 700, 64);
    c.fillText("ตัวอย่าง", 0, 0);
    c.restore();
  }
  c.restore();

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("png_failed"))), "image/png"),
  );
}
