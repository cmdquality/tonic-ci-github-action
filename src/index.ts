import * as core from '@actions/core';
import { getAccessToken } from './auth';
import { triggerRun, getRunReport } from './client';
import { pollUntilComplete } from './poller';
import { ActionInputs, Mode, OnError } from './types';

function getInputs(): ActionInputs {
  const mode = (core.getInput('mode') || 'gate') as Mode;
  const onError = (core.getInput('on-error') || 'fail') as OnError;

  if (mode !== 'gate' && mode !== 'report-only') {
    throw new Error(`Invalid mode "${mode}". Expected "gate" or "report-only".`);
  }
  if (onError !== 'fail' && onError !== 'continue') {
    throw new Error(`Invalid on-error "${onError}". Expected "fail" or "continue".`);
  }

  return {
    clientId: core.getInput('client-id', { required: true }),
    clientSecret: core.getInput('client-secret', { required: true }),
    profile: core.getInput('profile', { required: true }),
    mode,
    onError,
    timeoutMinutes: parseInt(core.getInput('timeout-minutes') || '30', 10),
  };
}

async function run(): Promise<void> {
  const inputs = getInputs();

  core.info('Fetching Tonic access token…');
  const token = await getAccessToken(inputs.clientId, inputs.clientSecret);

  core.info(`Triggering run for profile ${inputs.profile}…`);
  const { runId } = await triggerRun(token, inputs.profile);
  core.info(`Run started — ID: ${runId}`);
  core.setOutput('run-id', runId);

  core.info('Waiting for run to complete…');
  const finalStatus = await pollUntilComplete(token, runId, inputs.timeoutMinutes);

  if (finalStatus === 'CANCELLED') {
    core.setFailed(`Run ${runId} was cancelled.`);
    return;
  }

  core.info('Fetching run report…');
  const report = await getRunReport(token, runId);

  core.setOutput('verdict', report.verdict);
  core.setOutput('pass-rate', report.summary.passRate.toFixed(2));
  core.setOutput('report-url', report.reportUrl);

  core.info(`Verdict: ${report.verdict} — pass rate: ${report.summary.passRate.toFixed(2)}%`);

  if (report.verdict === 'FAIL') {
    for (const test of report.summary.failedTests) {
      core.error(
        `FAILED: ${test.suiteName ? `${test.suiteName} › ` : ''}${test.name}` +
        `${test.message ? ` — ${test.message}` : ''}`
      );
    }
    if (inputs.mode === 'gate') {
      core.setFailed(`${report.summary.failed} test(s) failed.`);
    } else {
      core.warning(`${report.summary.failed} test(s) failed (report-only mode — job continues).`);
    }
    return;
  }

  if (report.verdict === 'ERROR') {
    const msg = `Run ${runId} ended with ERROR${report.errorSource ? ` (source: ${report.errorSource})` : ''}.`;
    if (inputs.onError === 'fail') {
      core.setFailed(msg);
    } else {
      core.warning(`${msg} Continuing because on-error is set to "continue".`);
    }
    return;
  }

  core.info('All tests passed.');
}

run().catch((err: Error) => {
  core.setFailed(err.message);
});
