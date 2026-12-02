// Central place for environment configuration.
// On Vercel these come from Project → Settings → Environment Variables.
// Locally they come from .env (loaded by scripts/dev.mjs).

const env = (k, d = '') => (process.env[k] ?? d).toString().trim();

export const config = {
  get storage() { return env('STORAGE_DRIVER', 'cloudinary').toLowerCase(); }, // 'cloudinary' | 'local'
  cloudinary: {
    get cloudName() { return env('CLOUDINARY_CLOUD_NAME'); },
    get apiKey() { return env('CLOUDINARY_API_KEY'); },
    get apiSecret() { return env('CLOUDINARY_API_SECRET'); },
    get folder() { return env('CLOUDINARY_FOLDER', 'sbs-blog').replace(/^\/+|\/+$/g, ''); },
  },
  admin: {
    get username() { return env('ADMIN_USERNAME'); },
    get password() { return env('ADMIN_PASSWORD'); },
    get sessionSecret() { return env('SESSION_SECRET'); },
    get sessionDays() { return Number(env('SESSION_DAYS', '7')) || 7; },
  },
  get publicSiteUrl() { return env('PUBLIC_SITE_URL', 'https://shreebuildingsolutions.in').replace(/\/+$/, ''); },
  // Comma-separated list of origins allowed to read the public blog API from a browser.
  get allowedOrigins() {
    return env('ALLOWED_ORIGINS', 'https://shreebuildingsolutions.in,https://www.shreebuildingsolutions.in,http://localhost:3000')
      .split(',').map((s) => s.trim()).filter(Boolean);
  },
  get isProd() { return env('VERCEL_ENV') === 'production' || env('NODE_ENV') === 'production'; },
};

export function missingConfig() {
  const miss = [];
  if (!config.admin.username) miss.push('ADMIN_USERNAME');
  if (!config.admin.password) miss.push('ADMIN_PASSWORD');
  if (!config.admin.sessionSecret || config.admin.sessionSecret.length < 32) miss.push('SESSION_SECRET (min 32 chars)');
  if (config.storage === 'cloudinary') {
    if (!config.cloudinary.cloudName) miss.push('CLOUDINARY_CLOUD_NAME');
    if (!config.cloudinary.apiKey) miss.push('CLOUDINARY_API_KEY');
    if (!config.cloudinary.apiSecret) miss.push('CLOUDINARY_API_SECRET');
  }
  return miss;
}
