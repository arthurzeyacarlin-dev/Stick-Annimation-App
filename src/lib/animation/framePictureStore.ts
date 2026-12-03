import { copyRasterReferenceSize } from "./compactRasterBitmap.ts";
import { copyBitmapPaintCoverage } from "./unifiedRasterPaintCoverageV1.ts";

// (Nov 14, light memory) A frame picture is a raw bitmap of 4-7 MB. Every version of a long AI animation that is no
// longer on the canvas was still kept whole by the undo steps, by the project as it was opened and by the last save
// (measured: 965 pictures = 4.6 GB for an animation of 258). A picture that is NOT on the canvas is kept PACKED here:
// lossless (see packPixelWords; packing and unpacking take 1-15 ms each). The picture object itself stays where it is - only its pixel memory is let go - so everything that just
// holds or compares pictures is untouched. Whoever needs the pixels asks this file and gets the exact same bytes.
// ONLY for pictures that are never changed in place (compact frame pictures: an edit replaces them).

type PackedPixels = { bands: Uint8Array[]; byteLength: number };
type PixelPicture = { width: number; height: number; data: Uint8ClampedArray };

// Several picture objects can share one pixel buffer (the project as opened and the editor's frame), so the packed
// pixels are remembered for the BUFFER. A buffer whose memory was let go is still the same object for all of them.
// (The tables live on the page itself, not in this file: in development this file can be loaded again while a project is
// open, and the packed pixels of its pictures must not be forgotten with the old copy of the file.)
type Tables = {
  packedOf: WeakMap<ArrayBufferLike, PackedPixels>; sameAs: WeakMap<ArrayBufferLike, ArrayBufferLike>;
  leftRaw: WeakSet<ArrayBufferLike>; sharedPacked: Map<string, WeakRef<Uint8Array>>; pruneAt: number;
  counts: { packedCount: number; packedBytes: number; freedBytes: number; sharedCount: number };
};
const tables = ((globalThis as { __diamondFramePictureBands?: Tables }).__diamondFramePictureBands ??= {
  packedOf: new WeakMap(), sameAs: new WeakMap(), leftRaw: new WeakSet(), sharedPacked: new Map(), pruneAt: 20000,
  counts: { packedCount: 0, packedBytes: 0, freedBytes: 0, sharedCount: 0 },
});
const packedOf = tables.packedOf;
// Pictures known to hold the same pixels (a copy and what it was copied from): comparing them reads nothing.
const sameAs = tables.sameAs;
// The same picture is often kept more than once (a version put on the canvas again), and a hand edit changes only a small
// part of every picture. A picture is packed in BANDS, and equal bands are held ONCE: an edit costs only the bands it
// touched. Found by a quick fingerprint, then checked byte for byte.
const BAND_PIXELS = 1 << 16;
const sharedPacked = tables.sharedPacked;
const fingerprint = (bytes: Uint8Array, pixels: number) => {
  let a = 0x811c9dc5, b = bytes.length;
  for (let index = 0; index < bytes.length; index += 1) { a = Math.imul(a ^ bytes[index], 0x01000193); b = (b + (a >>> 7) + bytes[index]) | 0; }
  return `${pixels}:${bytes.length}:${a >>> 0}:${b >>> 0}`;
};
const sameBytes = (left: Uint8Array, right: Uint8Array) => {
  if (left === right) return true;
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index += 1) if (left[index] !== right[index]) return false;
  return true;
};
const shareBand = (bytes: Uint8Array, pixels: number): { bytes: Uint8Array; shared: boolean } => {
  const key = fingerprint(bytes, pixels);
  const held = sharedPacked.get(key)?.deref();
  if (held && sameBytes(held, bytes)) return { bytes: held, shared: true };
  sharedPacked.set(key, new WeakRef(bytes));
  if (sharedPacked.size > tables.pruneAt) {
    for (const [k, ref] of sharedPacked) if (!ref.deref()) sharedPacked.delete(k);
    tables.pruneAt = Math.max(20000, sharedPacked.size * 2);
  }
  return { bytes, shared: false };
};

// Buffers that were looked at and left as they are (they would hardly get smaller): not tried again.
const leftRaw = tables.leftRaw;
const counts = tables.counts;

