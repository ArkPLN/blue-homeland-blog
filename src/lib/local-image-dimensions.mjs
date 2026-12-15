import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { imageSize } from 'image-size';

const DEFAULT_BASE_DIR = fileURLToPath(new URL('../../public/images', import.meta.url));

export function resolvePublicImagePath(rest, baseDir = DEFAULT_BASE_DIR) {
  if (!rest || typeof rest !== 'string') return null;
  const normalized = rest.replace(/^[\\/]+/, '');
  if (!normalized) return null;
  const resolvedBase = path.resolve(baseDir);
  const target = path.resolve(resolvedBase, normalized);
  if (target !== resolvedBase && !target.startsWith(`${resolvedBase}${path.sep}`)) {
    return null;
  }
  return target;
}

export function readLocalImageDimensions(rest, baseDir = DEFAULT_BASE_DIR) {
  const filePath = resolvePublicImagePath(rest, baseDir);
  if (!filePath) return null;
  try {
    if (!fs.statSync(filePath).isFile()) return null;
    const buffer = fs.readFileSync(filePath);
    const result = imageSize(buffer);
    if (
      typeof result?.width === 'number' &&
      result.width > 0 &&
      typeof result?.height === 'number' &&
      result.height > 0
    ) {
      return { width: result.width, height: result.height };
    }
    return null;
  } catch {
    return null;
  }
}
