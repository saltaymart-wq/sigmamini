import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseClients';
import { getEffectiveClusterSecret, isValidPhone, normalizePhone, normalizeUsername } from '@/lib/security';
import {
  computePhoneHmac,
  decryptPhone,
  encryptPhoneDeterministic,
  getPhoneLookupValues
} from '@/lib/cryptoPhone';
import {
  getEffectiveCreatorQuota,
  getPlatformQuotaConfig,
  reconcileCreatorBotInstances,
  selectBestWorkerNode
} from '@/lib/clusterScheduler';

export const maxDuration = 25;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const phone = normalizePhone(body.phone || body.number);
    const mode = String(body.mode || 'tenant').toLowerCase() === 'pool' ? 'pool' : 'tenant';
    const username = normalizeUsername(body.username);
    const force = Boolean(body.force);
    const cookieRef = normalizeUsername(req.cookies.get('sigma_ref')?.value || '');
    const explicitRef = normalizeUsername(body.refCode || '');
    let refCode = explicitRef || cookieRef || (mode === 'pool' && username ? username : '');

    if (!isValidPhone(phone)) {
      return NextResponse.json({
        success: false,
        error: 'Valid WhatsApp number with country code daalein (e.g. 923001234567).'
      }, { status: 400 });
    }

    const secret = getEffectiveClusterSecret();
    if (!secret) {
      return NextResponse.json({ success: false, error: 'Server CLUSTER_SECRET missing.' }, { status: 500 });
    }

    const admin = getSupabaseAdmin();

    // Clean up stale pairing locks older than 75 seconds so failed pairs never waste creator slots
    const staleCutoff = new Date(Date.now() - 75 * 1000).toISOString();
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
      referred_by?: string | null;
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

      // If this creator signed up via another creator's referral link, credit their referrer when they connect their bot
      if ((!refCode || refCode === c.username) && c.referred_by) {
        const parentRef = normalizeUsername(c.referred_by);
        if (parentRef && parentRef !== c.username) {
          refCode = parentRef;
        }
      }

      const quotaSettings = await getPlatformQuotaConfig();
      const { isPro, isUnlimited, maxPairs: allowedPairs } = getEffectiveCreatorQuota(c, quotaSettings);
      if (!isUnlimited && allowedPairs <= 0) {
        const remaining = Math.max(0, quotaSettings.proReferralsRequired - (c.verified_referrals_count || 0));
        return NextResponse.json({
          success: false,
          code: 'PRO_REQUIRED',
          error: `Is creator ke slots 0 hain ya account disabled hai. PRO unlock karne ke liye ${remaining} aur connected referrals chahiye.`
        }, { status: 403 });
      }

      // Reconcile against live worker sockets so disconnected WhatsApp sessions release slot immediately
      const activeList = await reconcileCreatorBotInstances(c.id);
      const alreadyOwnedSamePhone = activeList.some((b) => decryptPhone(b.phone_number) === phone);

      if (!alreadyOwnedSamePhone && !isUnlimited && activeList.length >= allowedPairs) {
        const remaining = Math.max(0, quotaSettings.proReferralsRequired - (c.verified_referrals_count || 0));
        const upgradeNote = !isPro
          ? ` Free plan par ${quotaSettings.freeMaxBots} custom bot milta hai — purana disconnect karne ke liye /admin${c.username} kholein ya ${quotaSettings.proMaxBots} PRO bots ke liye ${remaining} aur referrals earn karein!`
          : ' Naya number lagane ke liye admin panel se purana bot disconnect karein.';
        return NextResponse.json({
          success: false,
          code: 'QUOTA_EXCEEDED',
          error: `Is creator ke ${allowedPairs}/${allowedPairs} bot slots abhi live connected hain.${upgradeNote}`
        }, { status: 403 });
      }
    }

    const encPhone = encryptPhoneDeterministic(phone);
    const phoneHmac = computePhoneHmac(phone);
    const lookupPhones = getPhoneLookupValues(phone);

    // Check if phone is already paired on a worker so we reuse/clean same node if force re-pairing
    const { data: existingPhoneRow } = await admin
      .from('bot_instances')
      .select('id, phone_number, worker_node_id, creator_id')
      .in('phone_number', lookupPhones)
      .maybeSingle();

    const worker = await selectBestWorkerNode();
    if (!worker) {
      return NextResponse.json({
        success: false,
        error: 'Abhi sabhi Mini Bot worker servers full ya offline hain, thori dair baad try karein.'
      }, { status: 503 });
    }

    // Backfill channel_jid automatically if creator added channel_link before CLUSTER_SECRET resolved it
    if (creatorRecord && creatorRecord.channel_link && !creatorRecord.channel_jid) {
      try {
        const chRes = await fetch(
          `${worker.base_url.replace(/\/+$/, '')}/api/resolve-channel?url=${encodeURIComponent(creatorRecord.channel_link)}`,
          { signal: AbortSignal.timeout(8000), cache: 'no-store' }
        );
        const chData = await chRes.json().catch(() => null);
        if (chRes.ok && chData?.jid) {
          creatorRecord.channel_jid = String(chData.jid);
          if (chData.name) creatorRecord.channel_name = String(chData.name);
          await admin
            .from('creators')
            .update({ channel_jid: creatorRecord.channel_jid, channel_name: creatorRecord.channel_name })
            .eq('id', creatorRecord.id);
        }
      } catch {
        // Non-blocking fallback
      }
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
              ownerNumber: decryptPhone(creatorRecord.owner_number),
              menuPicUrl: creatorRecord.menu_pic_url,
              channelLink: creatorRecord.channel_link,
              channelJid: creatorRecord.channel_jid,
              channelName: creatorRecord.bot_name
            }
          : null
      }),
      signal: AbortSignal.timeout(24000)
    });

    const pairData = await pairRes.json().catch(() => ({}));
    if (!pairRes.ok || !pairData?.pairingCode) {
      const isConflict = pairRes.status === 409;
      return NextResponse.json({
        success: false,
        alreadyConnected: isConflict,
        error: pairData?.error || 'Worker server pairing code generate nahi kar saka.'
      }, { status: pairRes.status >= 400 ? pairRes.status : 502 });
    }

    // Remove legacy plaintext duplicate if migrating an old phone row to PBKDF2 ciphertext
    if (existingPhoneRow?.id && existingPhoneRow.phone_number !== encPhone) {
      await admin.from('bot_instances').delete().eq('id', existingPhoneRow.id);
    }

    const instancePayload: Record<string, unknown> = {
      phone_number: encPhone,
      phone_hmac: phoneHmac,
      creator_id: creatorRecord?.id || existingPhoneRow?.creator_id || null,
      worker_node_id: worker.id.startsWith('env-') ? null : worker.id,
      pending_referral: refCode || null,
      status: 'pairing',
      updated_at: new Date().toISOString()
    };

    const { error: upsertErr } = await admin.from('bot_instances').upsert(instancePayload, { onConflict: 'phone_number' });
    if (upsertErr && /column.*phone_hmac.*does not exist/i.test(upsertErr.message)) {
      delete instancePayload.phone_hmac;
      await admin.from('bot_instances').upsert(instancePayload, { onConflict: 'phone_number' });
    }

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
