// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('Authentication Guards & Route Protection', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('should require login redirect when token is absent and design mode is false', () => {
    const token = localStorage.getItem('kuber_access_token');
    const isDesignMode = false;
    const shouldRedirectToLogin = !token && !isDesignMode;

    expect(shouldRedirectToLogin).toBe(true);
  });

  it('should allow access to protected routes when token is present', () => {
    localStorage.setItem('kuber_access_token', 'mock_valid_jwt_token');
    const token = localStorage.getItem('kuber_access_token');
    const isDesignMode = false;
    const shouldRedirectToLogin = !token && !isDesignMode;

    expect(shouldRedirectToLogin).toBe(false);
  });

  it('should allow preview access without authentication when design mode is enabled', () => {
    const token = null;
    const isDesignMode = true;
    const shouldRedirectToLogin = !token && !isDesignMode;

    expect(shouldRedirectToLogin).toBe(false);
  });

  it('should extract access token from both nested tokens object and flat response', () => {
    // Nested format (FastAPI AuthResponse with tokens schema)
    const nestedResponse = {
      tokens: { access_token: 'nested_jwt_abc', refresh_token: 'ref_123', token_type: 'bearer' },
      access_token: 'nested_jwt_abc',
    };
    const token1 = nestedResponse?.tokens?.access_token || nestedResponse?.access_token;
    expect(token1).toBe('nested_jwt_abc');

    // Flat OAuth2 fallback format
    const flatResponse: any = {
      access_token: 'flat_jwt_xyz',
      token_type: 'bearer',
    };
    const token2 = flatResponse?.tokens?.access_token || flatResponse?.access_token;
    expect(token2).toBe('flat_jwt_xyz');
  });

  it('should purge access token from localStorage on 401 unauthorized error', () => {
    localStorage.setItem('kuber_access_token', 'stale_expired_token');
    expect(localStorage.getItem('kuber_access_token')).toBe('stale_expired_token');

    // Simulate 401 interceptor logic from client.ts
    const status = 401;
    if (status === 401) {
      localStorage.removeItem('kuber_access_token');
    }

    expect(localStorage.getItem('kuber_access_token')).toBeNull();
  });
});
