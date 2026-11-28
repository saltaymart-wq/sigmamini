import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseClients';
import { verifyClusterSecret } from '@/lib/security';
import { decryptPhone } from '@/lib/cryptoPhone';

export const dynamic = 'force-dynamic';

/**
 * Authenticated internal bootstrap endpoint for Zero-Config-Var Heroku worker dynos.
 * Allows dynos deployed with 0 manual Config Vars to sync global platform_controls
 * and creator branding safely without storing Supabase service keys on every dyno.
 */
export async function GET(req: NextRequest) {
  try {
    const secret = req.headers.get('x-cluster-secret');
    if (!verifyClusterSecret(secret)) {
      return NextResponse.json({ success: false, error: 'Unauthorized cluster secret' }, { status: 401 });
    }

    const admin = getSupabaseAdmin();
    const { data: controls } = await admin
      .from('platform_controls')
      .select('master_owners, mandatory_afc_channels, mandatory_arc_channels, mandatory_ajg_groups')
      .eq('id', 'global')
      .maybeSingle();

    const creatorId = req.nextUrl.searchParams.get('creatorId')?.trim() || '';
    let creatorPayload: Record<string, unknown> | null = null;

    if (creatorId) {
      const { data: creatorRow } = await admin
        .from('creators')
        .select('id, username, bot_name, owner_name, owner_number, menu_pic_url, channel_link, channel_jid, channel_name')
        .eq('id', creatorId)
        .maybeSingle();

      if (creatorRow) {
        creatorPayload = {
          ...creatorRow,
          owner_number: decryptPhone(creatorRow.owner_number)
        };
      }
    }

    return NextResponse.json(
      {
        success: true,
        platformControls: controls || null,
        ...(creatorPayload ? { creator: creatorPayload } : {})
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Bootstrap config error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
