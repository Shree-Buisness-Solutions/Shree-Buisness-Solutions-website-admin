// Minimal Cloudinary client using the REST API directly (no SDK needed).
// Docs: https://cloudinary.com/documentation/image_upload_api_reference
import { createHash } from 'node:crypto';
import { config } from './config.js';

const c = () => config.cloudinary;
const base = () => `https://api.cloudinary.com/v1_1/${c().cloudName}`;
const basicAuth = () => 'Basic ' + Buffer.from(`${c().apiKey}:${c().apiSecret}`).toString('base64');

// Cloudinary signature: sha1 of the sorted "key=value&..." params + api_secret.
export function signParams(params) {
  const str = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== '' && !['file', 'api_key', 'resource_type', 'cloud_name'].includes(k))
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return createHash('sha1').update(str + c().apiSecret).digest('hex');
}

async function signedPost(path, params) {
  const timestamp = Math.floor(Date.now() / 1000);
  const all = { ...params, timestamp };
  const body = new FormData();
  for (const [k, v] of Object.entries(all)) body.append(k, String(v));
  body.append('api_key', c().apiKey);
  body.append('signature', signParams(all));
  const res = await fetch(`${base()}${path}`, { method: 'POST', body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error('Cloudinary: ' + (data.error?.message || res.status)), { status: 502 });
  return data;
}

const rawId = (key) => `${c().folder}/data/${key}.json`;

export async function readRawJson(key) {
  // Admin API gives us the latest version, so we never read a stale CDN copy.
  const res = await fetch(`${base()}/resources/raw/upload/${encodeURI(rawId(key))}`, { headers: { Authorization: basicAuth() } });
  if (res.status === 404) return null;
  if (!res.ok) throw Object.assign(new Error('Cloudinary read failed: ' + res.status), { status: 502 });
  const meta = await res.json();
  const file = await fetch(meta.secure_url, { cache: 'no-store' });
  if (!file.ok) throw Object.assign(new Error('Cloudinary file fetch failed: ' + file.status), { status: 502 });
  return file.json();
}

export async function writeRawJson(key, obj) {
  const b64 = Buffer.from(JSON.stringify(obj)).toString('base64');
  return signedPost('/raw/upload', {
    file: `data:application/json;base64,${b64}`,
    public_id: rawId(key),
    overwrite: 'true',
    invalidate: 'true',
  });
}

export async function deleteRaw(key) {
  return signedPost('/raw/destroy', { public_id: rawId(key), invalidate: 'true' }).catch(() => null);
}

export async function deleteImage(publicId) {
  if (!publicId) return null;
  return signedPost('/image/destroy', { public_id: publicId, invalidate: 'true' }).catch(() => null);
}

// Parameters the browser needs to upload an image straight to Cloudinary (signed).
export function imageUploadParams() {
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { folder: `${c().folder}/images`, timestamp };
  return {
    mode: 'cloudinary',
    url: `${base()}/image/upload`,
    fields: { ...params, api_key: c().apiKey, signature: signParams(params) },
  };
}
