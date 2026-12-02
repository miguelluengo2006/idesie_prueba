import { describe, expect, it } from 'vitest';
import { isValidClarityId } from '@/lib/clarity';

describe('Clarity', () => {
  it('solo acepta IDs de proyecto con letras y números', () => {
    expect(isValidClarityId('k3x9abc12d')).toBe(true);
    expect(isValidClarityId('abc"><script>')).toBe(false);
    expect(isValidClarityId('')).toBe(false);
  });
});