// (Dec 3) HOW PIXELS ARE PACKED. Until now only runs of one colour were written shorter. That is fine for a figure on white
// paper, but a coloured scene hardly got smaller and stayed raw: 1.7 GB for 208 pictures, and as much again with every edit.
// Now each pixel is written as the shortest of: the pixel before it again (a run) / one of the last colours / a small step
// from the pixel before it (1 or 2 bytes) / the colour itself. The same idea as the QOI picture format. Measured: white paper
// to 2-6 %, coloured scenes to 19-26 %. The first byte says which:
//   0..63 a recent colour | 64..127 tiny step | 128..191 step, 1 more byte | 192..251 run of 1..60 | 253 longer run, 2 more
//   bytes | 254 colour, same alpha, 3 more | 255 colour with alpha, 4 more
const slotOf = (pixel: number) => Math.imul(pixel, 0x9e3779b1) >>> 26;
const FIRST = 0xff000000;

export const packPixelWords = (words: Uint32Array): Uint8Array => {
  const total = words.length, out = new Uint8Array(total * 5), recentColours = new Uint32Array(64);
  let o = 0, i = 0, last = FIRST;
  while (i < total) {
    const pixel = words[i];
    if (pixel === last) {
      let run = 1;
      while (run < 65535 && i + run < total && words[i + run] === last) run += 1;
      if (run <= 60) out[o++] = 191 + run;
      else { out[o++] = 253; out[o++] = run & 255; out[o++] = run >> 8; }
      i += run;
      continue;
    }
    const slot = slotOf(pixel);
    i += 1;
    if (recentColours[slot] === pixel) { out[o++] = slot; last = pixel; continue; }
    recentColours[slot] = pixel;
    if (pixel >>> 24 === last >>> 24) {
      const r = ((pixel & 255) - (last & 255)) << 24 >> 24, g = ((pixel >>> 8 & 255) - (last >>> 8 & 255)) << 24 >> 24, b = ((pixel >>> 16 & 255) - (last >>> 16 & 255)) << 24 >> 24;
      last = pixel;
      if (r >= -2 && r <= 1 && g >= -2 && g <= 1 && b >= -2 && b <= 1) { out[o++] = 64 | (r + 2) << 4 | (g + 2) << 2 | (b + 2); continue; }
      const rg = r - g, bg = b - g;
      if (g >= -32 && g <= 31 && rg >= -8 && rg <= 7 && bg >= -8 && bg <= 7) { out[o++] = 128 | (g + 32); out[o++] = (rg + 8) << 4 | (bg + 8); continue; }
      out[o++] = 254; out[o++] = pixel; out[o++] = pixel >>> 8; out[o++] = pixel >>> 16;
      continue;
    }
    last = pixel;
    out[o++] = 255; out[o++] = pixel; out[o++] = pixel >>> 8; out[o++] = pixel >>> 16; out[o++] = pixel >>> 24;
  }
  return out.slice(0, o);
};

export const unpackPixelWords = (packed: Uint8Array, total: number, into?: Uint32Array): Uint32Array => {
  const out = into ?? new Uint32Array(total), recentColours = new Uint32Array(64);
  let o = 0, i = 0, pixel = FIRST;
  while (o < packed.length) {
    const code = packed[o++];
    if (code >= 192 && code < 254) {
      let run = code - 191;
      if (code === 253) { run = packed[o] | packed[o + 1] << 8; o += 2; }
      out.fill(pixel, i, i + run);
      i += run;
      continue;
    }
    if (code < 64) pixel = recentColours[code];
    else {
      if (code < 128) pixel = (pixel & FIRST | ((pixel & 255) + (code >> 4 & 3) - 2 & 255) | ((pixel >>> 8 & 255) + (code >> 2 & 3) - 2 & 255) << 8 | ((pixel >>> 16 & 255) + (code & 3) - 2 & 255) << 16) >>> 0;
      else if (code < 192) {
        const g = (code & 63) - 32, more = packed[o++];
        pixel = (pixel & FIRST | ((pixel & 255) + g + (more >> 4) - 8 & 255) | ((pixel >>> 8 & 255) + g & 255) << 8 | ((pixel >>> 16 & 255) + g + (more & 15) - 8 & 255) << 16) >>> 0;
      } else {
        const alpha = code === 255 ? packed[o + 3] << 24 : pixel & FIRST;
        pixel = (alpha | packed[o] | packed[o + 1] << 8 | packed[o + 2] << 16) >>> 0;
        o += code === 255 ? 4 : 3;
      }
      recentColours[slotOf(pixel)] = pixel;
    }
    out[i++] = pixel;
  }
  if (i !== total) throw new Error("frame_picture_unpack_failed");
  return out;
};

