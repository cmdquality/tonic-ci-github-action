import { buildBasicAuth } from '../auth';

describe('buildBasicAuth', () => {
  it('returns a Basic header with base64-encoded clientId:clientSecret', () => {
    const result = buildBasicAuth('cli_abc123', 'sec_xyz456');
    const encoded = Buffer.from('cli_abc123:sec_xyz456').toString('base64');
    expect(result).toBe(`Basic ${encoded}`);
  });

  it('starts with "Basic "', () => {
    expect(buildBasicAuth('id', 'secret')).toMatch(/^Basic /);
  });

  it('encodes the colon separator between clientId and clientSecret', () => {
    const result = buildBasicAuth('myid', 'mysecret');
    const decoded = Buffer.from(result.replace('Basic ', ''), 'base64').toString('utf8');
    expect(decoded).toBe('myid:mysecret');
  });
});
