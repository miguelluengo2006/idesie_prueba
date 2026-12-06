import { describe, expect, it } from 'vitest';
import { canonicalBase } from '@/lib/seo';

describe('URL canónica', () => {
  it('siempre https y con www para idesie.com', () => {
    expect(canonicalBase('http://idesie.com')).toBe('https://www.idesie.com');
    expect(canonicalBase('https://idesie.com/')).toBe('https://www.idesie.com');
    expect(canonicalBase('https://www.idesie.com')).toBe('https://www.idesie.com');
  });
  it('respeta otros dominios y no falla con valores raros', () => {
    expect(canonicalBase('http://localhost:3001')).toBe('https://localhost:3001');
    expect(canonicalBase('no es una url')).toBe('https://www.idesie.com');
  });
});
