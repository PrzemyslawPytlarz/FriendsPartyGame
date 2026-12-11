/**
 * Zero-dependency offline ISO/IEC 18004 QR Code SVG generator (Byte mode, ECC Level L, Versions 1-6).
 * Supports URLs up to 134 UTF-8 bytes so Host Lobby displays scannable QR codes with zero external APIs.
 */

interface QrVersionSpec {
  version: number;
  size: number;
  blocks: number;
  dataPerBlock: number;
  ecPerBlock: number;
  alignCenters: number[];
}

const VERSION_SPECS: QrVersionSpec[] = [
  { version: 1, size: 21, blocks: 1, dataPerBlock: 19, ecPerBlock: 7, alignCenters: [] },
  { version: 2, size: 25, blocks: 1, dataPerBlock: 34, ecPerBlock: 10, alignCenters: [6, 18] },
  { version: 3, size: 29, blocks: 1, dataPerBlock: 55, ecPerBlock: 15, alignCenters: [6, 22] },
  { version: 4, size: 33, blocks: 1, dataPerBlock: 80, ecPerBlock: 20, alignCenters: [6, 26] },
  { version: 5, size: 37, blocks: 1, dataPerBlock: 108, ecPerBlock: 26, alignCenters: [6, 30] },
  { version: 6, size: 41, blocks: 2, dataPerBlock: 68, ecPerBlock: 18, alignCenters: [6, 34] },
];

// GF(256) lookup tables for QR primitive polynomial 0x11d (x^8 + x^4 + x^3 + x^2 + 1)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGeneratorPoly(ecLen);
  const res = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    for (let j = 0; j < ecLen - 1; j++) {
      res[j] = res[j + 1];
    }
    res[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return res;
}

function utf8Bytes(text: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text);
  }
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    out.push(text.charCodeAt(i) & 0xff);
  }
  return new Uint8Array(out);
}

