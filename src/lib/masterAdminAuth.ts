import { NextRequest } from 'next/server';
import { getAuthenticatedCreatorFromRequest } from './supabaseClients';
import { isMasterAdminEmail, verifyMasterAdminSecret } from './security';
import { checkRateLimit } from './rateLimit';

export interface MasterAdminAuthResult {
  authorized: boolean;
  rateLimited: boolean;
  resetInSec?: number;
}

/**
 * Shared Zero-Knowledge Master Admin authorization gate for all `/api/admin/*` endpoints.
 * Validates either `x-master-key` or a verified Supabase Superadmin JWT Bearer token.
 */
export async function authorizeMasterAdmin(req: NextRequest): Promise<MasterAdminAuthResult> {
  const clientIp =
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-real-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    '127.0.0.1';

  const rl = checkRateLimit(`mradmin_auth_${clientIp}`, 20, 60);
  if (!rl.allowed) {
    return { authorized: false, rateLimited: true, resetInSec: rl.resetInSec };
  }

  const headerKey = req.headers.get('x-master-key');
  if (headerKey && verifyMasterAdminSecret(headerKey)) {
    return { authorized: true, rateLimited: false };
  }

  const authHeader = req.headers.get('authorization');
  if (authHeader) {
    const authUser = await getAuthenticatedCreatorFromRequest(authHeader);
    if (authUser && isMasterAdminEmail(authUser.email)) {
      return { authorized: true, rateLimited: false };
    }
  }

  return { authorized: false, rateLimited: false };
}
