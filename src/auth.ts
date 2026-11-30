import * as http from '@actions/http-client';
import { TOKEN_URL } from './config';
import { TokenResponse } from './types';

let cachedToken: string | null = null;
let tokenExpiresAt = 0;

export async function getAccessToken(
  clientId: string,
  clientSecret: string
): Promise<string> {
  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt - 30_000) {
    return cachedToken;
  }

  const client = new http.HttpClient('tonic-ci-github-action');
  const response = await client.postJson<TokenResponse>(TOKEN_URL, { clientId, clientSecret });

  if (response.statusCode !== 200 || !response.result) {
    throw new Error(`Token exchange failed (${response.statusCode})`);
  }

  cachedToken = response.result.token;
  tokenExpiresAt = now + response.result.expiresIn * 1000;

  return cachedToken;
}
