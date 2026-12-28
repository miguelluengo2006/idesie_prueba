import { NextRequest, NextResponse } from 'next/server';
import { agencyUser } from '@/lib/routeAuth';
import { siteUrlFrom } from '@/lib/crmServer';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { gisellaConfig } from '@/lib/setter/config';

// GET /api/setter/config — cómo está configurada Gisella ahora mismo (sin claves).
export async function GET(req: NextRequest) {
  const auth = await agencyUser(req);
  if ('error' in auth) return auth.error;
  return NextResponse.json(await gisellaConfig(supabaseAdmin, auth.ownerId, siteUrlFrom(req)));
}
