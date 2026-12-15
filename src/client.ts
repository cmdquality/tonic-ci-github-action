import * as http from '@actions/http-client';
import { API_BASE_URL } from './config';
import { BuildContext, StatusMember, FailedTest, TriggerRunResponse, RunStatusResponse, RunReportResponse } from './types';

const CI_BASE = `${API_BASE_URL}/v1`;

/** Build an error that carries the API's errorCode and message (public contract §9), never the credentials. */
export function describeFailure(what: string, statusCode: number | undefined, body: unknown): string {
  const b = (body && typeof body === 'object' ? body : {}) as { errorCode?: unknown; message?: unknown };
  const code = typeof b.errorCode === 'string' ? ` ${b.errorCode}` : '';
  const message = typeof b.message === 'string' ? `: ${b.message}` : '';
  return `${what} (${statusCode}${code})${message}`;
}

const FAILED_MEMBER = new Set(['FAILED', 'ERROR']);

/** Count passed and failed scripts from the status `members` and list the failed ones. */
export function summariseMembers(members: StatusMember[] | null | undefined, verdict: string) {
  const list = members ?? [];
  const passed = list.filter(m => String(m.status).toUpperCase() === 'PASSED').length;
  const failedTests: FailedTest[] = list
    .filter(m => FAILED_MEMBER.has(String(m.status).toUpperCase()))
    .map(m => ({ name: m.displayName ?? m.runId ?? 'Unnamed test', message: m.failureReason ?? undefined }));
  const failed = failedTests.length;
  const testsRun = list.length;
  const passRate = testsRun > 0 ? (passed / testsRun) * 100 : verdict === 'PASS' ? 100 : 0;
  return { testsRun, passed, failed, passRate, failedTests };
}

function makeClient(auth: string): http.HttpClient {
  return new http.HttpClient('tonic-ci-github-action', [], {
    headers: { Authorization: auth },
  });
}

export async function triggerRun(
  auth: string,
  runAddressId: string,
  buildContext: BuildContext
): Promise<TriggerRunResponse> {
  const client = makeClient(auth);
  const pipeline: Record<string, unknown> = {};
  if (buildContext.repository) pipeline.repositoryName = buildContext.repository;
  if (buildContext.workflow) pipeline.workflowName = buildContext.workflow;
  if (buildContext.buildNumber !== undefined) pipeline.buildNumber = buildContext.buildNumber;
  if (buildContext.branch) pipeline.branch = buildContext.branch;
  if (buildContext.commitTimestamp) pipeline.commitTimestamp = buildContext.commitTimestamp;
  if (buildContext.triggerType) pipeline.triggerType = buildContext.triggerType;
  if (buildContext.prNumber) pipeline.prNumber = parseInt(buildContext.prNumber, 10);

  const body = Object.keys(pipeline).length > 0 ? { pipeline } : {};
  const response = await client.postJson<{ ciRunId: string }>(
    `${CI_BASE}/run/${runAddressId}`,
    body
  );
  if (!response.statusCode || response.statusCode !== 202) {
    throw new Error(describeFailure('Failed to trigger run', response.statusCode, response.result));
  }
  return { runId: response.result!.ciRunId };
}

export async function cancelRun(auth: string, runId: string): Promise<void> {
  const client = makeClient(auth);
  await client.postJson(`${CI_BASE}/run/${runId}/cancel`, {});
}

export async function getRunStatus(
  auth: string,
  runId: string
): Promise<RunStatusResponse> {
  const client = makeClient(auth);
  const response = await client.getJson<{ finished: boolean; verdict: string | null }>(
    `${CI_BASE}/run/${runId}/status`
  );
  if (response.statusCode !== 200) {
    throw new Error(describeFailure('Failed to get run status', response.statusCode, response.result));
  }
  const dto = response.result!;
  let status: RunStatusResponse['status'];
  if (!dto.finished) {
    status = 'RUNNING';
  } else {
    switch (dto.verdict) {
      case 'PASS': status = 'COMPLETE'; break;
      case 'FAIL': status = 'FAILED'; break;
      case 'CANCELLED': status = 'CANCELLED'; break;
      default: status = 'ERROR';
    }
  }
  return { runId, status };
}

export async function getRunReport(
  auth: string,
  runId: string
): Promise<RunReportResponse> {
  const client = makeClient(auth);

  const statusResponse = await client.getJson<{ verdict: string | null; errorSource: string | null; members?: StatusMember[] | null }>(
    `${CI_BASE}/run/${runId}/status`
  );
  if (statusResponse.statusCode !== 200) {
    throw new Error(describeFailure('Failed to get run status for report', statusResponse.statusCode, statusResponse.result));
  }
  const statusDto = statusResponse.result!;

  let reportUrl = '';
  let junitXmlUrl = '';
  try {
    const reportsResponse = await client.getJson<{
      runs: Array<{
        reports: Array<{ fileName: string; url: string }>;
        logs: Array<{ fileName: string; url: string }>;
      }>;
    }>(`${CI_BASE}/run/${runId}/reports`);

    const runs = reportsResponse.result?.runs ?? [];
    if (runs.length > 0) {
      reportUrl = runs[0].reports?.[0]?.url ?? '';
      junitXmlUrl = runs[0].logs?.find(f => f.fileName.endsWith('.xml'))?.url ?? '';
    }
  } catch {
    // Report links unavailable — verdict still drives gate decision
  }

  const verdict = (statusDto.verdict ?? 'ERROR') as RunReportResponse['verdict'];
  return {
    verdict,
    errorSource: statusDto.errorSource as RunReportResponse['errorSource'],
    summary: summariseMembers(statusDto.members, verdict),
    junitXmlUrl,
    reportUrl,
    tonicUrl: undefined,
  };
}
