// (Dec 13, Arthur: "I want to be able to drop on screenshots. Make sure we're consistent with colors and shapes") a screenshot he
// pastes, drops or picks for the AI: made small enough for the book's picture limits (the same as his drawing), on white, in the browser.
import type { V1CanvasLimits, V1CanvasPicture } from "@/src/lib/ai/v1Animator/v1AnimatorContract";

export async function screenshotPicture(file: Blob, limits: V1CanvasLimits): Promise<{ picture: V1CanvasPicture; preview: string } | null> {
  if (!file.type.startsWith("image/")) return null;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const scale = Math.min(1, limits.maxPx / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d"); if (!g) return null;
    g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
    for (let q = limits.quality; q >= 0.3; q -= 0.12) {
      const dataUrl = c.toDataURL(limits.mediaType, q), data = dataUrl.slice(dataUrl.indexOf(",") + 1);
      if (Math.floor((data.length * 3) / 4) <= limits.maxBytes) return { picture: { mediaType: limits.mediaType, data, width: w, height: h }, preview: dataUrl };
    }
    return null;
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}

// (Dec 14, Arthur: "I want to be able to post more than one screenshot") up to 4 pictures go to the AI as ONE picture: side by side
// (2) or 2 by 2 (3-4), each numbered 1-4 in its corner, inside the same picture limits. The server and the AI's picture rules stay the same.
export const MAX_SHOTS = 4;
export async function screenshotsPicture(files: Blob[], limits: V1CanvasLimits): Promise<V1CanvasPicture | null> {
  const list = files.slice(0, MAX_SHOTS);
  if (list.length === 1) return (await screenshotPicture(list[0], limits))?.picture ?? null;
  if (!list.length) return null;
  const urls = list.map((f) => URL.createObjectURL(f));
  try {
    const imgs = await Promise.all(urls.map((url) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; })));
    const cols = 2, rows = imgs.length > 2 ? 2 : 1, gap = 8;
    const cell = Math.floor((limits.maxPx - gap * (cols - 1)) / cols);
    const cellH = rows === 1 ? Math.min(cell, Math.max(...imgs.map((img) => Math.round(img.naturalHeight * Math.min(1, cell / img.naturalWidth, cell / img.naturalHeight))))) : cell;
    const w = cols * cell + gap * (cols - 1), h = rows * cellH + gap * (rows - 1);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d"); if (!g) return null;
    g.fillStyle = "#9a9aa2"; g.fillRect(0, 0, w, h);
    imgs.forEach((img, n) => {
      const x0 = (n % cols) * (cell + gap), y0 = Math.floor(n / cols) * (cellH + gap);
      g.fillStyle = "#fff"; g.fillRect(x0, y0, cell, cellH);
      const s = Math.min(cell / img.naturalWidth, cellH / img.naturalHeight, 1);
      const iw = Math.round(img.naturalWidth * s), ih = Math.round(img.naturalHeight * s);
      g.drawImage(img, x0 + Math.floor((cell - iw) / 2), y0 + Math.floor((cellH - ih) / 2), iw, ih);
      g.fillStyle = "#111"; g.fillRect(x0, y0, 26, 26); g.fillStyle = "#fff"; g.font = "bold 16px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n + 1), x0 + 13, y0 + 14);
    });
    for (let q = limits.quality; q >= 0.3; q -= 0.12) {
      const dataUrl = c.toDataURL(limits.mediaType, q), data = dataUrl.slice(dataUrl.indexOf(",") + 1);
      if (Math.floor((data.length * 3) / 4) <= limits.maxBytes) return { mediaType: limits.mediaType, data, width: w, height: h };
    }
    return null;
  } catch { return null; } finally { urls.forEach((url) => URL.revokeObjectURL(url)); }
}
