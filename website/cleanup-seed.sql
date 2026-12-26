-- Removes only the seeded k6 test products (SKUs starting with K6-SEED-PROD-)
-- Cascades automatically to product_translations and product_variants
BEGIN;

DELETE FROM products
WHERE "Sku" LIKE 'K6-SEED-PROD-%';

COMMIT;
