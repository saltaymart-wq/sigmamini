import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedCreatorFromRequest } from '@/lib/supabaseClients';

const DEFAULT_IMAGEKIT_PUBLIC_KEY = 'public_8ulBaGE6HasMRTYenvVihqllUm8=';
const DEFAULT_IMAGEKIT_URL_ENDPOINT = 'https://ik.imagekit.io/crv2lglsp';

export async function GET(req: NextRequest) {
  try {
    const user = await getAuthenticatedCreatorFromRequest(req.headers.get('authorization'));
    if (!user) {
      return NextResponse.json({ success: false, error: 'Login required to upload menu picture.' }, { status: 401 });
    }

    const privateKey = (process.env.IMAGEKIT_PRIVATE_KEY || '').trim();
    const publicKey = (process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY || process.env.IMAGEKIT_PUBLIC_KEY || DEFAULT_IMAGEKIT_PUBLIC_KEY).trim();
    const urlEndpoint = (process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT || process.env.IMAGEKIT_URL_ENDPOINT || DEFAULT_IMAGEKIT_URL_ENDPOINT).trim();

    if (!privateKey) {
      return NextResponse.json({ success: false, error: 'IMAGEKIT_PRIVATE_KEY environment variable missing on server.' }, { status: 500 });
    }

    const token = crypto.randomUUID();
    const expire = Math.floor(Date.now() / 1000) + 1800; // 30 minutes
    const signature = crypto
      .createHmac('sha1', privateKey)
      .update(token + expire)
      .digest('hex');

    return NextResponse.json({
      token,
      expire,
      signature,
      publicKey,
      urlEndpoint
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'ImageKit auth error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
