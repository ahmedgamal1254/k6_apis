import { group, sleep } from 'k6';
import { SEARCH_TERMS, SORT_OPTIONS } from '../config.js';
import {
  apiRequest,
  pickLanguage,
  randomIntBetween,
  randomItem,
  webRequest,
} from '../helpers/http.js';

/**
 * Simulates real website visitors browsing Next.js pages + API catalog, categories, filters, search & product details.
 */
export function runPublicFlow(data) {
  const lang = pickLanguage();
  const categoryId = randomItem(data?.categoryIds);
  const productId = randomItem(data?.productIds);
  const sort = randomItem(SORT_OPTIONS) || 'newest';
  const searchTerm = randomItem(SEARCH_TERMS) || 'shirt';

  // 1. Next.js Storefront Pages
  group('Web: Storefront Pages', () => {
    webRequest(`/${lang}`, 'web_home');
    webRequest(`/${lang}/shop`, 'web_shop');
    webRequest(`/${lang}/shop/categories`, 'web_categories');

    if (productId) {
      webRequest(`/${lang}/shop/products/${productId}`, 'web_product_detail');
    }

    // Rotate secondary storefront pages like real users
    const extraPage = randomItem([
      { name: 'web_new_arrivals', path: `/${lang}/new-arrivals` },
      { name: 'web_best_sellers', path: `/${lang}/best-sellers` },
      { name: 'web_offers', path: `/${lang}/offers` },
      { name: 'web_explore', path: `/${lang}/explore` },
    ]);
    if (extraPage) {
      webRequest(extraPage.path, extraPage.name);
    }
  });

  // 2. Public Storefront API (Home, Categories, Filters, Search, Details)
  group('API: Storefront & Catalog', () => {
    apiRequest('GET', '/health', null, null, 'health', {
      lang,
      flow: 'public',
      requireApiTrue: false,
      expectedStatuses: [200],
    });
    apiRequest('GET', '/api/v1/home', null, null, 'home', { lang, flow: 'public' });
    apiRequest('GET', '/api/v1/home/banners', null, null, 'home_banners', { lang, flow: 'public' });
    apiRequest('GET', '/api/v1/home/categories', null, null, 'home_categories', { lang, flow: 'public' });
    apiRequest('GET', '/api/v1/home/new-arrivals', null, null, 'home_new_arrivals', { lang, flow: 'public' });
    apiRequest('GET', '/api/v1/home/best-sellers', null, null, 'home_best_sellers', { lang, flow: 'public' });
    apiRequest('GET', '/api/v1/home/recommended', null, null, 'home_recommended', { lang, flow: 'public' });
    apiRequest('GET', '/api/v1/home/similar-vibes', null, null, 'home_similar_vibes', { lang, flow: 'public' });
    apiRequest('GET', '/api/v1/home/offers', null, null, 'home_offers', { lang, flow: 'public' });

    apiRequest('GET', '/api/v1/categories', null, null, 'categories', { lang, flow: 'public' });
    apiRequest('GET', '/api/v1/products?page=1&size=20', null, null, 'products', { lang, flow: 'public' });

    // Filtered products (category + price range + sort + inStock)
    const minPrice = randomItem([5000, 10000, 25000]) || 10000;
    const maxPrice = randomItem([100000, 250000, 500000]) || 250000;
    const filterQuery = categoryId
      ? `/api/v1/products?categoryId=${categoryId}&minPrice=${minPrice}&maxPrice=${maxPrice}&sort=${sort}&inStock=true`
      : `/api/v1/products?minPrice=${minPrice}&maxPrice=${maxPrice}&sort=${sort}&inStock=true`;

    apiRequest('GET', filterQuery, null, null, 'products_filtered', { lang, flow: 'public' });

    apiRequest('GET', `/api/v1/search?q=${encodeURIComponent(searchTerm)}&page=1&limit=20`, null, null, 'search', {
      lang,
      flow: 'public',
    });
    apiRequest('GET', '/api/v1/explore?page=1&size=20', null, null, 'explore', { lang, flow: 'public' });
    apiRequest('GET', '/api/v1/collections', null, null, 'collections', { lang, flow: 'public' });

    if (productId) {
      apiRequest('GET', `/api/v1/products/${productId}`, null, null, 'product_details', {
        lang,
        flow: 'public',
      });
    }
  });

  sleep(randomIntBetween(1, 2));
}
