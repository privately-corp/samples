import {BACKEND_URL} from './config';

export interface Session {
  sessionId: string;
  url: string;
  expiresAt?: number;
}

/** Asks the backend to sign a JWT; returns the FaceAssure URL (with ?token=...) to load. */
export async function createSession(
  age = 18,
  baseUrl = BACKEND_URL,
): Promise<Session> {
  const response = await fetch(`${baseUrl}/sessions`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({age}),
  });
  if (!response.ok) {
    throw new Error(`Backend returned HTTP ${response.status}`);
  }
  return (await response.json()) as Session;
}
