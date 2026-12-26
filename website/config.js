function loadEnv() {
  const env = {};
  try {
    const raw = open('./.env');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      env[key] = val;
    }
  } catch (_) {
    // .env is optional
  }
  return env;
}

const dotEnv = loadEnv();

function getEnvValue(key, fallback) {
  if (__ENV[key] !== undefined && __ENV[key] !== '') return __ENV[key];
  if (dotEnv[key] !== undefined && dotEnv[key] !== '') return dotEnv[key];
  return fallback;
}

function parseIntEnv(key, fallback) {
  const raw = getEnvValue(key, undefined);
  if (raw === undefined) return fallback;
  const parsed = Number.parseInt(String(raw), 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function parseBoolEnv(key, fallback = false) {
  const raw = getEnvValue(key, undefined);
  if (raw === undefined) return fallback;
  return String(raw).trim().toLowerCase() === 'true';
}

export const WEB_URL = String(getEnvValue('WEB_URL', 'http://127.0.0.1:3000')).replace(/\/+$/, '');
export const API_URL = String(getEnvValue('API_URL', 'http://127.0.0.1:5180')).replace(/\/+$/, '');

// 100 Total VUs: 60 Public / 15 Cart / 10 Checkout (Orders) / 15 Login & Register
export const PUBLIC_VUS = parseIntEnv('PUBLIC_VUS', 60);
export const CART_VUS = parseIntEnv('CART_VUS', 15);
export const CHECKOUT_VUS = parseIntEnv('CHECKOUT_VUS', 10);
export const AUTH_VUS = parseIntEnv('AUTH_VUS', 15);
export const DRY_RUN_CHECKOUT = parseBoolEnv('DRY_RUN_CHECKOUT', false);
export const DEBUG = parseBoolEnv('DEBUG', false);
export const TEST_PASSWORD = getEnvValue('TEST_PASSWORD', 'K6TestUser!2026');

export const LANGUAGES = ['ar', 'en', 'ku'];
export const GOVERNORATES = ['baghdad', 'erbil', 'basra', 'sulaymaniyah', 'najaf'];
export const SORT_OPTIONS = ['newest', 'price_asc', 'price_desc', 'popular'];
export const SEARCH_TERMS = ['shirt', 'jacket', 'pants', 'shoes', 'قميص', 'بنطلون'];

// 1. Next.js Storefront Pages
export const WEB_ENDPOINTS = [
  { name: 'web_home', path: '/{lang}' },
  { name: 'web_shop', path: '/{lang}/shop' },
  { name: 'web_categories', path: '/{lang}/shop/categories' },
  { name: 'web_product_detail', path: '/{lang}/shop/products/{id}' },
  { name: 'web_new_arrivals', path: '/{lang}/new-arrivals' },
  { name: 'web_best_sellers', path: '/{lang}/best-sellers' },
  { name: 'web_offers', path: '/{lang}/offers' },
  { name: 'web_explore', path: '/{lang}/explore' },
];

// 2. Public API Endpoints (Verified against Controllers/App)
export const PUBLIC_API_ENDPOINTS = [
  { name: 'health', path: '/health' },
  { name: 'home', path: '/api/v1/home' },
  { name: 'home_banners', path: '/api/v1/home/banners' },
  { name: 'home_categories', path: '/api/v1/home/categories' },
  { name: 'home_new_arrivals', path: '/api/v1/home/new-arrivals' },
  { name: 'home_best_sellers', path: '/api/v1/home/best-sellers' },
  { name: 'home_recommended', path: '/api/v1/home/recommended' },
  { name: 'home_similar_vibes', path: '/api/v1/home/similar-vibes' },
  { name: 'home_offers', path: '/api/v1/home/offers' },
  { name: 'categories', path: '/api/v1/categories' },
  { name: 'products', path: '/api/v1/products' },
  { name: 'products_filtered', path: '/api/v1/products?categoryId=...&minPrice=...&maxPrice=...' },
  { name: 'search', path: '/api/v1/search?q=...' },
  { name: 'explore', path: '/api/v1/explore' },
  { name: 'collections', path: '/api/v1/collections' },
  { name: 'product_details', path: '/api/v1/products/{id}' },
];

// 3. 3-Step Registration + Login Endpoints
export const AUTH_ENDPOINTS = [
  { name: 'reg_step1_send_otp', path: '/api/v1/auth/register/send-otp' },
  { name: 'reg_step2_verify', path: '/api/v1/auth/register/verify' },
  { name: 'reg_step3_complete', path: '/api/v1/auth/register/complete-profile' },
  { name: 'auth_login', path: '/api/v1/auth/login' },
];

// 4. Cart Lifecycle Endpoints
export const CART_ENDPOINTS = [
  { name: 'cart_add', path: '/api/v1/cart/items' },
  { name: 'cart_get', path: '/api/v1/cart' },
  { name: 'cart_update', path: '/api/v1/cart/items/{id}' },
  { name: 'cart_delete', path: '/api/v1/cart/items/{id}' },
  { name: 'cart_clear', path: '/api/v1/cart' },
];

// 5. Checkout & Order Creation Endpoints (~10% of traffic)
export const CHECKOUT_ENDPOINTS = [
  { name: 'checkout_calculate', path: '/api/v1/orders/calculate' },
  { name: 'checkout_create', path: '/api/v1/orders' },
  { name: 'order_details', path: '/api/v1/orders/{id}' },
];

export const ALL_ENDPOINTS = [
  ...WEB_ENDPOINTS,
  ...PUBLIC_API_ENDPOINTS,
  ...AUTH_ENDPOINTS,
  ...CART_ENDPOINTS,
  ...CHECKOUT_ENDPOINTS,
];

export function buildStages(peakTarget) {
  if (peakTarget <= 0) return [{ duration: '1s', target: 0 }];
  const half = Math.max(1, Math.round(peakTarget * 0.5));
  // Total duration: 30 minutes (2m + 3m + 22m + 3m)
  return [
    { duration: '2m', target: half },
    { duration: '3m', target: peakTarget },
    { duration: '22m', target: peakTarget },
    { duration: '3m', target: 0 },
  ];
}

export const THRESHOLDS = {
  http_req_failed: ['rate<0.05'],
  http_req_duration: ['p(95)<1500'],
  koodi_success_rate: ['rate>0.95'],
  koodi_cart_success_rate: ['rate>0.90'],
  koodi_checkout_success_rate: ['rate>0.90'],
  koodi_register_success_rate: ['rate>0.90'],
};
