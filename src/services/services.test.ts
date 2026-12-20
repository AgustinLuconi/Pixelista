import { describe, expect, it } from 'vitest';
import { services } from './index';

describe('services', () => {
  it('usa la implementación local por defecto', () => {
    expect(services.backend).toBe('local');
    expect(typeof services.projects.save).toBe('function');
    expect(typeof services.assets.put).toBe('function');
    expect(typeof services.ai.removeBackground).toBe('function');
    expect(typeof services.ai.inpaint).toBe('function');
  });
});
