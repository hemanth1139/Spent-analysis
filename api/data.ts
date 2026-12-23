import { createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { neon } from '@neondatabase/serverless';

const COOKIE_NAME = 'rupeelog_session';

interface ApiRequest extends IncomingMessage {
  body?: unknown;
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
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

async function resolveUserId(
  sql: ReturnType<typeof neon>,
  fallbackEmail: string
): Promise<string> {
  const explicit = process.env.AUTH_USER_ID?.trim();
  if (explicit) return explicit;

  // Reuse existing user_id if data was previously created under Neon Auth
  const settingsRows = (await sql`
    SELECT user_id FROM public.settings LIMIT 1
  `) as Array<{ user_id: string }>;
  if (settingsRows.length > 0 && settingsRows[0].user_id) {
    return settingsRows[0].user_id;
  }

  const txRows = (await sql`
    SELECT user_id FROM public.transactions LIMIT 1
  `) as Array<{ user_id: string }>;
  if (txRows.length > 0 && txRows[0].user_id) {
    return txRows[0].user_id;
  }

  return fallbackEmail;
}

interface IncomingTx {
  id: string;
  date: string;
  monthKey: string;
  amount: number;
  type: 'DR' | 'CR';
  category: string;
  createdAt?: string;
  description?: string;
  entryKind?: 'ledger';
}

interface IncomingCategory {
  id: string;
  name: string;
  color: string;
  isSystem?: boolean;
}

async function upsertTransactions(
  sql: ReturnType<typeof neon>,
  userId: string,
  txs: IncomingTx[]
) {
  for (const tx of txs) {
    const desc = tx.entryKind === 'ledger' ? (tx.description?.trim() || 'Manual entry') : 'Monthly entry';
    const merchant = tx.description?.trim() || tx.category;
    const notes = tx.entryKind === 'ledger' ? 'ledger' : null;
    await sql`
      INSERT INTO public.transactions (
        id, user_id, date, month_key, description, merchant, ref_no,
        amount, type, category, source, notes, manual_category, created_at
      )
      VALUES (
        ${tx.id},
        ${userId},
        ${tx.date},
        ${tx.monthKey},
        ${desc},
        ${merchant},
        '',
        ${Number(Number(tx.amount).toFixed(2))},
        ${tx.type},
        ${tx.category},
        'manual',
        ${notes},
        true,
        ${tx.createdAt ?? new Date().toISOString()}
      )
      ON CONFLICT (user_id, id) DO UPDATE SET
        date = EXCLUDED.date,
        month_key = EXCLUDED.month_key,
        description = EXCLUDED.description,
        merchant = EXCLUDED.merchant,
        amount = EXCLUDED.amount,
        type = EXCLUDED.type,
        category = EXCLUDED.category,
        notes = EXCLUDED.notes
    `;
  }
}

async function replaceCategories(
  sql: ReturnType<typeof neon>,
  userId: string,
  categories: IncomingCategory[]
) {
  await sql`DELETE FROM public.categories WHERE user_id = ${userId}`;
  for (let i = 0; i < categories.length; i++) {
    const c = categories[i];
    await sql`
      INSERT INTO public.categories (id, user_id, name, color, is_system, sort_order)
      VALUES (${c.id}, ${userId}, ${c.name}, ${c.color}, ${Boolean(c.isSystem)}, ${i})
      ON CONFLICT (user_id, id) DO UPDATE SET
        name = EXCLUDED.name,
        color = EXCLUDED.color,
        is_system = EXCLUDED.is_system,
        sort_order = EXCLUDED.sort_order
    `;
  }
}

async function saveSettingsRow(
  sql: ReturnType<typeof neon>,
  userId: string,
  lastBackupAt: string | null,
  extra: Record<string, unknown>
) {
  await sql`
    INSERT INTO public.settings (user_id, theme_preference, last_backup_at, csv_presets, updated_at)
    VALUES (${userId}, 'light', ${lastBackupAt}, ${JSON.stringify(extra)}::jsonb, now())
    ON CONFLICT (user_id) DO UPDATE SET
      last_backup_at = EXCLUDED.last_backup_at,
      csv_presets = EXCLUDED.csv_presets,
      updated_at = now()
  `;
}

export default async function handler(req: ApiRequest, res: ServerResponse) {
  const secret = process.env.AUTH_SECRET ?? '';
  const databaseUrl = process.env.DATABASE_URL ?? '';

  if (!secret || !databaseUrl) {
    return sendJson(res, 500, {
      error: 'Server is missing AUTH_SECRET or DATABASE_URL.',
    });
  }

  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[COOKIE_NAME];
  const session = token ? verifyToken(token, secret) : null;
  if (!session) {
    return sendJson(res, 401, { error: 'Unauthorized' });
  }

  try {
    const sql = neon(databaseUrl);
    const userId = await resolveUserId(sql, session.email);

    if (req.method === 'GET') {
      const [txRows, catRows, settingsRows] = await Promise.all([
        sql`
          SELECT id, date::text, month_key, description, merchant, amount, type, category, notes, created_at
          FROM public.transactions
          WHERE user_id = ${userId}
          ORDER BY date DESC, created_at DESC
        `,
        sql`
          SELECT id, name, color, is_system
          FROM public.categories
          WHERE user_id = ${userId}
          ORDER BY sort_order ASC, name ASC
        `,
        sql`
          SELECT last_backup_at, csv_presets
          FROM public.settings
          WHERE user_id = ${userId}
          LIMIT 1
        `,
      ]);

      const settingsRow = (settingsRows as Array<{
        last_backup_at: string | null;
        csv_presets: Record<string, unknown> | null;
      }>)[0];
      const extra =
        settingsRow?.csv_presets && typeof settingsRow.csv_presets === 'object' && !Array.isArray(settingsRow.csv_presets)
          ? settingsRow.csv_presets
          : {};

      const hiddenIds = new Set<string>(
        Array.isArray(extra.hiddenCategoryIds) ? (extra.hiddenCategoryIds as string[]) : []
      );
      const excludeIds = new Set<string>(
        Array.isArray(extra.excludeFromSpendCategoryIds)
          ? (extra.excludeFromSpendCategoryIds as string[])
          : []
      );
      const directions =
        extra.categoryDirections && typeof extra.categoryDirections === 'object'
          ? (extra.categoryDirections as Record<string, 'DR' | 'CR'>)
          : {};

      const transactions = (
        txRows as Array<{
          id: string;
          date: string;
          month_key: string;
          description: string;
          merchant: string;
          amount: string | number;
          type: 'DR' | 'CR';
          category: string;
          notes: string | null;
          created_at: string;
        }>
      ).map((r) => {
        const isLedger = r.notes === 'ledger' || r.id.startsWith('tx|');
        return {
          id: r.id,
          date: String(r.date).slice(0, 10),
          monthKey: r.month_key,
          amount: Number(r.amount),
          type: r.type,
          category: r.category,
          createdAt: r.created_at,
          ...(isLedger
            ? {
                entryKind: 'ledger' as const,
                description: r.merchant || r.description || '',
              }
            : {}),
        };
      });

      const categories = (
        catRows as Array<{
          id: string;
          name: string;
          color: string;
          is_system: boolean;
        }>
      ).map((c) => ({
        id: c.id,
        name: c.name,
        color: c.color,
        isSystem: c.is_system,
        hidden: hiddenIds.has(c.id),
        excludeFromSpend: excludeIds.has(c.id),
        direction: directions[c.id],
      }));

      return sendJson(res, 200, {
        transactions,
        categories,
        investments: Array.isArray(extra.investments) ? extra.investments : null,
        settings: {
          lastBackupAt: settingsRow?.last_backup_at ?? undefined,
          includeWealthInSpent: extra.includeWealthInSpent === true,
        },
        hasRemoteSettings: Boolean(settingsRow),
      });
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const action = String(body.action ?? '');

      if (action === 'saveMonth') {
        const monthKey = String(body.monthKey ?? '');
        const txs = Array.isArray(body.transactions) ? (body.transactions as IncomingTx[]) : [];
        if (!/^\d{4}-\d{2}$/.test(monthKey)) {
          return sendJson(res, 400, { error: 'Invalid monthKey' });
        }
        await sql`
          DELETE FROM public.transactions
          WHERE user_id = ${userId}
            AND month_key = ${monthKey}
            AND id LIKE 'monthly|%'
        `;
        await upsertTransactions(sql, userId, txs);
        return sendJson(res, 200, { ok: true });
      }

      if (action === 'saveCategories') {
        const cats = Array.isArray(body.categories) ? (body.categories as IncomingCategory[]) : [];
        const updatedTxs = Array.isArray(body.updatedTransactions)
          ? (body.updatedTransactions as IncomingTx[])
          : [];
        await replaceCategories(sql, userId, cats);
        if (updatedTxs.length > 0) {
          await upsertTransactions(sql, userId, updatedTxs);
        }
        return sendJson(res, 200, { ok: true });
      }

      if (action === 'saveSettings') {
        const lastBackupAt =
          typeof body.lastBackupAt === 'string' ? body.lastBackupAt : null;
        const extra =
          body.extra && typeof body.extra === 'object'
            ? (body.extra as Record<string, unknown>)
            : {};
        await saveSettingsRow(sql, userId, lastBackupAt, extra);
        return sendJson(res, 200, { ok: true });
      }

      if (action === 'replaceAll') {
        const txs = Array.isArray(body.transactions) ? (body.transactions as IncomingTx[]) : [];
        const cats = Array.isArray(body.categories) ? (body.categories as IncomingCategory[]) : [];
        const lastBackupAt =
          typeof body.lastBackupAt === 'string' ? body.lastBackupAt : null;
        const extra =
          body.extra && typeof body.extra === 'object'
            ? (body.extra as Record<string, unknown>)
            : {};
        await sql`DELETE FROM public.transactions WHERE user_id = ${userId}`;
        await replaceCategories(sql, userId, cats);
        await upsertTransactions(sql, userId, txs);
        await saveSettingsRow(sql, userId, lastBackupAt, extra);
        return sendJson(res, 200, { ok: true });
      }

      return sendJson(res, 400, { error: 'Unknown action' });
    }

    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Database error';
    return sendJson(res, 500, { error: message });
  }
}
