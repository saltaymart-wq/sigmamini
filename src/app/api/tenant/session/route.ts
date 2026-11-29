import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedCreatorFromRequest, getSupabaseAdmin } from '@/lib/supabaseClients';
import { fetchWithClusterSecretFallback, isMasterAdminEmail, normalizePhone } from '@/lib/security';
import { decryptPhone, getPhoneLookupValues } from '@/lib/cryptoPhone';

export async function POST(req: NextRequest) {
  try {
    const authUser = await getAuthenticatedCreatorFromRequest(req.headers.get('authorization'));
    if (!authUser) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }

    const body = await req.json();
    const botId = String(body.botId || '').trim();
    const phone = normalizePhone(body.phone);

    const admin = getSupabaseAdmin();
    const query = admin.from('bot_instances').select('id, creator_id, phone_number, worker_node_id');
    const { data: bot } = botId
      ? await query.eq('id', botId).maybeSingle()
      : await query.in('phone_number', getPhoneLookupValues(phone)).maybeSingle();

    if (!bot) {
      return NextResponse.json({ success: false, error: 'Bot instance not found.' }, { status: 404 });
    }

    if (bot.creator_id !== authUser.id && !isMasterAdminEmail(authUser.email)) {
      return NextResponse.json({ success: false, error: 'Access denied.' }, { status: 403 });
    }

    const plainPhone = decryptPhone(bot.phone_number);

    if (bot.worker_node_id && plainPhone) {
      const { data: worker } = await admin
        .from('worker_nodes')
        .select('base_url')
        .eq('id', bot.worker_node_id)
        .maybeSingle();

      if (worker?.base_url) {
        await fetchWithClusterSecretFallback(
          `${String(worker.base_url).replace(/\/+$/, '')}/internal/session-disconnect`,
          (clusterSecret) => ({
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-cluster-secret': clusterSecret
            },
            body: JSON.stringify({ secret: clusterSecret, phone: plainPhone }),
            signal: AbortSignal.timeout(5000)
          })
        ).catch(() => {});
      }
    }

    await admin
      .from('bot_instances')
      .update({ status: 'disconnected', updated_at: new Date().toISOString() })
      .eq('id', bot.id);

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Disconnect failed';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
