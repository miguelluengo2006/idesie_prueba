import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { applySettings, type GisellaSettings } from '@/lib/gisellaSettings';

/** Carga los ajustes de Gisella y los deja en uso. Si no se pueden leer, valen los de por defecto: no escribe a nadie. */
export async function loadGisella(ownerId: string): Promise<GisellaSettings> {
  const { data, error } = await supabaseAdmin.from('gisella_settings').select('settings').eq('owner_id', ownerId).maybeSingle();
  if (error) console.error('Gisella: no se han podido leer los ajustes', error.message);
  return applySettings(data?.settings);
}
