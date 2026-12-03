import { TOKEN_URL } from '../config';

const SUCCESS_RESPONSE = {
  statusCode: 200,
  result: { token: 'test-jwt', tokenType: 'Bearer', expiresIn: 1800 },
};

describe('getAccessToken', () => {
  let postJsonMock: jest.Mock;

  beforeEach(() => {
    jest.resetModules();
    postJsonMock = jest.fn().mockResolvedValue(SUCCESS_RESPONSE);
    jest.doMock('@actions/http-client', () => ({
      HttpClient: jest.fn().mockImplementation(() => ({ postJson: postJsonMock })),
    }));
  });

  it('POSTs JSON with only clientId and clientSecret to the token endpoint', async () => {
    const { getAccessToken } = await import('../auth');

    await getAccessToken('cli_abc123', 'sec_xyz456');

    expect(postJsonMock).toHaveBeenCalledWith(
      TOKEN_URL,
      { clientId: 'cli_abc123', clientSecret: 'sec_xyz456' }
    );
  });

  it('returns the token string from the response', async () => {
    const { getAccessToken } = await import('../auth');

    const token = await getAccessToken('cli_abc123', 'sec_xyz456');

    expect(token).toBe('test-jwt');
  });

  it('throws with the status code when the response is not 200', async () => {
    postJsonMock.mockResolvedValue({ statusCode: 401, result: null });
    const { getAccessToken } = await import('../auth');

    await expect(getAccessToken('bad-id', 'bad-secret')).rejects.toThrow('401');
  });

  it('token URL contains /v1.0/auth/ci/token', () => {
    expect(TOKEN_URL).toContain('/v1.0/auth/ci/token');
  });
});
