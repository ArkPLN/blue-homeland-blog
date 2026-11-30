import { inflateSync } from 'node:zlib';

function readUInt32(buffer, offset) {
  return (
    (buffer[offset] * 2 ** 24 +
      buffer[offset + 1] * 2 ** 16 +
      buffer[offset + 2] * 2 ** 8 +
      buffer[offset + 3]) >>>
    0
  );
}

function bytesPerPixel(colorType) {
  if (colorType === 0) return 1;
  if (colorType === 2) return 3;
  if (colorType === 3) return 1;
  if (colorType === 4) return 2;
  if (colorType === 6) return 4;
  throw new Error(`不支持的 PNG 颜色类型: ${colorType}`);
}

/**
 * 最小 PNG 解码（8 位深，颜色类型 0/2/6；Chrome 截图输出满足该范围）。
 * 只用 node 内置 zlib，无第三方依赖。
 */
export function decodePng(buffer) {
  if (buffer.readUInt32BE(0) !== 0x89504e47) throw new Error('不是 PNG 文件');
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatParts = [];
  while (offset < buffer.length) {
    const length = readUInt32(buffer, offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = readUInt32(data, 0);
      height = readUInt32(data, 4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idatParts.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  if (bitDepth !== 8) throw new Error(`不支持的位深: ${bitDepth}`);
  const bpp = bytesPerPixel(colorType);
  const raw = inflateSync(Buffer.concat(idatParts));
  const stride = width * bpp;
  const pixels = Buffer.alloc(width * height * 4);
  let pos = 0;
  const prev = Buffer.alloc(stride);
  const current = Buffer.alloc(stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    if (pb <= pc) return b;
    return c;
  };
  for (let y = 0; y < height; y++) {
    const filter = raw[pos++];
    raw.copy(current, 0, pos, pos + stride);
    pos += stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? current[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      if (filter === 1) current[i] = (current[i] + a) & 0xff;
      else if (filter === 2) current[i] = (current[i] + b) & 0xff;
      else if (filter === 3) current[i] = (current[i] + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) current[i] = (current[i] + paeth(a, b, c)) & 0xff;
    }
    for (let x = 0; x < width; x++) {
      const src = y * stride + x * bpp;
      const dst = (y * width + x) * 4;
      if (colorType === 6) {
        pixels[dst] = current[src];
        pixels[dst + 1] = current[src + 1];
        pixels[dst + 2] = current[src + 2];
        pixels[dst + 3] = current[src + 3];
      } else if (colorType === 2) {
        pixels[dst] = current[src];
        pixels[dst + 1] = current[src + 1];
        pixels[dst + 2] = current[src + 2];
        pixels[dst + 3] = 255;
      } else {
        const gray = current[src];
        pixels[dst] = gray;
        pixels[dst + 1] = gray;
        pixels[dst + 2] = gray;
        pixels[dst + 3] = 255;
      }
    }
    prev.set(current);
  }
  return { width, height, pixels };
}

/**
 * 像素级对比：单通道差值容差内视为一致，返回差异比例。
 */
export function mismatchRatio(a, b, tolerance = 12) {
  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(`尺寸不一致: ${a.width}x${a.height} vs ${b.width}x${b.height}`);
  }
  let diffPixels = 0;
  for (let i = 0; i < a.pixels.length; i++) {
    if (Math.abs(a.pixels[i] - b.pixels[i]) > tolerance) {
      diffPixels++;
      i += 3 - (i % 4);
    }
  }
  return diffPixels / (a.width * a.height);
}
