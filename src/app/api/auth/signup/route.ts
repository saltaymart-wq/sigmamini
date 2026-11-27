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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const username = normalizeUsername(body.username);
    const botName = String(body.botName || 'SIGMA MD').trim().slice(0, 48) || 'SIGMA MD';
    const ownerName = String(body.ownerName || 'Bot Owner').trim().slice(0, 48) || 'Bot Owner';
    const ownerNumber = normalizePhone(body.ownerNumber);
    const menuPicUrl = sanitizeMenuPicUrl(body.menuPicUrl);
    const { jid: chJid, canonicalUrl: chLink } = extractChannelCodeOrJid(body.channelLink);
    const rawRef = normalizeUsername(body.referralCode || req.cookies.get('sigma_ref')?.value || '');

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

    const { error: insertErr } = await admin.from('creators').insert({
      id: createdAuth.user.id,
      username,
      email,
      bot_name: botName,
      owner_name: ownerName,
      owner_number: ownerNumber,
      menu_pic_url: menuPicUrl,
      channel_link: chLink || '',
      channel_jid: chJid || '',
      channel_name: botName,
      plan: 'free',
      max_pairs: 1,
      verified_referrals_count: 0,
      referred_by: validReferrer
    });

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
