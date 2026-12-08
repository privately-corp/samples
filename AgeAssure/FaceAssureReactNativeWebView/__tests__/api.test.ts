import {describe, expect, it, jest} from '@jest/globals';
import {createSession} from '../src/api';

function mockFetch(body: unknown, ok = true, status = 200) {
  const fn = jest.fn(async () => ({ok, status, json: async () => body}));
  (globalThis as any).fetch = fn;
  return fn;
}

describe('api', () => {
  it('creates a session via POST /sessions', async () => {
    const fn = mockFetch({
      sessionId: 'abc',
      url: 'https://x/?token=t',
      expiresAt: 1,
    });
    const session = await createSession(21, 'https://backend');
    expect(session.sessionId).toBe('abc');
    const [url, init] = fn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://backend/sessions');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({age: 21});
  });

  it('throws on HTTP errors', async () => {
    mockFetch({}, false, 500);
    await expect(createSession(18, 'https://backend')).rejects.toThrow(
      'HTTP 500',
    );
  });
});
