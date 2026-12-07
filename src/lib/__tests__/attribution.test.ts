import { describe, expect, it } from 'vitest';
import { originLabel } from '@/lib/attribution';

describe('origen de la solicitud', () => {
  it('reconoce los anuncios de Meta por fbclid o utm_source', () => {
    expect(originLabel({ referrer: 'l.instagram.com', utm: { fbclid: 'x' } })).toBe('Anuncio de Meta');
    expect(originLabel({ referrer: '', utm: { utm_source: 'fb' } })).toBe('Anuncio de Meta');
  });
  it('distingue Instagram orgánico, buscadores e IAs', () => {
    expect(originLabel({ referrer: 'l.instagram.com' })).toBe('Instagram (perfil o publicación)');
    expect(originLabel({ referrer: 'google.es' })).toBe('Google');
    expect(originLabel({ referrer: 'chatgpt.com' })).toBe('ChatGPT');
    expect(originLabel({ referrer: 'perplexity.ai' })).toBe('Perplexity');
    expect(originLabel({ referrer: '' })).toMatch(/^Directo/);
  });
});
