import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { API_URL, DEBUG, DRY_RUN_CHECKOUT, GOVERNORATES } from '../config.js';
import {
  apiRequest,
  buildHeaders,
  parseJson,
  pickLanguage,
  randomIntBetween,
  randomItem,
} from '../helpers/http.js';
import {
  koodiCheckoutSuccessRate,
  koodiOrdersCreated,
  koodiOutOfStockCount,
  recordMetrics,
} from '../metrics.js';
import { clearCustomerSession, ensureCustomerSession } from './auth.js';

/**
 * End-to-End Checkout & Order Creation (~10% of users):
 * Product Details -> Clear Cart -> Add Item -> Get Cart -> POST /api/v1/orders/calculate -> POST /api/v1/orders -> GET /api/v1/orders/{id}
 */
export function runCheckoutFlow(data) {
  const variant = randomItem(data?.inStockVariants);
  if (!variant) {
    koodiCheckoutSuccessRate.add(false);
    sleep(3);
    return;
  }

  const session = ensureCustomerSession('checkout');
  if (!session) {
    koodiCheckoutSuccessRate.add(false);
    sleep(3);
    return;
  }

  const lang = pickLanguage();
  const governorate = randomItem(GOVERNORATES) || 'baghdad';
  let flowOk = true;

  group('Checkout: Calculate, Place Order & Verify', () => {
    // 1. Inspect product details
    const detailCall = apiRequest(
      'GET',
      `/api/v1/products/${variant.productId}`,
      null,
      session.token,
      'product_details',
      { lang, flow: 'checkout', expectedStatuses: [200] }
    );
    if (!detailCall.passed) flowOk = false;

    // 2. Clear cart for clean single-item checkout
    apiRequest('DELETE', '/api/v1/cart', null, session.token, 'cart_clear', {
      lang,
      flow: 'checkout',
      expectedStatuses: [200],
    });

    // 3. Add item to cart
    const addRes = http.post(
      `${API_URL}/api/v1/cart/items`,
      JSON.stringify({
        productVariantId: variant.productVariantId,
        quantity: 1,
      }),
      {
        headers: buildHeaders(session.token, lang),
        tags: { name: 'cart_add', endpoint: 'cart_add', flow: 'checkout', auth: 'bearer' },
      }
    );

    if (addRes.status === 401) {
      clearCustomerSession();
      recordMetrics(addRes, 'cart_add', false);
      flowOk = false;
      return;
    }

    const addOutOfStock =
      (addRes.status === 400 || addRes.status === 409) &&
      typeof addRes.body === 'string' &&
      addRes.body.toLowerCase().includes('stock');

    if (addOutOfStock) {
      koodiOutOfStockCount.add(1);
      const handled = check(addRes, {
        'checkout cart_add: out-of-stock non-5xx': (r) => r.status < 500,
      });
      recordMetrics(addRes, 'cart_add', handled);
      return;
    }

    const addBody = parseJson(addRes);
    const addOk = check(addRes, {
      'checkout cart_add: status 200': (r) => r.status === 200,
      'checkout cart_add: ApiResponse status=true': () => addBody !== null && addBody.status === true,
    });
    recordMetrics(addRes, 'cart_add', addOk);
    if (!addOk) {
      flowOk = false;
      return;
    }

    // 4. Fetch cart
    const getCall = apiRequest('GET', '/api/v1/cart', null, session.token, 'cart_get', {
      lang,
      flow: 'checkout',
      expectedStatuses: [200],
    });
    if (!getCall.passed) flowOk = false;

    // 5. Calculate checkout price & shipping fee (Real endpoint: POST /api/v1/orders/calculate)
    const calcCall = apiRequest(
      'POST',
      '/api/v1/orders/calculate',
      { governorate },
      session.token,
      'checkout_calculate',
      { lang, flow: 'checkout', expectedStatuses: [200] }
    );
    if (!calcCall.passed) flowOk = false;

    if (DRY_RUN_CHECKOUT) {
      apiRequest('DELETE', '/api/v1/cart', null, session.token, 'cart_clear', {
        lang,
        flow: 'checkout',
        expectedStatuses: [200],
      });
      return;
    }

    sleep(randomIntBetween(1, 2));

    // 6. Place real COD order (Real endpoint: POST /api/v1/orders)
    const orderPayload = {
      customerName: session.fullName,
      customerPhone: session.phoneNumber,
      governorate,
      shippingAddress: 'Karrada Outer St, Building 12, K6 Website Load Test',
      paymentMethod: 'cod',
    };

    const createRes = http.post(
      `${API_URL}/api/v1/orders`,
      JSON.stringify(orderPayload),
      {
        headers: buildHeaders(session.token, lang),
        tags: { name: 'checkout_create', endpoint: 'checkout_create', flow: 'checkout', auth: 'bearer' },
      }
    );

    const createBody = parseJson(createRes);
    const errorCode = String(createBody?.errorCode || '').toUpperCase();
    const bodyLower = typeof createRes.body === 'string' ? createRes.body.toLowerCase() : '';
    const isOutOfStockConflict =
      (createRes.status === 400 || createRes.status === 409) &&
      (errorCode.includes('STOCK') || bodyLower.includes('stock') || bodyLower.includes('مخزون'));

    if (isOutOfStockConflict) {
      koodiOutOfStockCount.add(1);
      const handled = check(createRes, {
        'checkout_create: out-of-stock non-5xx': (r) => r.status < 500,
      });
      recordMetrics(createRes, 'checkout_create', handled);
      return;
    }

    const createdOrderId = createBody?.data?.orderId || createBody?.data?.id || null;
    const createOk = check(createRes, {
      'checkout_create: status 201': (r) => r.status === 201,
      'checkout_create: ApiResponse status=true': () => createBody !== null && createBody.status === true,
      'checkout_create: returned orderId': () => Boolean(createdOrderId),
    });

    if (DEBUG && !createOk) {
      console.error(`[FAIL] POST /api/v1/orders -> ${createRes.status}: ${String(createRes.body).slice(0, 400)}`);
    }

    recordMetrics(createRes, 'checkout_create', createOk);

    if (createOk && createdOrderId) {
      koodiOrdersCreated.add(1);

      // 7. Inspect created order details
      const detailsCall = apiRequest(
        'GET',
        `/api/v1/orders/${createdOrderId}`,
        null,
        session.token,
        'order_details',
        { lang, flow: 'checkout', expectedStatuses: [200] }
      );
      if (!detailsCall.passed) flowOk = false;
    } else {
      flowOk = false;
    }
  });

  koodiCheckoutSuccessRate.add(flowOk);
  sleep(randomIntBetween(2, 4));
}