export const isPixelDataPacked = (data: { buffer: ArrayBufferLike } | null | undefined): boolean =>
  Boolean(data && packedOf.has(data.buffer));

// true = there is nothing (more) to do for this data: it is packed, or it was looked at and is better left as it is.
export const isPixelDataSettled = (data: { buffer: ArrayBufferLike }): boolean => packedOf.has(data.buffer) || leftRaw.has(data.buffer);

export const isFramePicturePacked = (picture: { data: { buffer?: ArrayBufferLike } } | null | undefined): boolean =>
  Boolean(picture && picture.data.buffer && packedOf.has(picture.data.buffer));

// (Dec 3) The memory of a buffer is given back AT ONCE. Moving it whole to a buffer nobody holds frees it only at the browser's next
// clean-up: while 208 coloured pictures were put on the canvas in one go that piled up to 7-9 GB. Moving 0 bytes frees all of it now.
type Movable = ArrayBuffer & { transfer?: (newLength?: number) => ArrayBuffer };
const canLetGo = (buffer: ArrayBuffer) => typeof (buffer as Movable).transfer === "function";
const letBufferGo = (buffer: ArrayBuffer) => { (buffer as Movable).transfer?.(0); };
/** A working copy nobody needs any more. NEVER a picture that is kept anywhere: its pixels are gone after this. */
export const letPixelsGo = (data: Uint8ClampedArray): void => {
  const buffer = data.buffer;
  if (buffer instanceof ArrayBuffer && buffer.byteLength > 65536 && !packedOf.has(buffer)) letBufferGo(buffer);
};

// Packs the pixels and lets their memory go. Returns the bytes freed (0 = left as it was: too small to matter, a
// picture whose array is only a part of its buffer, or a browser that cannot let a buffer go).
export const packPixelData = (data: Uint8ClampedArray): number => {
  const buffer = data.buffer;
  if (packedOf.has(buffer) || leftRaw.has(buffer)) return 0;
  if (!(buffer instanceof ArrayBuffer) || !canLetGo(buffer) ||
    data.byteOffset !== 0 || data.byteLength !== buffer.byteLength || buffer.byteLength < 65536 || buffer.byteLength % 4 !== 0) { leftRaw.add(buffer); return 0; }
  const byteLength = buffer.byteLength;
  const words = new Uint32Array(buffer, 0, byteLength >>> 2), made: Uint8Array[] = [];
  let packedLength = 0;
  for (let at = 0; at < words.length; at += BAND_PIXELS) {
    const band = packPixelWords(words.subarray(at, at + BAND_PIXELS));
    packedLength += band.length;
    if (packedLength * 2 > byteLength) { leftRaw.add(buffer); return 0; }   // (hardly smaller: not worth an unpack later)
    made.push(band);
  }
  let added = 0;
  const bands = made.map((band, k) => {
    const { bytes, shared } = shareBand(band, Math.min(BAND_PIXELS, words.length - k * BAND_PIXELS));
    if (!shared) added += bytes.length;
    return bytes;
  });
  packedOf.set(buffer, { bands, byteLength });
  letBufferGo(buffer);   // (`buffer` stays as the key)
  counts.packedCount += 1; counts.freedBytes += byteLength; counts.packedBytes += added;
  if (!added) counts.sharedCount += 1;
  return byteLength - added;
};

const unpackedBytes = (buffer: ArrayBufferLike): Uint8ClampedArray | null => {
  const packed = packedOf.get(buffer);
  if (!packed) return null;
  const words = new Uint32Array(packed.byteLength >>> 2);
  packed.bands.forEach((band, k) => { const part = words.subarray(k * BAND_PIXELS, (k + 1) * BAND_PIXELS); unpackPixelWords(band, part.length, part); });
  return new Uint8ClampedArray(words.buffer);
};

