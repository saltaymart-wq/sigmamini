import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseClients';
import { isValidPhone, normalizePhone, normalizeUsername } from '@/lib/security';
import { selectBestWorkerNode } from '@/lib/clusterScheduler';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const phone = normalizePhone(body.phone || body.number);
    const mode = String(body.mode || 'tenant').toLowerCase() === 'pool' ? 'pool' : 'tenant';
    const username = normalizeUsername(body.username);
    const force = Boolean(body.force);
    const cookieRef = normalizeUsername(req.cookies.get('sigma_ref')?.value || '');
    const explicitRef = normalizeUsername(body.refCode || '');
    const refCode = explicitRef || cookieRef || (mode === 'pool' && username ? username : '');

    if (!isValidPhone(phone)) {
      return NextResponse.json({
        success: false,
        error: 'Valid WhatsApp number with country code daalein (e.g. 923001234567).'
      }, { status: 400 });
    }

    const secret = process.env.CLUSTER_SECRET || '';
    if (!secret) {
      return NextResponse.json({ success: false, error: 'Server CLUSTER_SECRET missing.' }, { status: 500 });
    }

    const admin = getSupabaseAdmin();

    // Clean up stale pairing locks older than 3 minutes so failed pairs never waste creator slots
    const staleCutoff = new Date(Date.now() - 3 * 60 * 1000).toISOString();
    await admin
      .from('bot_instances')
      .delete()
      .eq('status', 'pairing')
      .lt('updated_at', staleCutoff);

    let creatorRecord: {
      id: string;
      username: string;
      bot_name: string;
      owner_name: string;
      owner_number: string;
      menu_pic_url: string;
      channel_link: string;
      channel_jid: string;
      channel_name: string;
      plan: string;
      max_pairs: number;
      verified_referrals_count: number;
      is_suspended: boolean;
    } | null = null;

    if (mode === 'tenant' && username) {
      const { data: c } = await admin
        .from('creators')
        .select('*')
        .eq('username', username)
        .maybeSingle();

      if (!c || c.is_suspended) {
        return NextResponse.json({ success: false, error: 'Creator bot site not found.' }, { status: 404 });
      }
      creatorRecord = c;

      if (c.max_pairs <= 0 || c.plan !== 'pro') {
        const remaining = Math.max(0, 15 - (c.verified_referrals_count || 0));
        return NextResponse.json({
          success: false,
          code: 'PRO_REQUIRED',
          error: `Ye creator abhi Free Plan (0/8 bots) par hai. PRO unlock karne ke liye ${remaining} aur connected referrals chahiye, ya visitor Public Free Pool se pair kar sakta hai.`
        }, { status: 403 });
      }

      // Check existing bots under this creator
      const { data: existingBots } = await admin
        .from('bot_instances')
        .select('phone_number, status')
        .eq('creator_id', c.id)
        .in('status', ['pairing', 'connected']);

      const activeList = existingBots || [];
      const alreadyOwnedSamePhone = activeList.some((b) => b.phone_number === phone);

      if (!alreadyOwnedSamePhone && activeList.length >= c.max_pairs) {
        return NextResponse.json({
          success: false,
          code: 'QUOTA_EXCEEDED',
          error: `Is creator ke ${c.max_pairs}/${c.max_pairs} PRO bot slots full hain. Naya number lagane ke liye admin panel se purana bot disconnect karein.`
        }, { status: 403 });
      }
    }

    // Check if phone is already paired on a worker so we reuse/clean same node if force re-pairing
    const { data: existingPhoneRow } = await admin
      .from('bot_instances')
      .select('worker_node_id, creator_id')
      .eq('phone_number', phone)
      .maybeSingle();

    const worker = await selectBestWorkerNode();
    if (!worker) {
      return NextResponse.json({
        success: false,
        error: 'Abhi sabhi Mini Bot worker servers full ya offline hain, thori dair baad try karein.'
      }, { status: 503 });
    }

    const pairRes = await fetch(`${worker.base_url.replace(/\/+$/, '')}/internal/pair-tenant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-cluster-secret': secret
      },
      body: JSON.stringify({
        secret,
        phone,
        force: force || Boolean(existingPhoneRow),
        creatorId: creatorRecord?.id || null,
        pendingReferral: refCode || null,
        tenantConfig: creatorRecord
          ? {
              creatorId: creatorRecord.id,
              username: creatorRecord.username,
              botName: creatorRecord.bot_name,
              ownerName: creatorRecord.owner_name,
              ownerNumber: creatorRecord.owner_number,
              menuPicUrl: creatorRecord.menu_pic_url,
              channelLink: creatorRecord.channel_link,
              channelJid: creatorRecord.channel_jid,
              channelName: creatorRecord.channel_name || creatorRecord.bot_name
            }
          : null
      }),
      signal: AbortSignal.timeout(24000)
    });

    const pairData = await pairRes.json().catch(() => ({}));
    if (!pairRes.ok || !pairData?.pairingCode) {
      return NextResponse.json({
        success: false,
        error: pairData?.error || 'Worker server pairing code generate nahi kar saka.'
      }, { status: pairRes.status >= 400 ? pairRes.status : 502 });
    }

    await admin.from('bot_instances').upsert({
      phone_number: phone,
      creator_id: creatorRecord?.id || existingPhoneRow?.creator_id || null,
      worker_node_id: worker.id.startsWith('env-') ? null : worker.id,
      pending_referral: refCode || null,
      status: 'pairing',
      updated_at: new Date().toISOString()
    }, { onConflict: 'phone_number' });

    const cleanCode = String(pairData.pairingCode).replace(/[^A-Za-z0-9]/g, '');
    const formattedCode = cleanCode.match(/.{1,4}/g)?.join('-') || cleanCode;

    return NextResponse.json({
      success: true,
      phone,
      pairingCode: formattedCode,
      cleanCode,
      workerId: worker.id,
      botName: creatorRecord?.bot_name || 'SIGMA MINI BOT'
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Pairing error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
