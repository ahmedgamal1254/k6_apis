import {
  ALL_ENDPOINTS,
  API_URL,
  AUTH_VUS,
  buildStages,
  CART_VUS,
  CHECKOUT_VUS,
  DRY_RUN_CHECKOUT,
  PUBLIC_VUS,
  THRESHOLDS,
  WEB_URL,
} from './config.js';
import { discoverCatalogData } from './helpers/catalog.js';
import { buildCsvReport, buildDetailedSummary } from './helpers/summary.js';
import { runPublicFlow } from './flows/public.js';
import { runCartFlow } from './flows/cart.js';
import { runCheckoutFlow } from './flows/checkout.js';
import { runRegisterAndLoginFlow } from './flows/auth.js';

function buildScenarios() {
  const scenarios = {
    // ~70% of traffic: Next.js pages + Public API (home, categories, filters, search, product details)
    public_load: {
      executor: 'ramping-vus',
      exec: 'runPublicScenario',
      stages: buildStages(PUBLIC_VUS),
      gracefulRampDown: '15s',
    },
  };

  // ~20% of traffic: Full Cart lifecycle (Add -> Get -> Update -> Delete)
  if (CART_VUS > 0) {
    scenarios.cart_load = {
      executor: 'ramping-vus',
      exec: 'runCartScenario',
      stages: buildStages(CART_VUS),
      gracefulRampDown: '15s',
    };
  }

  // ~10% of traffic: Real Checkout & Order Creation
  if (CHECKOUT_VUS > 0) {
    scenarios.checkout_load = {
      executor: 'ramping-vus',
      exec: 'runCheckoutScenario',
      stages: buildStages(CHECKOUT_VUS),
      gracefulRampDown: '15s',
    };
  }

  // Dedicated 3-step registration + login (15 VUs)
  if (AUTH_VUS > 0) {
    scenarios.register_3step = {
      executor: 'ramping-vus',
      exec: 'runAuthScenario',
      stages: buildStages(AUTH_VUS),
      gracefulRampDown: '15s',
    };
  }

  return scenarios;
}

export const options = {
  scenarios: buildScenarios(),
  thresholds: THRESHOLDS,
  noCookiesReset: false,
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)', 'count'],
};

export function setup() {
  console.log(
    `[k6 website] WEB_URL=${WEB_URL} | API_URL=${API_URL} | VUs: public=${PUBLIC_VUS}, cart=${CART_VUS}, checkout=${CHECKOUT_VUS} (~10%), auth=${AUTH_VUS} | DRY_RUN_CHECKOUT=${DRY_RUN_CHECKOUT}`
  );
  return discoverCatalogData();
}

export function runPublicScenario(data) {
  runPublicFlow(data);
}

export function runCartScenario(data) {
  runCartFlow(data);
}

export function runCheckoutScenario(data) {
  runCheckoutFlow(data);
}

export function runAuthScenario() {
  runRegisterAndLoginFlow();
}

export function handleSummary(data) {
  const savedFiles = [
    'website-load-summary.json',
    'website-endpoints-report.csv',
  ];

  return {
    'website-load-summary.json': JSON.stringify(data, null, 2),
    'website-endpoints-report.csv': buildCsvReport(data, ALL_ENDPOINTS),
    stdout: buildDetailedSummary(data, ALL_ENDPOINTS, {
      title: `Koodi Website k6 Load Test (${PUBLIC_VUS} Public / ${CART_VUS} Cart / ${CHECKOUT_VUS} Checkout [10%] / ${AUTH_VUS} Auth 3-Step)`,
      savedFiles,
    }),
  };
}
