import * as core from '@actions/core';
import { getAccessToken } from './auth';
import { triggerRun, getRunReport } from './client';
import { pollUntilComplete } from './poller';
import { ActionInputs } from './types';

function getInputs(): ActionInputs {
  return {
    clientId: core.getInput('client-id', { required: true }),
    clientSecret: core.getInput('client-secret', { required: true }),
    profileId: core.getInput('profile-id', { required: true }),
    apiUrl: core.getInput('api-url') || 'https://api.tonicsuite.io/v1.0',
    timeoutMinutes: parseInt(core.getInput('timeout-minutes') || '30', 10),
  };
}

async function run(): Promise<void> {
  const inputs = getInputs();

  core.info('Fetching Tonic access token…');
  const token = await getAccessToken(inputs.apiUrl, inputs.clientId, inputs.clientSecret);

  core.info(`Triggering run for profile ${inputs.profileId}…`);
  const { runId } = await triggerRun(inputs.apiUrl, token, inputs.profileId);
  core.info(`Run started — ID: ${runId}`);
  core.setOutput('run-id', runId);

  core.info('Waiting for run to complete…');
  const finalStatus = await pollUntilComplete(inputs.apiUrl, token, runId, inputs.timeoutMinutes);

  if (finalStatus === 'CANCELLED') {
    core.setFailed(`Run ${runId} was cancelled.`);
    return;
  }

  core.info('Fetching run report…');
  const report = await getRunReport(inputs.apiUrl, token, runId);

  core.setOutput('verdict', report.verdict);
  core.setOutput('report-url', report.reportUrl);

  core.info(`Verdict: ${report.verdict}`);

  if (report.verdict === 'FAIL') {
    for (const test of report.summary.failedTests) {
      core.error(`FAILED: ${test.suiteName ? `${test.suiteName} › ` : ''}${test.name}${test.message ? ` — ${test.message}` : ''}`);
    }
    core.setFailed(`${report.summary.failedTests.length} test(s) failed.`);
    return;
  }

  if (report.verdict === 'ERROR') {
    core.setFailed(`Run ${runId} ended with ERROR${report.errorSource ? ` (source: ${report.errorSource})` : ''}.`);
    return;
  }

  core.info('All tests passed.');
}

run().catch((err: Error) => {
  core.setFailed(err.message);
});
