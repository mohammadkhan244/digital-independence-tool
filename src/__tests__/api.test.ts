import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ── Mock @vercel/kv before importing the handler ──────────────────────────────
const kvStore: Map<string, unknown> = new Map();
const kvSets: Map<string, Set<string>> = new Map();

vi.mock('@vercel/kv', () => ({
  kv: {
    set: vi.fn(async (key: string, value: unknown) => { kvStore.set(key, value); }),
    get: vi.fn(async (key: string) => kvStore.get(key) ?? null),
    sadd: vi.fn(async (key: string, ...members: string[]) => {
      if (!kvSets.has(key)) kvSets.set(key, new Set());
      members.forEach(m => kvSets.get(key)!.add(m));
    }),
    smembers: vi.fn(async (key: string) => [...(kvSets.get(key) ?? [])]),
  },
}));

// Import after mock is registered
const { default: handler } = await import('../../api/sessions');

function makeRequest(method: string, body?: unknown, search?: string, auth?: string): Request {
  const url = `https://example.com/api/sessions${search ?? ''}`;
  const authHeaders = auth !== undefined ? { Authorization: `Bearer ${auth}` } : {};
  if (method === 'GET') {
    return new Request(url, { method, headers: { ...authHeaders } });
  }
  return new Request(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify(body),
  });
}

const baseSession = {
  id: 'sess-abc',
  participantId: 'P-001',
  assessmentMode: 'assessment',
  startTime: Date.now(),
  endTime: Date.now(),
  moduleResults: [],
  version: '1.0.0',
};

// All tests run with API_SECRET set so the auth gate passes.
// Individual auth-failure tests temporarily clear it.
beforeEach(() => {
  process.env.API_SECRET = 'test-secret';
  kvStore.clear();
  kvSets.clear();
});

afterEach(() => {
  delete process.env.API_SECRET;
});

describe('POST /api/sessions', () => {
  it('saves a valid session and returns success', async () => {
    const res = await handler(makeRequest('POST', { session: baseSession }, undefined, 'test-secret'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
  });

  it('returns 400 for missing session.id', async () => {
    const res = await handler(makeRequest('POST', { session: { participantId: 'P-001' } }, undefined, 'test-secret'));
    expect(res.status).toBe(400);
  });

  it('returns 400 for missing participantId', async () => {
    const res = await handler(makeRequest('POST', { session: { id: 'x' } }, undefined, 'test-secret'));
    expect(res.status).toBe(400);
  });

  it('returns 400 for invalid JSON body', async () => {
    const req = new Request('https://example.com/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-secret' },
      body: 'not-json',
    });
    const res = await handler(req);
    expect(res.status).toBe(400);
  });

  it('stores session so it can be retrieved by GET', async () => {
    await handler(makeRequest('POST', { session: baseSession }, undefined, 'test-secret'));
    const res = await handler(makeRequest('GET', undefined, undefined, 'test-secret'));
    const body = await res.json();
    expect(body.sessions.some((s: { id: string }) => s.id === baseSession.id)).toBe(true);
  });
});

describe('GET /api/sessions', () => {
  beforeEach(async () => {
    await handler(makeRequest('POST', { session: baseSession }, undefined, 'test-secret'));
    await handler(makeRequest('POST', {
      session: { ...baseSession, id: 'sess-def', participantId: 'P-002', assessmentMode: 'rehabilitation' },
    }, undefined, 'test-secret'));
  });

  it('returns all sessions with no filters', async () => {
    const res = await handler(makeRequest('GET', undefined, undefined, 'test-secret'));
    const body = await res.json();
    expect(body.sessions.length).toBe(2);
  });

  it('filters by participantId', async () => {
    const res = await handler(makeRequest('GET', undefined, '?participantId=P-001', 'test-secret'));
    const body = await res.json();
    expect(body.sessions.every((s: { participantId: string }) => s.participantId === 'P-001')).toBe(true);
  });

  it('filters by mode', async () => {
    const res = await handler(makeRequest('GET', undefined, '?mode=rehabilitation', 'test-secret'));
    const body = await res.json();
    expect(body.sessions.every((s: { assessmentMode: string }) => s.assessmentMode === 'rehabilitation')).toBe(true);
  });

  it('filters by both participantId and mode (intersection)', async () => {
    const res = await handler(makeRequest('GET', undefined, '?participantId=P-001&mode=rehabilitation', 'test-secret'));
    const body = await res.json();
    // P-001 is assessment, not rehab — empty intersection
    expect(body.sessions.length).toBe(0);
  });

  it('returns empty array when nothing matches', async () => {
    const res = await handler(makeRequest('GET', undefined, '?participantId=UNKNOWN', 'test-secret'));
    const body = await res.json();
    expect(body.sessions).toEqual([]);
  });
});

describe('unsupported methods', () => {
  it('returns 405 for DELETE', async () => {
    const res = await handler(new Request('https://example.com/api/sessions', {
      method: 'DELETE',
      headers: { Authorization: 'Bearer test-secret' },
    }));
    expect(res.status).toBe(405);
  });

  it('returns 405 for PATCH', async () => {
    const res = await handler(new Request('https://example.com/api/sessions', {
      method: 'PATCH',
      headers: { Authorization: 'Bearer test-secret' },
    }));
    expect(res.status).toBe(405);
  });
});

// ── API authentication gate ───────────────────────────────────────────────────

describe('API authentication', () => {
  it('returns 503 when API_SECRET is not configured (env var missing)', async () => {
    delete process.env.API_SECRET;
    const res = await handler(makeRequest('GET', undefined, undefined, 'any-token'));
    expect(res.status).toBe(503);
  });

  it('GET without Authorization header returns 401', async () => {
    const res = await handler(makeRequest('GET'));
    expect(res.status).toBe(401);
  });

  it('POST without Authorization header returns 401', async () => {
    const res = await handler(makeRequest('POST', { session: baseSession }));
    expect(res.status).toBe(401);
  });

  it('GET with wrong token returns 401', async () => {
    const res = await handler(makeRequest('GET', undefined, undefined, 'wrong-token'));
    expect(res.status).toBe(401);
  });

  it('GET with correct Bearer token returns 200', async () => {
    const res = await handler(makeRequest('GET', undefined, undefined, 'test-secret'));
    expect(res.status).toBe(200);
  });

  it('POST with correct Bearer token stores the session', async () => {
    const res = await handler(makeRequest('POST', { session: baseSession }, undefined, 'test-secret'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
  });
});
