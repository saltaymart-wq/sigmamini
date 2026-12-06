import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getSupabaseAnonKey, getSupabaseUrl } from '@/lib/supabaseClients';

export const runtime = 'edge';

const DEFAULT_MINI_WORKER_NODES =
  'https://sigmaminibot-8fdafb0f00ef.herokuapp.com,https://sigmamd1-e9ba2ddb7952.herokuapp.com,https://sigmamd2-dac52d0ec315.herokuapp.com,https://sigmamd3-742ea8059ac5.herokuapp.com,https://sigmamd4-3210191dd5b7.herokuapp.com,https://sigmamd5-eeb628662210.herokuapp.com,https://sigmamd6-d1980316af94.herokuapp.com,https://sigmamd7-ac6c1ce80134.herokuapp.com,https://sigmamd8-5a26c622514b.herokuapp.com,https://saqibmd9-ce63fbf0652a.herokuapp.com,https://saqibmd10-576e7bfc2db7.herokuapp.com,https://sigmamd11-da6327734ba1.herokuapp.com,https://sihmdmd12-f8ea58cbb097.herokuapp.com,https://sigmamd13-2486f545961f.herokuapp.com,https://sigmmd14-8543a0648b86.herokuapp.com,https://saqibmd15-628cabe638c0.herokuapp.com,https://sigmamd16-c00d15ff8c04.herokuapp.com,https://sigmamd17-84dcd8aa20f4.herokuapp.com,https://sigmamd18-f07152e853b0.herokuapp.com,https://sigmamd19-d0a4e0873c5a.herokuapp.com,https://sigmamd20-a30563efa030.herokuapp.com,https://sigmamd21-1624ab74c49d.herokuapp.com,https://sigmamd22-06b51f5e22f3.herokuapp.com,https://sigmamd23-a0cf0f49bfe6.herokuapp.com,https://sigmamd24-df0e0cd41a90.herokuapp.com,https://sigmamd26-8fbba774768e.herokuapp.com,https://sigdmamd28-bfcf8eb47785.herokuapp.com,https://sigmamd29-342173701de1.herokuapp.com';

const DEFAULT_QUOTA = {
  freeMaxBots: 1,
  proMaxBots: 8,
  proReferralsRequired: 15
};

function getFallbackEnvUrls(): string[] {
  const raw = process.env.MINI_WORKER_NODES || DEFAULT_MINI_WORKER_NODES;
  return raw
    .split(/[\s,]+/)
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter((u) => /^https?:\/\//i.test(u));
}

export async function GET() {
  try {
    const url = getSupabaseUrl();
    const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || getSupabaseAnonKey()).trim();
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const [{ data: dbNodes }, { data: quotaRow }] = await Promise.all([
      supabase
        .from('worker_nodes')
        .select('id, base_url, max_sessions, active_sessions, ram_mb, accepting_pairs, is_active, last_heartbeat_at')
        .eq('is_active', true)
        .order('active_sessions', { ascending: true })
        .limit(500),
      supabase
        .from('platform_controls')
        .select('free_max_bots, pro_max_bots, pro_referrals_required')
        .eq('id', 'global')
        .maybeSingle()
    ]);

    const dedupMap = new Map<string, {
      id: string;
      base_url: string;
      max_sessions: number;
      active_sessions: number;
      ram_mb: number;
      accepting_pairs: boolean;
    }>();

    for (const n of Array.isArray(dbNodes) ? dbNodes : []) {
      const cleanUrl = String(n.base_url || '')
        .trim()
        .replace(/\/+$/, '')
        .replace(/^http:\/\/([^/]*\.herokuapp\.com)$/i, 'https://$1');
      if (!cleanUrl) continue;
      const existing = dedupMap.get(cleanUrl);
      const nextActive = Number(n.active_sessions || 0);
      if (!existing || nextActive > existing.active_sessions) {
        dedupMap.set(cleanUrl, {
          id: String(n.id || ''),
          base_url: cleanUrl,
          max_sessions: Number(n.max_sessions || 40),
          active_sessions: nextActive,
          ram_mb: Number(n.ram_mb || 0),
          accepting_pairs: n.accepting_pairs !== false
        });
      }
    }

    const nodes = Array.from(dedupMap.values());
    const known = new Set(nodes.map((n) => n.base_url));
    for (const [idx, envUrl] of getFallbackEnvUrls().entries()) {
      if (!known.has(envUrl)) {
        nodes.push({
          id: `env-mini-${idx + 1}`,
          base_url: envUrl,
          max_sessions: 40,
          active_sessions: 0,
          ram_mb: 0,
          accepting_pairs: true
        });
      }
    }

    const totalCapacity = nodes.reduce((sum, n) => sum + (n.max_sessions || 40), 0);
    const totalActive = nodes.reduce((sum, n) => sum + (n.active_sessions || 0), 0);
    const poolWorkers = nodes
      .filter((n) => n.accepting_pairs && n.active_sessions < n.max_sessions && n.base_url)
      .sort((a, b) => (a.active_sessions - b.active_sessions) || (a.ram_mb - b.ram_mb))
      .slice(0, 8)
      .map((n) => n.base_url);

    const quotaSettings = quotaRow
      ? {
          freeMaxBots: Math.max(0, Math.min(500, Number(quotaRow.free_max_bots ?? DEFAULT_QUOTA.freeMaxBots))),
          proMaxBots: Math.max(1, Math.min(500, Number(quotaRow.pro_max_bots ?? DEFAULT_QUOTA.proMaxBots))),
          proReferralsRequired: Math.max(1, Math.min(500, Number(quotaRow.pro_referrals_required ?? DEFAULT_QUOTA.proReferralsRequired)))
        }
      : { ...DEFAULT_QUOTA };

    return NextResponse.json(
      {
        success: true,
        totalNodes: nodes.length,
        totalCapacity,
        totalActive,
        quotaSettings,
        poolWorkers
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600'
        }
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Stats error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
