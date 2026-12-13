import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MASTER_SLUGS } from '@/lib/masters';
import { TEACHING_GUIDES, guidesByProgram, guidesForMaster } from '@/lib/guides';

describe('guías docentes', () => {
  it('cada guía tiene su PDF en /public y el tamaño anunciado es el real', () => {
    for (const g of TEACHING_GUIDES) {
      const file = path.join(process.cwd(), 'public', g.href);
      expect(existsSync(file), g.href).toBe(true);
      expect(Math.round(statSync(file).size / 1024)).toBeCloseTo(g.sizeKb, -1);
    }
  });

  it('los códigos no se repiten y los másteres existen', () => {
    expect(new Set(TEACHING_GUIDES.map((g) => g.code)).size).toBe(TEACHING_GUIDES.length);
    for (const g of TEACHING_GUIDES) if (g.master) expect(MASTER_SLUGS).toContain(g.master);
  });

  it('el Máster BIM presencial muestra sus tres guías y el portal las agrupa todas', () => {
    expect(guidesForMaster('mbim').map((g) => g.code)).toEqual(['MOD0301', 'MOD0302', 'MOD0901']);
    expect(guidesByProgram().flatMap((g) => g.guides)).toHaveLength(TEACHING_GUIDES.length);
  });
});
