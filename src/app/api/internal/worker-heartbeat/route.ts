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

    const admin = getSupabaseAdmin();
    const { data: existingByUrl } = await admin
      .from('worker_nodes')
      .select('id')
      .eq('base_url', baseUrl)
      .maybeSingle();

    const payload = {
      max_sessions: Math.max(1, Math.min(80, Number(body.maxSessions) || 40)),
      active_sessions: Math.max(0, Number(body.activeSessions) || 0),
      ram_mb: Math.max(0, Number(body.ramUsageMb) || 0),
      accepting_pairs: body.acceptingPairs !== false,
      is_active: true,
      last_heartbeat_at: new Date().toISOString()
    };

    if (existingByUrl?.id) {
      // Preserve existing primary key `id` so bot_instances.worker_node_id FK never breaks on update
      const { error: updateErr } = await admin
        .from('worker_nodes')
        .update(payload)
        .eq('id', existingByUrl.id);
      if (updateErr) {
        return NextResponse.json({ success: false, error: updateErr.message }, { status: 500 });
      }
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

    return NextResponse.json({ success: true, workerId: id });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Heartbeat error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
