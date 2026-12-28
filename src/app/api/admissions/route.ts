import { NextRequest, NextResponse } from 'next/server';
import { agencyUser } from '@/lib/routeAuth';
import { listAdmissions } from '@/lib/admissionsServer';

// GET /api/admissions → solicitudes de plaza con su avance de documentos y pagos
export async function GET(req: NextRequest) {
  const auth = await agencyUser(req);
  if ('error' in auth) return auth.error;
  try {
    return NextResponse.json(await listAdmissions(auth.ownerId));
  } catch (e) {
    console.error('Solicitudes:', e);
    return NextResponse.json({ error: 'No se pudieron cargar las solicitudes' }, { status: 500 });
  }
}
