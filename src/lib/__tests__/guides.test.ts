import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MASTER_SLUGS } from '@/lib/masters';
import { GUIDE_BOOKS, guideBookForMaster, subjectCount } from '@/lib/guides';

describe('guías docentes', () => {
  it('cada máster con guías tiene su PDF único en /public y el tamaño anunciado es el real', () => {
    for (const b of GUIDE_BOOKS) {
      const file = path.join(process.cwd(), 'public', b.href);
      expect(existsSync(file), b.href).toBe(true);
      expect(Math.abs(statSync(file).size / 1024 - b.sizeKb)).toBeLessThan(5);
      expect(MASTER_SLUGS).toContain(b.master);
    }
  });

  it('el índice del Máster BIM tiene las 24 asignaturas, sin repetir y con páginas crecientes dentro del PDF', () => {
    const b = guideBookForMaster('mbim')!;
    const subjects = b.modules.flatMap((m) => m.subjects);
    expect(subjectCount(b)).toBe(24);
    expect(new Set(subjects.map((s) => s.code)).size).toBe(24);
    const pages = subjects.map((s) => s.page);
    expect(pages).toEqual([...pages].sort((a, z) => a - z));
    expect(Math.max(...pages)).toBeLessThanOrEqual(b.pages);
  });
});
