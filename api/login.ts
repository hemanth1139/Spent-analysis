import { createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const COOKIE_NAME = 'rupeelog_session';
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days

interface ApiRequest extends IncomingMessage {
  body?: unknown;
}

interface ApiResponse extends ServerResponse {
  status?: (code: number) => ApiResponse;
  json?: (data: unknown) => void;
}

function sendJson(res: ApiResponse, statusCode: number, data: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

function getEnvConfig() {
  const email = (process.env.AUTH_EMAIL ?? '').trim().toLowerCase();
  const password = process.env.AUTH_PASSWORD ?? '';
  const secret = process.env.AUTH_SECRET ?? '';
  return { email, password, secret };
}

function signToken(email: string, exp: number, secret: string): string {
  const payload = Buffer.from(JSON.stringify({ email, exp })).toString('base64url');
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string, secret: string): { email: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = createHmac('sha256', secret).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      email?: string;
      exp?: number;
    };
    if (!parsed.email || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return { email: parsed.email };
  } catch {
    return null;
  }
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function safeEqualString(a: string, b: string): boolean {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) return false;
  return timingSafeEqual(aBuf, bBuf);
}

async function readJsonBody(req: ApiRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    return JSON.parse(req.body) as Record<string, unknown>;
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function buildCookie(value: string, maxAge: number, req: ApiRequest): string {
  const proto = String(req.headers['x-forwarded-proto'] ?? '');
  const secure = proto === 'https' || process.env.VERCEL === '1' ? '; Secure' : '';
  return `${COOKIE_NAME}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  const { email: expectedEmail, password: expectedPassword, secret } = getEnvConfig();
  if (!expectedEmail || !expectedPassword || !secret) {
    return sendJson(res, 500, {
      error: 'Server auth is not configured. Set AUTH_EMAIL, AUTH_PASSWORD, and AUTH_SECRET.',
    });
  }

  if (req.method === 'GET') {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[COOKIE_NAME];
    if (!token) {
      return sendJson(res, 401, { authenticated: false });
    }
    const session = verifyToken(token, secret);
    if (!session) {
      return sendJson(res, 401, { authenticated: false });
    }
    return sendJson(res, 200, { authenticated: true, email: session.email });
  }

  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', buildCookie('', 0, req));
    return sendJson(res, 200, { authenticated: false });
  }

  if (req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const inputEmail = String(body.email ?? '').trim().toLowerCase();
      const inputPassword = String(body.password ?? '');

      const emailOk = safeEqualString(inputEmail, expectedEmail);
      const passwordOk = safeEqualString(inputPassword, expectedPassword);

      if (!emailOk || !passwordOk) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }

      const exp = Date.now() + SESSION_MAX_AGE_SEC * 1000;
      const token = signToken(expectedEmail, exp, secret);
      res.setHeader('Set-Cookie', buildCookie(token, SESSION_MAX_AGE_SEC, req));
      return sendJson(res, 200, { authenticated: true, email: expectedEmail });
    } catch {
      return sendJson(res, 400, { error: 'Invalid request body.' });
    }
  }

  res.setHeader('Allow', 'GET, POST, DELETE');
  return sendJson(res, 405, { error: 'Method not allowed.' });
}
