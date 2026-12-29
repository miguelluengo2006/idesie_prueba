import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { applySettings, cleanSettings, gisella, type GisellaSettings } from '@/lib/gisellaSettings';

/** Carga los ajustes de Gisella y los deja en uso. Si no se pueden leer, valen los de por defecto: no escribe a nadie. */
export async function loadGisella(ownerId: string): Promise<GisellaSettings> {
  await savedGisella(ownerId);
  return gisella();
}

/** Lo guardado tal cual, para la pantalla de ajustes (y lo deja en uso). */
export async function savedGisella(ownerId: string): Promise<GisellaSettings> {
  const { data, error } = await supabaseAdmin.from('gisella_settings').select('settings').eq('owner_id', ownerId).maybeSingle();
  if (error) console.error('Gisella: no se han podido leer los ajustes', error.message);
  applySettings(data?.settings);
  return cleanSettings(data?.settings);
}
