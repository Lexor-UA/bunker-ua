import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function getDataRootDir(): string {
  const explicitDir =
    process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH;
  const isServerlessRuntime = Boolean(
    !explicitDir &&
      (process.env.NETLIFY ||
        process.env.AWS_LAMBDA_FUNCTION_NAME ||
        process.env.LAMBDA_TASK_ROOT)
  );
  const preferred = explicitDir
    ? explicitDir
    : isServerlessRuntime
      ? path.join(os.tmpdir(), 'bunker-ua-v2')
      : path.join(process.cwd(), 'data');
  try {
    if (!fs.existsSync(preferred)) {
      fs.mkdirSync(preferred, { recursive: true });
    }
    return preferred;
  } catch {
    const fallback = path.join(os.tmpdir(), 'bunker-ua-v2');
    if (!fs.existsSync(fallback)) {
      fs.mkdirSync(fallback, { recursive: true });
    }
    return fallback;
  }
}

export interface SavedMediaResult {
  publicUrl: string;
  sha256: string;
  mimeType: string;
  byteLength: number;
  base64Clean: string;
}

/**
 * Decodes a data URL or raw base64 image, computes cryptographic SHA-256 fingerprint
 * (for anti-reuse verification across matches), and stores binary file on persistent disk
 * (/data/uploads/...) instead of bloating SQLite rows!
 */
export function saveUploadedImage(
  inputDataUrlOrBase64: string,
  category: 'matches' | 'avatars' = 'matches'
): SavedMediaResult {
  const trimmed = inputDataUrlOrBase64.trim();
  // Already a stored media URL path
  if (trimmed.startsWith('/api/media/') || trimmed.startsWith('http')) {
    return {
      publicUrl: trimmed,
      sha256: crypto.createHash('sha256').update(trimmed).digest('hex'),
      mimeType: 'image/webp',
      byteLength: 0,
      base64Clean: '',
    };
  }

  let mimeType = 'image/jpeg';
  let base64Clean = trimmed;

  const dataUrlMatch = trimmed.match(
    /^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/
  );
  if (dataUrlMatch) {
    mimeType = dataUrlMatch[1].toLowerCase();
    base64Clean = dataUrlMatch[2].replace(/\s+/g, '');
  } else {
    base64Clean = trimmed.replace(/\s+/g, '');
  }

  const buffer = Buffer.from(base64Clean, 'base64');
  if (buffer.byteLength < 64) {
    throw new Error('Завантажений файл зображення пошкоджений або порожній.');
  }
  if (buffer.byteLength > 8 * 1024 * 1024) {
    throw new Error('Максимальний розмір скріншоту — 8 МБ.');
  }

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const ext =
    mimeType === 'image/webp'
      ? 'webp'
      : mimeType === 'image/png'
        ? 'png'
        : 'jpg';

  const now = new Date();
  const ym = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const relDir = path.join('uploads', category, ym);
  const absDir = path.join(getDataRootDir(), relDir);
  fs.mkdirSync(absDir, { recursive: true });

  const fileName = `${sha256.slice(0, 24)}.${ext}`;
  const absFile = path.join(absDir, fileName);
  if (!fs.existsSync(absFile)) {
    fs.writeFileSync(absFile, buffer);
  }

  return {
    publicUrl: `/api/media/${category}/${ym}/${fileName}`,
    sha256,
    mimeType,
    byteLength: buffer.byteLength,
    base64Clean,
  };
}

export function resolveMediaFileOnDisk(segments: string[]): {
  absPath: string;
  mimeType: string;
} | null {
  if (segments.length < 2 || segments.length > 4) return null;
  for (const seg of segments) {
    if (!seg || seg.includes('..') || seg.includes('/') || seg.includes('\\')) {
      return null;
    }
  }
  const absPath = path.join(getDataRootDir(), 'uploads', ...segments);
  if (!fs.existsSync(absPath)) return null;
  const ext = path.extname(absPath).toLowerCase();
  const mimeType =
    ext === '.webp'
      ? 'image/webp'
      : ext === '.png'
        ? 'image/png'
        : 'image/jpeg';
  return { absPath, mimeType };
}
