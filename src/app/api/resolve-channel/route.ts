import { NextRequest, NextResponse } from 'next/server';
import { extractChannelCodeOrJid } from '@/lib/security';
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

    const secret = process.env.CLUSTER_SECRET || '';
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
    const targets = [
      ...workers.slice(0, 3).map((w) => w.base_url),
      ...getConfiguredMainNodes().slice(0, 3)
    ];

    for (const baseUrl of targets) {
      try {
        const r = await fetch(`${baseUrl.replace(/\/+$/, '')}/api/cluster-action`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-cluster-secret': secret
          },
          body: JSON.stringify({
            action: 'resolve_channel',
            secret,
            payload: { code: parsed.code }
          }),
          signal: AbortSignal.timeout(4500)
        });
        if (!r.ok) continue;
        const d = await r.json();
        const jid = d?.jid || d?.data?.jid;
        if (jid && /^\d+@newsletter$/.test(jid)) {
          return NextResponse.json({
            success: true,
            jid,
            code: parsed.code,
            link: parsed.canonicalUrl,
            name: d?.name || d?.data?.name || 'WhatsApp Channel'
          });
        }
      } catch {
        // continue trying healthy nodes
      }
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
