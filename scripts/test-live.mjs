import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Explicit opt-in: writes temporary trades to the configured real Supabase.
// Run against a locally running production/dev server with matching .env.local.
const env = parseEnv(readFileSync('.env.local', 'utf8'));
const base = 'http://127.0.0.1:3107/api';
const sessions = [];
const created = [];
let passed = 0;
function pass(label) { passed++; console.log(`PASS ${label}`); }
async function api(path, token, method = 'GET', body) {
  const response = await fetch(base + path, {
    method, signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = response.status === 204 ? null : await response.json();
  return { status: response.status, data };
}
async function rest(path, token, method = 'GET', body) {
  const response = await fetch(env.SUPABASE_URL + '/rest/v1/' + path, {
    method, signal: AbortSignal.timeout(20000),
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}
function expectStatus(result, expected, step) {
  if (result.status !== expected) throw new Error(`${step}: expected HTTP ${expected}, got ${result.status} (${result.data?.error?.code ?? result.data?.code ?? 'unknown'})`);
}
async function report(token) {
  const result = await api('/reports?from=2026-12-01&to=2026-12-03&currency=USD&timezone=Asia%2FBangkok', token);
  expectStatus(result, 200, 'Report'); return result.data.data;
}

try {
  for (const key of ['A', 'B']) {
    const result = await api('/auth/login', null, 'POST', { username: env[`TEST_USER_${key}_USERNAME`], password: env[`TEST_USER_${key}_PASSWORD`] });
    expectStatus(result, 200, `Login ${key}`);
    sessions.push(result.data.data.session);
    pass(`Login account ${key}`);
  }
  const [a, b] = sessions;
  assert.notEqual(a.user.id, b.user.id, 'Test accounts must be different');
  expectStatus(await api('/auth/me', a.access_token), 200, 'Identity');
  expectStatus(await api('/trades', null), 401, 'Anonymous');
  pass('Verified identity and anonymous rejection');
  const beforeA = await report(a.access_token);
  const beforeB = await report(b.access_token);
  const marker = `LIVE-${randomUUID().slice(0, 8).toUpperCase()}`;
  const body = {
    symbol: marker, side: 'long', opened_at: '2026-12-01T16:00:00Z', closed_at: '2026-12-01T17:05:00Z',
    entry_price: 100, exit_price: 110, quantity: 1, quantity_unit: 'units', currency: 'USD',
    gross_pnl_cents: 1100, fees_cents: 100, strategy: 'Temporary backend smoke test', notes: marker,
  };
  for (const session of sessions) {
    const result = await api('/trades', session.access_token, 'POST', body);
    expectStatus(result, 201, 'Create trade');
    created.push({ id: result.data.data.id, token: session.access_token });
    assert.equal(result.data.data.net_pnl_cents, 1000);
    assert.equal(result.data.data.user_id, session.user.id);
  }
  pass('Create trades for both users and calculate net P&L');
  const id = created[0].id;
  expectStatus(await api(`/trades/${id}`, a.access_token), 200, 'Read own trade');
  const list = await api(`/trades?symbol=${marker}`, a.access_token);
  expectStatus(list, 200, 'List');
  assert.equal(list.data.data.length, 1);
  assert.equal(list.data.data[0].id, id);
  pass('Read and list only own trades');
  for (const method of ['GET', 'PUT', 'DELETE']) {
    expectStatus(await api(`/trades/${id}`, b.access_token, method, method === 'PUT' ? body : undefined), 404, `Cross-account ${method}`);
  }
  pass('Cross-account API read/update/delete blocked');
  const hidden = await rest(`trades?id=eq.${id}`, b.access_token);
  expectStatus(hidden, 200, 'Direct RLS read'); assert.equal(hidden.data.length, 0);
  for (const method of ['PATCH', 'DELETE']) {
    const result = await rest(`trades?id=eq.${id}`, b.access_token, method, method === 'PATCH' ? { notes: 'RLS probe' } : undefined);
    expectStatus(result, 200, `Direct RLS ${method}`); assert.equal(result.data.length, 0);
  }
  pass('Database RLS blocks direct REST read/update/delete across users');
  const spoof = await rest('trades', b.access_token, 'POST', { ...body, user_id: a.user.id });
  if (spoof.status === 201 && spoof.data[0]?.id) created.push({ id: spoof.data[0].id, token: a.access_token });
  assert.ok([401, 403].includes(spoof.status), 'Database must reject spoofed owner');
  pass('Database rejects forged ownership');
  expectStatus(await api('/trades', a.access_token, 'POST', { ...body, user_id: b.user.id }), 400, 'API owner injection');
  expectStatus(await api('/trades', a.access_token, 'POST', { ...body, fees_cents: -1 }), 400, 'Negative fees');
  pass('Invalid input and privileged fields rejected');
  const updated = await api(`/trades/${id}`, a.access_token, 'PUT', { ...body, gross_pnl_cents: 2100 });
  expectStatus(updated, 200, 'Update'); assert.equal(updated.data.data.net_pnl_cents, 2000);
  pass('Update own trade and recompute net P&L');
  const afterA = await report(a.access_token);
  const afterB = await report(b.access_token);
  assert.equal(afterA.summary.total_trades, beforeA.summary.total_trades + 1);
  assert.equal(BigInt(afterA.summary.net_pnl_cents) - BigInt(beforeA.summary.net_pnl_cents), 2000n);
  assert.equal(afterB.summary.total_trades, beforeB.summary.total_trades + 1);
  assert.equal(BigInt(afterB.summary.net_pnl_cents) - BigInt(beforeB.summary.net_pnl_cents), 1000n);
  const day = afterA.daily.find(d => d.date === '2026-12-02');
  const beforeDay = beforeA.daily.find(d => d.date === '2026-12-02');
  assert.equal(BigInt(day.net_pnl_cents) - BigInt(beforeDay.net_pnl_cents), 2000n);
  pass('Real report RPC, account isolation and Bangkok calendar boundary');
  const rotated = await api('/auth/refresh', null, 'POST', { refresh_token: a.refresh_token });
  expectStatus(rotated, 200, 'Refresh');
  sessions[0] = rotated.data.data.session;
  for (const record of created) if (record.token === a.access_token) record.token = sessions[0].access_token;
  expectStatus(await api('/auth/me', sessions[0].access_token), 200, 'Refreshed identity');
  pass('Refresh session and use refreshed access token');
} catch (error) {
  // Only emit safe assertions/status codes, never request bodies or tokens.
  console.error(`FAIL ${error instanceof assert.AssertionError ? 'An expected test invariant did not hold' : error.message}`);
  process.exitCode = 1;
} finally {
  for (const record of created) {
    try {
      const deleted = await api(`/trades/${record.id}`, record.token, 'DELETE');
      expectStatus(deleted, 204, 'Cleanup deletion');
      expectStatus(await api(`/trades/${record.id}`, record.token), 404, 'Verify deletion');
      pass('Deleted and verified temporary trade');
    } catch { console.error(`CLEANUP FAILED: temporary trade ${record.id}`); process.exitCode = 1; }
  }
  for (const session of sessions) {
    try {
      expectStatus(await api('/auth/logout', session.access_token, 'POST'), 200, 'Logout');
      pass('Logout test session');
    } catch { console.error('Test session logout failed'); process.exitCode = 1; }
  }
  console.log(`Completed: ${passed} checks passed; result=${process.exitCode ? 'FAILED' : 'PASSED'}`);
}
