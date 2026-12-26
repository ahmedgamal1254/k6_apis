import http from 'k6/http';
import { API_URL } from '../config.js';
import { buildHeaders, extractItems, parseJson } from './http.js';

export function discoverCatalogData() {
  const headers = buildHeaders(null, 'en');

  const categoriesRes = http.get(`${API_URL}/api/v1/categories?page=1&size=50`, {
    headers,
    tags: { endpoint: 'setup_categories', flow: 'setup' },
  });
  const productsRes = http.get(`${API_URL}/api/v1/products?page=1&size=50&inStock=true`, {
    headers,
    tags: { endpoint: 'setup_products', flow: 'setup' },
  });

  const categories = extractItems(parseJson(categoriesRes));
  const products = extractItems(parseJson(productsRes));

  const categoryIds = [];
  const seenCatIds = {};
  for (const cat of categories) {
    if (cat && cat.id && !seenCatIds[cat.id]) {
      seenCatIds[cat.id] = true;
      categoryIds.push(cat.id);
    }
  }

  const productIds = [];
  const seenProductIds = {};
  for (const item of products) {
    if (item && item.id && !seenProductIds[item.id]) {
      seenProductIds[item.id] = true;
      productIds.push(item.id);
    }
  }

  const inStockVariants = [];
  const seenVariantIds = {};

  for (const item of products) {
    if (item && Array.isArray(item.variants)) {
      for (const v of item.variants) {
        const available = typeof v.availableStock === 'number' ? v.availableStock : 0;
        if (v && v.id && (v.inStock === true || available > 0) && !seenVariantIds[v.id]) {
          seenVariantIds[v.id] = true;
          inStockVariants.push({
            productId: item.id,
            productVariantId: v.id,
            sku: v.sku || '',
            availableStock: available,
          });
        }
      }
    }
  }

  // Fetch product details for up to 25 products to collect in-stock variants
  for (const pid of productIds.slice(0, 25)) {
    if (inStockVariants.length >= 60) break;

    const detailRes = http.get(`${API_URL}/api/v1/products/${pid}`, {
      headers,
      tags: { endpoint: 'setup_product_details', flow: 'setup' },
    });
    const detail = parseJson(detailRes)?.data;
    const variants = Array.isArray(detail?.variants) ? detail.variants : [];

    for (const v of variants) {
      const available = typeof v.availableStock === 'number' ? v.availableStock : 0;
      if (v && v.id && (v.inStock === true || available > 0) && !seenVariantIds[v.id]) {
        seenVariantIds[v.id] = true;
        inStockVariants.push({
          productId: pid,
          productVariantId: v.id,
          sku: v.sku || '',
          availableStock: available,
        });
      }
    }
  }

  console.log(
    `[k6 setup] API_URL=${API_URL} | categories=${categoryIds.length} | products=${productIds.length} | inStockVariants=${inStockVariants.length}`
  );

  return {
    categoryIds,
    productIds,
    inStockVariants,
  };
}
