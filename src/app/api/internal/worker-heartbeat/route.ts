import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseClients';
import { isSafeHttpUrl, verifyClusterSecret } from '@/lib/security';

function deriveUniqueWorkerId(baseUrl: string, rawWorkerId: unknown): string {
  const urlSlug = baseUrl
    .replace(/^https?:\/\//i, '')
    .split('/')[0]
    .split('.')[0]
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 48);
  const candidate = String(rawWorkerId || '').trim().slice(0, 48);
  // Avoid generic 'mini-1' collisions when scaling to 100 dynos without HEROKU_APP_NAME
  if (!candidate || (candidate === 'mini-1' && !baseUrl.includes('sigmaminibot-8fdafb0f00ef'))) {
    return urlSlug || `w-${crypto.createHash('sha1').update(baseUrl).digest('hex').slice(0, 10)}`;
  }
  return candidate;
}

const warmHeartbeatCache = new Map<string, {
  ts: number;
  active: number;
  accepting: boolean;
  workerId: string;
}>();

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const secret = body.secret || req.headers.get('x-cluster-secret');
    if (!verifyClusterSecret(secret)) {
      return NextResponse.json({ success: false, error: 'Unauthorized cluster secret' }, { status: 401 });
    }

    const baseUrl = String(body.baseUrl || '').trim().replace(/\/+$/, '');
    if (!isSafeHttpUrl(baseUrl)) {
      return NextResponse.json({ success: false, error: 'Valid baseUrl required.' }, { status: 400 });
    }

    const maxSessions = Math.max(1, Math.min(80, Number(body.maxSessions) || 40));
    const activeSessions = Math.max(0, Number(body.activeSessions) || 0);
    const ramMb = Math.max(0, Number(body.ramUsageMb) || 0);
    const acceptingPairs = body.acceptingPairs !== false;

    const now = Date.now();
    const cached = warmHeartbeatCache.get(baseUrl);
    if (
      cached &&
      now - cached.ts < 10 * 60 * 1000 &&
      cached.active === activeSessions &&
      cached.accepting === acceptingPairs
    ) {
      return NextResponse.json({ success: true, workerId: cached.workerId, skipped: 'throttled' });
    }

    const admin = getSupabaseAdmin();
    const payload = {
      max_sessions: maxSessions,
      active_sessions: activeSessions,
      ram_mb: ramMb,
      accepting_pairs: acceptingPairs,
      is_active: true,
      last_heartbeat_at: new Date().toISOString()
    };

    if (cached?.workerId) {
      const { error: cachedUpdateErr } = await admin
        .from('worker_nodes')
        .update(payload)
        .eq('id', cached.workerId);
      if (!cachedUpdateErr) {
        warmHeartbeatCache.set(baseUrl, { ts: now, active: activeSessions, accepting: acceptingPairs, workerId: cached.workerId });
        return NextResponse.json({ success: true, workerId: cached.workerId });
      }
    }

    const { data: existingByUrl } = await admin
      .from('worker_nodes')
      .select('id')
      .eq('base_url', baseUrl)
      .maybeSingle();

    if (existingByUrl?.id) {
      // Preserve existing primary key `id` so bot_instances.worker_node_id FK never breaks on update
      const { error: updateErr } = await admin
        .from('worker_nodes')
        .update(payload)
        .eq('id', existingByUrl.id);
      if (updateErr) {
        return NextResponse.json({ success: false, error: updateErr.message }, { status: 500 });
      }
      warmHeartbeatCache.set(baseUrl, { ts: now, active: activeSessions, accepting: acceptingPairs, workerId: existingByUrl.id });
      return NextResponse.json({ success: true, workerId: existingByUrl.id });
    }

    let id = deriveUniqueWorkerId(baseUrl, body.workerId);

    // Ensure id never collides on primary key with a different base_url
    const { data: existingById } = await admin
      .from('worker_nodes')
      .select('id, base_url')
      .eq('id', id)
      .maybeSingle();

    if (existingById && String(existingById.base_url).replace(/\/+$/, '') !== baseUrl) {
      id = `w-${crypto.createHash('sha1').update(baseUrl).digest('hex').slice(0, 12)}`;
    }

    const { error: upsertErr } = await admin.from('worker_nodes').upsert({
      id,
      base_url: baseUrl,
      ...payload
    }, { onConflict: 'base_url' });

    if (upsertErr) {
      return NextResponse.json({ success: false, error: upsertErr.message }, { status: 500 });
    }

    warmHeartbeatCache.set(baseUrl, { ts: now, active: activeSessions, accepting: acceptingPairs, workerId: id });
    return NextResponse.json({ success: true, workerId: id });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Heartbeat error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
