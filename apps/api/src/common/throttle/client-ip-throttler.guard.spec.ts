import { clientIp } from './client-ip-throttler.guard';

describe('clientIp', () => {
  const req = {
    ip: '10.1.2.3',
    headers: {
      'cf-connecting-ip': '203.0.113.7',
      'x-forwarded-for': '198.51.100.1, 203.0.113.7, 10.9.9.9',
    },
  };

  it('uses the configured edge header when present', () => {
    expect(clientIp(req, 'CF-Connecting-IP')).toBe('203.0.113.7');
  });

  it('ignores a forged X-Forwarded-For when the edge header is set', () => {
    expect(clientIp(req, 'cf-connecting-ip')).not.toBe('198.51.100.1');
  });

  it('falls back to req.ip without a configured header', () => {
    expect(clientIp(req)).toBe('10.1.2.3');
  });

  it('falls back to req.ip when the configured header is absent', () => {
    expect(clientIp({ ip: '10.1.2.3', headers: {} }, 'cf-connecting-ip')).toBe(
      '10.1.2.3',
    );
  });

  it('takes the first value of a list or repeated header', () => {
    expect(
      clientIp(
        { headers: { 'x-real-ip': ['192.0.2.5', '192.0.2.6'] } },
        'x-real-ip',
      ),
    ).toBe('192.0.2.5');
    expect(
      clientIp(
        { headers: { 'x-real-ip': ' 192.0.2.5 , 10.0.0.1' } },
        'x-real-ip',
      ),
    ).toBe('192.0.2.5');
  });

  it('falls back to the socket address last', () => {
    expect(clientIp({ socket: { remoteAddress: '127.0.0.1' } })).toBe(
      '127.0.0.1',
    );
  });
});