function computeFormatBits(mask: number): number {
  // ECC Level L = 01 (binary) -> 5-bit data = (0b01 << 3) | mask
  const data = (0b01 << 3) | (mask & 0x7);
  let rem = data << 10;
  const gen = 0x537;
  for (let bit = 14; bit >= 10; bit--) {
    if (rem & (1 << bit)) {
      rem ^= gen << (bit - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function maskPredicate(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

export function generateQrMatrix(text: string): boolean[][] {
  const bytes = utf8Bytes(text);
  const spec =
    VERSION_SPECS.find((v) => v.blocks * v.dataPerBlock - 2 >= bytes.length) ??
    VERSION_SPECS[VERSION_SPECS.length - 1];

  const totalDataBytes = spec.blocks * spec.dataPerBlock;
  const maxPayload = Math.min(bytes.length, totalDataBytes - 2);

  // Build bit buffer: 4-bit mode (0100 = Byte), 8-bit length, payload, terminator, pad
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };
  pushBits(0b0100, 4);
  pushBits(maxPayload, 8);
  for (let i = 0; i < maxPayload; i++) {
    pushBits(bytes[i], 8);
  }
  const totalBits = totalDataBytes * 8;
  const termLen = Math.min(4, totalBits - bits.length);
  pushBits(0, termLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCodewords = new Uint8Array(totalDataBytes);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    dataCodewords[byteIdx++] = b;
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (byteIdx < totalDataBytes) {
    dataCodewords[byteIdx++] = padBytes[padIdx++ % 2];
  }

  // Split into blocks & compute RS EC codewords, then interleave
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  for (let b = 0; b < spec.blocks; b++) {
    const start = b * spec.dataPerBlock;
    const slice = dataCodewords.slice(start, start + spec.dataPerBlock);
    dataBlocks.push(slice);
    ecBlocks.push(rsRemainder(slice, spec.ecPerBlock));
  }

  const finalCodewords: number[] = [];
  for (let i = 0; i < spec.dataPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) finalCodewords.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) finalCodewords.push(ecBlocks[b][i]);
  }

  const size = spec.size;
  const isFunc: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const baseModules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    isFunc[r][c] = true;
    baseModules[r][c] = dark;
  };

  // Finder patterns + separators
  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(r, c, inOuter && (isBorder || inCore));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns (Versions 2-6)
  for (const rCenter of spec.alignCenters) {
    for (const cCenter of spec.alignCenters) {
      // Skip corners occupied by finder patterns
      if (
        (rCenter < 9 && cCenter < 9) ||
        (rCenter < 9 && cCenter > size - 10) ||
        (rCenter > size - 10 && cCenter < 9)
      ) {
        continue;
      }
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(rCenter + dr, cCenter + dc, dist !== 1);
        }
      }
    }
  }

  // Reserve format info areas & dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, false);
    setFunc(size - 1 - i, 8, false);
  }
  setFunc(size - 8, 8, true);

  // Place data bits in upward/downward 2-column zig-zag
  const allBits: number[] = [];
  for (const cw of finalCodewords) {
    for (let i = 7; i >= 0; i--) allBits.push((cw >> i) & 1);
  }

  let bitPtr = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (!isFunc[r][c]) {
          baseModules[r][c] = bitPtr < allBits.length ? allBits[bitPtr++] === 1 : false;
        }
      }
    }
    upward = !upward;
  }

  // Evaluate all 8 masks and pick the lowest penalty score
  let bestMatrix = baseModules;
  let bestPenalty = Infinity;

  for (let mask = 0; mask < 8; mask++) {
    const mat: boolean[][] = baseModules.map((row, r) =>
      row.map((val, c) => (isFunc[r][c] ? val : maskPredicate(mask, r, c) ? !val : val))
    );

    // Stamp format bits for this mask
    const fmt = computeFormatBits(mask);
    const fmtBit = (i: number) => ((fmt >> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) mat[8][i] = fmtBit(14 - i);
    mat[8][7] = fmtBit(8);
    mat[8][8] = fmtBit(7);
    mat[7][8] = fmtBit(6);
    for (let i = 0; i <= 5; i++) mat[5 - i][8] = fmtBit(5 - i);
    for (let i = 0; i <= 7; i++) mat[8][size - 1 - i] = fmtBit(i);
    for (let i = 0; i <= 6; i++) mat[size - 1 - i][8] = fmtBit(14 - i);
    mat[size - 8][8] = true;

    const penalty = evaluatePenalty(mat);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMatrix = mat;
    }
  }

  return bestMatrix;
}

function evaluatePenalty(mat: boolean[][]): number {
  const n = mat.length;
  let score = 0;

  // Rule 1: runs of 5+ identical modules in rows & cols
  for (let r = 0; r < n; r++) {
    let runLen = 1;
    for (let c = 1; c < n; c++) {
      if (mat[r][c] === mat[r][c - 1]) {
        runLen++;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }
  for (let c = 0; c < n; c++) {
    let runLen = 1;
    for (let r = 1; r < n; r++) {
      if (mat[r][c] === mat[r - 1][c]) {
        runLen++;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks of same color
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = mat[r][c];
      if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) {
        score += 3;
      }
    }
  }

  // Rule 4: dark ratio balance
  let dark = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (mat[r][c]) dark++;
    }
  }
  const pct = (dark * 100) / (n * n);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

export function renderQrCodeSvg(
  text: string,
  pixelSize = 148,
  darkColor = '#171a2b',
  lightColor = '#ffffff'
): string {
  const mat = generateQrMatrix(text);
  const n = mat.length;
  const quiet = 3;
  const total = n + quiet * 2;
  let path = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (mat[r][c]) {
        path += `M${c + quiet},${r + quiet}h1v1h-1z`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${pixelSize}" height="${pixelSize}" shape-rendering="crispEdges" role="img" aria-label="Room QR Code"><rect width="${total}" height="${total}" fill="${lightColor}"/><path d="${path}" fill="${darkColor}"/></svg>`;
}
