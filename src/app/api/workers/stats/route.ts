import { NextResponse } from 'next/server';
import { getPlatformQuotaConfig, listAllWorkerNodes, syncAndWakeWorkerNodes } from '@/lib/clusterScheduler';

export const maxDuration = 25;

let lastEnvAutoDiscoverAt = 0;

export async function GET() {
  try {
    let nodes = await listAllWorkerNodes();
    const unseededEnv = nodes.filter((n) => n.id.startsWith('env-') && !n.last_heartbeat_at);
    if (unseededEnv.length > 0 && Date.now() - lastEnvAutoDiscoverAt > 60000) {
      lastEnvAutoDiscoverAt = Date.now();
      await syncAndWakeWorkerNodes(
        unseededEnv.slice(0, 25).map((n) => n.base_url),
        { onlyPassedUrls: true }
      ).catch(() => {});
      nodes = await listAllWorkerNodes();
    }

    const totalCapacity = nodes.reduce((sum, n) => sum + (n.max_sessions || 40), 0);
    const totalActive = nodes.reduce((sum, n) => sum + (n.active_sessions || 0), 0);
    const quotaSettings = await getPlatformQuotaConfig();
    return NextResponse.json({
      success: true,
      totalNodes: nodes.length,
      totalCapacity,
      totalActive,
      quotaSettings
    }, {
      headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' }
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Stats error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
