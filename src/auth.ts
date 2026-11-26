import * as http from '@actions/http-client';
import { TokenResponse } from './types';

// Cached token within a single action run
let cachedToken: string | null = null;
let tokenExpiresAt = 0;

export async function getAccessToken(
  apiUrl: string,
  clientId: string,
  clientSecret: string
): Promise<string> {
  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt - 30_000) {
    return cachedToken;
  }

  const client = new http.HttpClient('tonic-ci-github-action');
  const tokenUrl = `${apiUrl}/auth/token`;

  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
    client_secret: clientSecret,
    scope: 'ci/runs.execute ci/runs.read',
  }).toString();

  const response = await client.post(tokenUrl, body, {
    'Content-Type': 'application/x-www-form-urlencoded',
  });

  if (response.message.statusCode !== 200) {
    const raw = await response.readBody();
    throw new Error(`Token exchange failed (${response.message.statusCode}): ${raw}`);
  }

  const data: TokenResponse = JSON.parse(await response.readBody());
  cachedToken = data.access_token;
  tokenExpiresAt = now + data.expires_in * 1000;

  return cachedToken;
}
