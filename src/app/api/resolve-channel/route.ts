import { NextRequest, NextResponse } from 'next/server';
import { extractChannelCodeOrJid, fetchWithClusterSecretFallback, getEffectiveClusterSecret } from '@/lib/security';
import { getConfiguredMainNodes, listAllWorkerNodes } from '@/lib/clusterScheduler';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = extractChannelCodeOrJid(body.channelLink || body.input);

    if (parsed.jid) {
      return NextResponse.json({
        success: true,
        jid: parsed.jid,
        link: parsed.canonicalUrl,
        name: 'WhatsApp Channel'
      });
    }
    if (!parsed.code) {
      return NextResponse.json({ success: false, error: 'Invalid WhatsApp Channel URL or JID.' }, { status: 400 });
    }

    const secret = getEffectiveClusterSecret();
    if (!secret) {
      return NextResponse.json({
        success: true,
        jid: null,
        code: parsed.code,
        link: parsed.canonicalUrl,
        name: 'WhatsApp Channel'
      });
    }

    const workers = await listAllWorkerNodes();
    const targets = Array.from(new Set([
      ...getConfiguredMainNodes(),
      ...workers.slice(0, 4).map((w) => w.base_url)
    ]));

    // Race all Main Bot & Worker servers in parallel; first live session returning @newsletter JID wins
    const resolved = await new Promise<{ jid: string; name?: string } | null>((resolve) => {
      let pending = targets.length;
      let done = false;
      if (!pending) return resolve(null);

      for (const baseUrl of targets) {
        fetchWithClusterSecretFallback(
          `${baseUrl.replace(/\/+$/, '')}/api/cluster-action`,
          (clusterSecret) => ({
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-cluster-secret': clusterSecret
            },
            body: JSON.stringify({
              action: 'resolve_channel',
              secret: clusterSecret,
              payload: { code: parsed.code }
            }),
            signal: AbortSignal.timeout(5500)
          })
        )
          .then(async (r) => {
            if (!r.ok) return;
            const d = await r.json();
            const jid = d?.jid || d?.data?.jid;
            if (!done && jid && /^\d+@newsletter$/.test(jid)) {
              done = true;
              resolve({ jid, name: d?.name || d?.data?.name || 'WhatsApp Channel' });
            }
          })
          .catch(() => {})
          .finally(() => {
            pending--;
            if (pending === 0 && !done) resolve(null);
          });
      }
    });

    if (resolved?.jid) {
      return NextResponse.json({
        success: true,
        jid: resolved.jid,
        code: parsed.code,
        link: parsed.canonicalUrl,
        name: resolved.name || 'WhatsApp Channel'
      });
    }

    return NextResponse.json({
      success: true,
      jid: null,
      code: parsed.code,
      link: parsed.canonicalUrl,
      name: 'WhatsApp Channel'
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Channel resolution failed';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
