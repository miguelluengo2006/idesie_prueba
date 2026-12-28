import { describe, expect, it } from 'vitest';
import { AI_BLOCKS, CATALOG } from '../landingCatalog';

describe('catálogo de la landing', () => {
  it('tiene los módulos y meses de cada catálogo', () => {
    expect(CATALOG.presencial.floors).toHaveLength(10);
    expect(CATALOG.online.floors).toHaveLength(9);
    expect(CATALOG.presencial.timeline.spans.map((s) => s.months)).toEqual([10, 6]);
    expect(CATALOG.online.timeline.spans.map((s) => s.months)).toEqual([12, 6]);
    expect(AI_BLOCKS.reduce((n, b) => n + b.sessions, 0)).toBe(8);
    expect(CATALOG.presencial.floors.slice(1, 7).every((f) => f.ai)).toBe(true);
  });
  it('no enseña precios, ingresos de prácticas ni huecos sin rellenar', () => {
    expect(JSON.stringify(CATALOG)).not.toMatch(/€|11\.000|15\.000|FECHA DE|PRECIO/);
  });
});
