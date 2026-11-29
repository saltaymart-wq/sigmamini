import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseClients';
import {
  isValidPhone,
  isValidUsername,
  normalizePhone,
  normalizeUsername,
  extractChannelCodeOrJid,
  sanitizeMenuPicUrl
} from '@/lib/security';
import { checkRateLimit } from '@/lib/rateLimit';
import { encryptPhone, computePhoneHmac } from '@/lib/cryptoPhone';
import { getPlatformQuotaConfig } from '@/lib/clusterScheduler';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const username = normalizeUsername(body.username);
    const botName = String(body.botName || `${(username || 'BOT').toUpperCase()} BOT`).trim().slice(0, 48) || 'BOT';
    const ownerName = String(body.ownerName || 'Bot Owner').trim().slice(0, 48) || 'Bot Owner';
    const ownerNumber = normalizePhone(body.ownerNumber);
    const menuPicUrl = sanitizeMenuPicUrl(body.menuPicUrl);
    const { jid: chJid, canonicalUrl: chLink } = extractChannelCodeOrJid(body.channelLink);
    const rawRef = normalizeUsername(body.referralCode || req.cookies.get('sigma_ref')?.value || '');
    const deviceId = String(body.deviceId || '').trim().slice(0, 120);

    const clientIp = req.headers.get('cf-connecting-ip')
      || req.headers.get('x-real-ip')
      || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
      || '127.0.0.1';

    // Anti-Spam / Rate Limiting: max 6 signup requests per 10 minutes per IP
    const rl = checkRateLimit(`signup_${clientIp}`, 6, 600);
    if (!rl.allowed) {
      return NextResponse.json({
        success: false,
        error: `Too many signup attempts. Please wait ${rl.resetInSec}s before trying again.`
      }, { status: 429 });
    }

    if (!email || !email.includes('@')) {
      return NextResponse.json({ success: false, error: 'Valid email address required.' }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ success: false, error: 'Password must be at least 6 characters.' }, { status: 400 });
    }
    if (!isValidUsername(username)) {
      return NextResponse.json({
        success: false,
        error: 'Username must be 3-24 lowercase characters (a-z, 0-9, -, _) and cannot be a reserved route.'
      }, { status: 400 });
    }
    if (!isValidPhone(ownerNumber)) {
      return NextResponse.json({
        success: false,
        error: 'Valid WhatsApp Owner Number with country code required (e.g. 923001234567).'
      }, { status: 400 });
    }

    const admin = getSupabaseAdmin();

    // 1. Anti-Abuse Check: 1 Account Per Device / IP Policy
    const { data: controls } = await admin
      .from('platform_controls')
      .select('one_account_per_ip')
      .eq('id', 'global')
      .maybeSingle();

    const enforceOnePerDevice = controls ? controls.one_account_per_ip !== false : true;

    if (enforceOnePerDevice) {
      // Check IP address duplicate
      if (clientIp && clientIp !== '127.0.0.1' && clientIp !== '::1') {
        const { count: ipCount } = await admin
          .from('creators')
          .select('id', { count: 'exact', head: true })
          .eq('registration_ip', clientIp);

        if (ipCount && ipCount > 0) {
          return NextResponse.json({
            success: false,
            error: 'Aap is device / IP address par pehle se account bana chuke hain (1 account per device policy).'
          }, { status: 403 });
        }
      }

      // Check deviceId duplicate
      if (deviceId) {
        const { count: devCount } = await admin
          .from('creators')
          .select('id', { count: 'exact', head: true })
          .eq('device_id', deviceId);

        if (devCount && devCount > 0) {
          return NextResponse.json({
            success: false,
            error: 'Aap is device par pehle se account bana chuke hain (1 account per device policy).'
          }, { status: 403 });
        }
      }
    }

    // Check username availability before creating Auth user
    const { data: existingSlug } = await admin
      .from('creators')
      .select('id')
      .eq('username', username)
      .maybeSingle();

    if (existingSlug) {
      return NextResponse.json({ success: false, error: `Username "${username}" already taken.` }, { status: 409 });
    }

    // Validate referral username if present (cannot self-refer)
    let validReferrer: string | null = null;
    if (rawRef && rawRef !== username) {
      const { data: refRow } = await admin
        .from('creators')
        .select('username')
        .eq('username', rawRef)
        .maybeSingle();
      if (refRow?.username) validReferrer = refRow.username;
    }

    // Server-side Admin creation bypasses confirmation stall while still keeping Supabase Auth passwords secure
    const { data: createdAuth, error: authErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { username, owner_name: ownerName }
    });

    if (authErr || !createdAuth?.user) {
      return NextResponse.json({
        success: false,
        error: authErr?.message || 'Account creation failed.'
      }, { status: 400 });
    }

    const phoneHmac = computePhoneHmac(ownerNumber);
    const encryptedOwner = encryptPhone(ownerNumber);

    const quotaSettings = await getPlatformQuotaConfig();

    const creatorPayload: Record<string, unknown> = {
      id: createdAuth.user.id,
      username,
      email,
      bot_name: botName,
      owner_name: ownerName,
      owner_number: encryptedOwner,
      phone_hmac: phoneHmac,
      menu_pic_url: menuPicUrl,
      channel_link: chLink || '',
      channel_jid: chJid || '',
      channel_name: botName,
      plan: quotaSettings.freeMaxBots >= 100 ? 'pro' : 'free',
      max_pairs: quotaSettings.freeMaxBots >= 100 ? 9999 : quotaSettings.freeMaxBots,
      is_unlimited: quotaSettings.freeMaxBots >= 100,
      verified_referrals_count: 0,
      referred_by: validReferrer,
      registration_ip: clientIp,
      device_id: deviceId
    };

    let { error: insertErr } = await admin.from('creators').insert(creatorPayload);

    // Selective column fallback so missing migration columns (e.g. phone_hmac before 005) never drop existing columns
    for (let attempt = 0; attempt < 3 && insertErr && /column.*does not exist/i.test(insertErr.message); attempt++) {
      const colMatch = insertErr.message.match(/column\s+["']?([a-z0-9_]+)["']?/i);
      const missingCol = colMatch?.[1];
      if (missingCol && Object.prototype.hasOwnProperty.call(creatorPayload, missingCol)) {
        delete creatorPayload[missingCol];
      } else {
        delete creatorPayload.phone_hmac;
        delete creatorPayload.registration_ip;
        delete creatorPayload.device_id;
      }
      const retry = await admin.from('creators').insert(creatorPayload);
      insertErr = retry.error;
    }

    if (insertErr) {
      // Roll back orphan auth account cleanly
      await admin.auth.admin.deleteUser(createdAuth.user.id).catch(() => {});
      return NextResponse.json({ success: false, error: insertErr.message }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      username,
      publicUrl: `/${username}`,
      adminUrl: `/admin${username}`,
      referralLink: `https://mrsaqib.me/bot?ref=${username}`
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Signup error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
