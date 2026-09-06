import { resolveApiUrl } from '../env';

describe('resolveApiUrl', () => {
  const hostUri = '192.168.18.90:8081';

  describe('loopback URLs follow the dev machine', () => {
    it('swaps the host and keeps port and path', () => {
      expect(resolveApiUrl('http://localhost:3000/api/v1', hostUri)).toBe(
        'http://192.168.18.90:3000/api/v1',
      );
    });

    it('treats every loopback spelling the same', () => {
      for (const host of ['localhost', '127.0.0.1', '0.0.0.0', '[::1]']) {
        expect(resolveApiUrl(`http://${host}:3000/api/v1`, hostUri)).toBe(
          'http://192.168.18.90:3000/api/v1',
        );
      }
    });

    it('keeps the API port, not Metro’s', () => {
      expect(resolveApiUrl('http://localhost:3000/api/v1', hostUri)).toContain(':3000');
    });

    it('handles a tunnel hostname', () => {
      expect(resolveApiUrl('http://localhost:3000/api/v1', 'abc.exp.direct')).toBe(
        'http://abc.exp.direct:3000/api/v1',
      );
    });

    it('handles a hostUri carrying a path', () => {
      expect(resolveApiUrl('http://localhost:3000/api/v1', '192.168.18.90:8081/_expo')).toBe(
        'http://192.168.18.90:3000/api/v1',
      );
    });

    it('works without a port or a path', () => {
      expect(resolveApiUrl('http://localhost', hostUri)).toBe('http://192.168.18.90');
    });
  });

  describe('everything else is left alone', () => {
    it('never rewrites an explicit remote host', () => {
      const staging = 'https://api.staging.habitare.example/api/v1';
      expect(resolveApiUrl(staging, hostUri)).toBe(staging);
    });

    it('returns the configured URL when hostUri is absent (release builds)', () => {
      expect(resolveApiUrl('http://localhost:3000/api/v1', undefined)).toBe(
        'http://localhost:3000/api/v1',
      );
    });

    // A simulator reaches Metro over loopback, so Expo reports hostUri
    // "127.0.0.1:8081" — rewriting to that would be a no-op at best, so the
    // configured localhost URL (which the simulator can resolve) is kept.
    it('does not rewrite loopback onto loopback', () => {
      for (const uri of ['127.0.0.1:8081', 'localhost:8081', '[::1]:8081']) {
        expect(resolveApiUrl('http://localhost:3000/api/v1', uri)).toBe(
          'http://localhost:3000/api/v1',
        );
      }
    });

    it('passes through a value it cannot parse', () => {
      expect(resolveApiUrl('not a url', hostUri)).toBe('not a url');
    });
  });
});
