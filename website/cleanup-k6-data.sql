-- ============================================================================
-- Koodi k6 Load Test Data Cleanup Script (PostgreSQL)
-- Safely removes ONLY test users, orders, carts, notifications, and OTPs
-- created by k6 load tests (leaves all real users, orders, and products intact)
-- ============================================================================

BEGIN;

-- 1. Identify all k6 test users
CREATE TEMP TABLE _k6_test_users ON COMMIT DROP AS
SELECT "Id", "PhoneNumber"
FROM users
WHERE "FullName" LIKE 'K6 Website User%'
   OR "FullName" LIKE 'K6 Load User%'
   OR "Email" LIKE 'k6web_%@test.local'
   OR "Email" LIKE 'k6_%@test.local';

-- 2. Delete orders created by k6 test users or k6 checkout tests (cascades to order_items)
DELETE FROM orders
WHERE "UserId" IN (SELECT "Id" FROM _k6_test_users)
   OR "CustomerName" LIKE 'K6 Website User%'
   OR "CustomerName" LIKE 'K6 Load User%'
   OR "ShippingAddress" LIKE '%K6 Website Load Test%'
   OR "ShippingAddress" LIKE '%Load Test Delivery%';

-- 3. Delete carts created by k6 test users (cascades to cart_items)
DELETE FROM carts
WHERE "UserId" IN (SELECT "Id" FROM _k6_test_users);

-- 4. Delete notifications & OTPs for k6 test users
DELETE FROM notifications
WHERE "UserId" IN (SELECT "Id" FROM _k6_test_users);

DELETE FROM user_otps
WHERE "PhoneNumber" IN (SELECT "PhoneNumber" FROM _k6_test_users);

-- 5. Delete k6 test users (cascades to user_addresses, wishlist_items, product_histories, etc.)
DELETE FROM users
WHERE "Id" IN (SELECT "Id" FROM _k6_test_users);

-- 6. Reset reserved stock quantities from test orders
UPDATE product_variants
SET "ReservedQuantity" = 0,
    "StockQuantity" = 50000;

COMMIT;

ANALYZE users;
ANALYZE orders;
ANALYZE order_items;
ANALYZE carts;
ANALYZE product_variants;

-- Summary check
SELECT
    (SELECT COUNT(*) FROM users WHERE "IsDeleted" = false) AS remaining_users,
    (SELECT COUNT(*) FROM orders) AS remaining_orders,
    (SELECT COUNT(*) FROM carts) AS remaining_carts,
    (SELECT COUNT(*) FROM products WHERE "IsDeleted" = false) AS total_products;
