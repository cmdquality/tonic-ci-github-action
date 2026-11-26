import * as http from '@actions/http-client';
import { TriggerRunResponse, RunStatusResponse, RunReportResponse } from './types';

function makeClient(token: string): http.HttpClient {
  return new http.HttpClient('tonic-ci-github-action', [], {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function triggerRun(
  apiUrl: string,
  token: string,
  profileId: string
): Promise<TriggerRunResponse> {
  const client = makeClient(token);
  const response = await client.postJson<TriggerRunResponse>(
    `${apiUrl}/ci/runs`,
    { profileId }
  );
  if (response.statusCode !== 201 && response.statusCode !== 200) {
    throw new Error(`Failed to trigger run (${response.statusCode})`);
  }
  return response.result!;
}

export async function getRunStatus(
  apiUrl: string,
  token: string,
  runId: string
): Promise<RunStatusResponse> {
  const client = makeClient(token);
  const response = await client.getJson<RunStatusResponse>(
    `${apiUrl}/ci/runs/${runId}`
  );
  if (response.statusCode !== 200) {
    throw new Error(`Failed to get run status (${response.statusCode})`);
  }
  return response.result!;
}

export async function getRunReport(
  apiUrl: string,
  token: string,
  runId: string
): Promise<RunReportResponse> {
  const client = makeClient(token);
  const response = await client.getJson<RunReportResponse>(
    `${apiUrl}/ci/runs/${runId}/report`
  );
  if (response.statusCode !== 200) {
    throw new Error(`Failed to get run report (${response.statusCode})`);
  }
  return response.result!;
}
