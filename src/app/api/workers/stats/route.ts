import { NextResponse } from 'next/server';
import { listAllWorkerNodes } from '@/lib/clusterScheduler';

export async function GET() {
  try {
    const nodes = await listAllWorkerNodes();
    const totalCapacity = nodes.reduce((sum, n) => sum + (n.max_sessions || 40), 0);
    const totalActive = nodes.reduce((sum, n) => sum + (n.active_sessions || 0), 0);
    return NextResponse.json({
      success: true,
      totalNodes: nodes.length,
      totalCapacity,
      totalActive
    }, {
      headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' }
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Stats error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
