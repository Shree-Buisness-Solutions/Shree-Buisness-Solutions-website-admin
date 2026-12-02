// Storage driver: Cloudinary in production, local files for offline development.
// STORAGE_DRIVER=local keeps posts in ./.data and images in ./.data/uploads
// (served by scripts/dev.mjs). Vercel's filesystem is read-only, so production must use Cloudinary.
import { config } from './config.js';
import * as cld from './cloudinary.js';

const isLocal = () => config.storage === 'local';

async function local() {
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  const dir = path.resolve(process.cwd(), '.data');
  await fs.mkdir(path.join(dir, 'data'), { recursive: true });
  const file = (key) => path.join(dir, 'data', key.replace(/[^a-z0-9/_-]/gi, '_') + '.json');
  return {
    async readRawJson(key) { try { return JSON.parse(await fs.readFile(file(key), 'utf8')); } catch { return null; } },
    async writeRawJson(key, obj) { await fs.mkdir(path.dirname(file(key)), { recursive: true }); await fs.writeFile(file(key), JSON.stringify(obj, null, 2)); },
    async deleteRaw(key) { await fs.rm(file(key), { force: true }); },
    async deleteImage(publicId) { if (publicId) await fs.rm(path.join(dir, 'uploads', path.basename(publicId)), { force: true }); },
    imageUploadParams() { return { mode: 'local', url: '/api/upload-local', fields: {} }; },
  };
}

export async function store() {
  return isLocal() ? local() : cld;
}
