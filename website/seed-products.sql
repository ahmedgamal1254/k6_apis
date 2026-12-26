-- ============================================================================
-- Koodi Load Testing Stock Refill Script (PostgreSQL)
-- Sets StockQuantity = 50,000 and ReservedQuantity = 0 on all existing variants
-- Does NOT insert any new products
-- ============================================================================

BEGIN;

-- Ensure no leftover seeded test products exist
DELETE FROM products
WHERE "Sku" LIKE 'K6-SEED-PROD-%';

-- Set stock to 50,000 on all existing product variants
UPDATE product_variants
SET "StockQuantity" = 50000,
    "ReservedQuantity" = 0;

COMMIT;

ANALYZE products;
ANALYZE product_variants;

-- Summary check
SELECT
    (SELECT COUNT(*) FROM products WHERE "IsDeleted" = false) AS total_products,
    (SELECT COUNT(*) FROM product_variants) AS total_variants,
    (SELECT MIN("StockQuantity") FROM product_variants) AS min_stock,
    (SELECT MAX("StockQuantity") FROM product_variants) AS max_stock,
    (SELECT SUM("StockQuantity") FROM product_variants) AS total_stock;
