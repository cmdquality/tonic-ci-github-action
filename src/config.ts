// TODO: confirm production API base URL and Cognito token endpoint with Nakedi before launch
export const API_BASE_URL = 'https://api.tonicsuite.io/v1.0';

// Token endpoint for Cognito client credentials grant
// TODO: confirm exact path with Nakedi's CI endpoint layer
export const TOKEN_URL = `${API_BASE_URL}/ci/auth/token`;
