import { describe, expect, it } from 'vitest';
import { buildSystemPrompt } from '../setter/brain';
import { setterKnowledge } from '../setter/knowledge';
import { scriptParts } from '../setter/config';

describe('guion de Gisella en el CRM', () => {
  it('se enseña entero y con todas sus partes', () => {
    const p = buildSystemPrompt(setterKnowledge(), new Date(), { onlinePrice: '2.200 €', lessons: ['Prueba.'], site: 'https://www.idesie.com' });
    const parts = scriptParts(p);
    expect(parts).toHaveLength(11);
    const squash = (t: string) => t.replace(/\s+/g, '');
    expect(squash(parts.map((x) => x.body).join(''))).toBe(squash(p));
    expect(parts.find((x) => x.title === 'Lo que nunca hace')?.body).toContain('Nada de trucos');
  });
});
