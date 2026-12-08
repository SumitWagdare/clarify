import { describe, expect, it } from 'vitest';
import { APP_NAME } from '../../shared/index';

describe('M0 baseline', () => {
  it('exports application name', () => {
    expect(APP_NAME).toBe('Clarify');
  });
});