// A few unpacked pictures are kept for a moment (the same picture is often asked for twice in a row).
const RECENT_LIMIT = 6;
const recent = new Map<ArrayBufferLike, Uint8ClampedArray>();
const recentBytes = (buffer: ArrayBufferLike): Uint8ClampedArray | null => {
  const held = recent.get(buffer);
  recent.delete(buffer);
  // (a stand-in that was itself put on a frame and packed later has let its pixels go: unpacked again)
  if (held && held.byteLength > 0) { recent.set(buffer, held); return held; }
  const bytes = unpackedBytes(buffer);
  if (!bytes) return null;
  recent.set(buffer, bytes);
  if (recent.size > RECENT_LIMIT) recent.delete(recent.keys().next().value as ArrayBufferLike);
  return bytes;
};

// How many bytes a picture's pixels are (a packed picture's own array reads as empty: its memory was let go).
export const pixelDataByteLength = (data: Uint8ClampedArray): number => packedOf.get(data.buffer)?.byteLength ?? data.byteLength;

// The pixels of a picture's data array, for READING: the array itself, or the unpacked bytes of a packed picture.
export const readablePixelData = (data: Uint8ClampedArray): Uint8ClampedArray => recentBytes(data.buffer) ?? data;

// A picture for READING (drawing, comparing, copying from): the picture itself, or a stand-in with the unpacked
// pixels of a packed picture (same size, same reference size, same brush history).
const standIns = new WeakMap<Uint8ClampedArray, ImageData>();
export const framePixels = <T extends ImageData>(picture: T): T => {
  const bytes = recentBytes(picture.data.buffer);
  if (!bytes) return picture;
  let standIn = standIns.get(bytes);
  if (!standIn || standIn.width !== picture.width || standIn.height !== picture.height) {
    standIn = copyRasterReferenceSize(picture, copyBitmapPaintCoverage(picture, new ImageData(bytes as ImageDataArray, picture.width, picture.height)));
    standIns.set(bytes, standIn);
    rememberSamePixels(standIn, picture);
  }
  return standIn as T;
};

// A NEW picture with the pixels of a packed one (its own memory; the packed one stays packed). null = not packed.
export const unpackedFramePictureCopy = (picture: PixelPicture): ImageData | null => {
  const bytes = unpackedBytes(picture.data.buffer);
  if (!bytes) return null;
  const copy = new ImageData(bytes as ImageDataArray, picture.width, picture.height);
  rememberSamePixels(copy, picture);
  return copy;
};

// `copy` was just made from `source` pixel for pixel (and neither is ever changed in place).
const rootOf = (buffer: ArrayBufferLike) => { let root = buffer; for (let next = sameAs.get(root); next; next = sameAs.get(root)) root = next; return root; };
export const rememberSamePixels = (copy: PixelPicture, source: PixelPicture) => {
  const root = rootOf(source.data.buffer);
  if (root !== copy.data.buffer) sameAs.set(copy.data.buffer, root);
};

// true / false when it is known without reading every pixel; null = the caller compares the pixels itself.
export const knownSamePixels = (left: PixelPicture, right: PixelPicture): boolean | null => {
  const a = left.data.buffer, b = right.data.buffer;
  if (a === b || rootOf(a) === rootOf(b)) return true;
  const pa = packedOf.get(a), pb = packedOf.get(b);
  if (!pa || !pb) return null;
  return pa.byteLength === pb.byteLength && pa.bands.every((band, k) => sameBytes(band, pb.bands[k]));
};

export const framePictureStoreStats = () => ({ ...counts });

// true = this picture's pixel memory is gone and nothing here can give it back. It cannot happen while the page runs
// normally; whoever is about to SAVE such a picture must stop instead of saving an empty frame over a drawing.
export const arePixelsLost = (picture: { width: number; height: number; data: { byteLength: number; buffer: ArrayBufferLike } }): boolean =>
  picture.width > 0 && picture.height > 0 && picture.data.byteLength === 0 && !packedOf.has(picture.data.buffer);
