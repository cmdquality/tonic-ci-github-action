import * as http from '@actions/http-client';
import { API_BASE_URL } from './config';
import { BuildContext, TriggerRunResponse, RunStatusResponse, RunReportResponse } from './types';

function makeClient(token: string): http.HttpClient {
  return new http.HttpClient('tonic-ci-github-action', [], {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function triggerRun(
  token: string,
  profile: string,
  buildContext: BuildContext
): Promise<TriggerRunResponse> {
  const client = makeClient(token);
  const response = await client.postJson<TriggerRunResponse>(
    `${API_BASE_URL}/ci/runs`,
    { profileId: profile, buildContext }
  );
  if (response.statusCode !== 201 && response.statusCode !== 200) {
    throw new Error(`Failed to trigger run (${response.statusCode})`);
  }
  return response.result!;
}

export async function cancelRun(token: string, runId: string): Promise<void> {
  const client = makeClient(token);
  await client.postJson(`${API_BASE_URL}/ci/runs/${runId}/cancel`, {});
}

export async function getRunStatus(
  token: string,
  runId: string
): Promise<RunStatusResponse> {
  const client = makeClient(token);
  const response = await client.getJson<RunStatusResponse>(
    `${API_BASE_URL}/ci/runs/${runId}`
  );
  if (response.statusCode !== 200) {
    throw new Error(`Failed to get run status (${response.statusCode})`);
  }
  return response.result!;
}

export async function getRunReport(
  token: string,
  runId: string
): Promise<RunReportResponse> {
  const client = makeClient(token);
  const response = await client.getJson<RunReportResponse>(
    `${API_BASE_URL}/ci/runs/${runId}/report`
  );
  if (response.statusCode !== 200) {
    throw new Error(`Failed to get run report (${response.statusCode})`);
  }
  return response.result!;
}
