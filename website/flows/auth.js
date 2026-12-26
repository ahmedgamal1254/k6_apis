import { group, sleep } from 'k6';
import { TEST_PASSWORD } from '../config.js';
import { apiRequest, pickLanguage, randomIntBetween } from '../helpers/http.js';
import {
  koodiRegisterSuccessRate,
  koodiUsersRegistered,
} from '../metrics.js';

let vuSession = null;

function generateUniquePhone() {
  const ts = String(Date.now()).slice(-5);
  const vuPart = String(__VU % 100).padStart(2, '0');
  const iterPart = String(__ITER % 100).padStart(2, '0');
  const rnd = String(randomIntBetween(0, 9));
  // Iraqi mobile format: +96477 + 8 digits
  const tail = `${ts}${vuPart}${iterPart}${rnd}`.slice(-8);
  return `+96477${tail}`;
}

export function clearCustomerSession() {
  vuSession = null;
}

/**
 * Full 3-step customer registration flow:
 * 1. POST /api/v1/auth/register/send-otp
 * 2. POST /api/v1/auth/register/verify
 * 3. POST /api/v1/auth/register/complete-profile
 */
export function registerCustomer3Steps(flow = 'auth', recordFunnel = true) {
  const lang = pickLanguage();
  const phoneNumber = generateUniquePhone();
  const fullName = `K6 Website User ${__VU}-${__ITER}`;
  const email = `k6web_${Date.now()}_${__VU}_${__ITER}@test.local`;
  const password = TEST_PASSWORD;

  let session = null;

  group('Auth: 3-Step Registration', () => {
    // Step 1: Send OTP
    const step1 = apiRequest(
      'POST',
      '/api/v1/auth/register/send-otp',
      { phoneNumber },
      null,
      'reg_step1_send_otp',
      { lang, flow, expectedStatuses: [200] }
    );
    if (!step1.passed) return;

    const otpCode = step1.body?.data?.code || '123456';

    // Step 2: Verify OTP -> get signed registration hash/token
    const step2 = apiRequest(
      'POST',
      '/api/v1/auth/register/verify',
      { phoneNumber, code: otpCode },
      null,
      'reg_step2_verify',
      { lang, flow, expectedStatuses: [200] }
    );
    if (!step2.passed) return;

    const regHash = step2.body?.data?.hash || null;
    const regToken = step2.body?.data?.token || regHash;

    // Step 3: Complete Profile -> creates account & returns JWT tokens
    const step3 = apiRequest(
      'POST',
      '/api/v1/auth/register/complete-profile',
      {
        hash: regHash,
        token: regToken,
        phoneNumber,
        fullName,
        email,
        password,
      },
      null,
      'reg_step3_complete',
      { lang, flow, expectedStatuses: [200] }
    );
    if (!step3.passed) return;

    const accessToken = step3.body?.data?.accessToken || null;
    if (accessToken) {
      koodiUsersRegistered.add(1);
      session = {
        token: accessToken,
        phoneNumber: step3.body?.data?.phoneNumber || phoneNumber,
        fullName: step3.body?.data?.fullName || fullName,
        password,
        userId: step3.body?.data?.userId || null,
      };
    }
  });

  if (recordFunnel) {
    koodiRegisterSuccessRate.add(Boolean(session));
  }

  return session;
}

/**
 * Ensures this VU has an authenticated customer session (registers via 3-step flow once per VU).
 */
export function ensureCustomerSession(flow = 'funnel') {
  if (vuSession && vuSession.token) {
    return vuSession;
  }

  const created = registerCustomer3Steps(flow, false);
  if (created && created.token) {
    vuSession = created;
    return vuSession;
  }

  return null;
}

/**
 * Dedicated 3-step register + login scenario.
 */
export function runRegisterAndLoginFlow() {
  const session = registerCustomer3Steps('auth', true);
  if (session) {
    const lang = pickLanguage();
    group('Auth: Login after 3-Step Register', () => {
      apiRequest(
        'POST',
        '/api/v1/auth/login',
        {
          phoneNumber: session.phoneNumber,
          password: session.password,
        },
        null,
        'auth_login',
        { lang, flow: 'auth', expectedStatuses: [200] }
      );
    });
  }
  sleep(randomIntBetween(1, 2));
}
