import { execSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as core from '@actions/core';
import * as http from '@actions/http-client';
import { DefaultArtifactClient } from '@actions/artifact';
import { buildBasicAuth } from './auth';
import { triggerRun, getRunReport, cancelRun } from './client';
import { pollUntilComplete } from './poller';
import { ActionInputs, BuildContext, Mode, OnError, RunReportResponse } from './types';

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
    runAddressId: core.getInput('run-address-id', { required: true }),
    mode,
    onError,
    timeoutMinutes: parseInt(core.getInput('timeout-minutes') || '30', 10),
  };
}

function getBuildContext(): BuildContext {
  let commitTimestamp: string | undefined;
  try {
    const raw = execSync('git log -1 --format=%cI HEAD', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (raw) commitTimestamp = raw;
  } catch {
    // no git binary or no checkout before this step — feedback time will be unavailable
  }

  const rawBuildNumber = parseInt(process.env.GITHUB_RUN_NUMBER ?? '', 10);
  return {
    repository: process.env.GITHUB_REPOSITORY,
    branch: process.env.GITHUB_REF_NAME,
    sha: process.env.GITHUB_SHA,
    prNumber: process.env.GITHUB_REF?.match(/refs\/pull\/(\d+)\//)?.[1],
    pipelineRunId: process.env.GITHUB_RUN_ID,
    buildNumber: isNaN(rawBuildNumber) ? undefined : rawBuildNumber,
    workflow: process.env.GITHUB_WORKFLOW,
    commitTimestamp,
  };
}

async function writeSummary(report: RunReportResponse): Promise<void> {
  try {
    const icon = report.verdict === 'PASS' ? '✅' : report.verdict === 'FAIL' ? '❌' : '⚠️';
    const reportLink = report.tonicUrl ?? report.reportUrl;

    await core.summary
      .addHeading(`${icon} Tonic Suite — ${report.verdict}`)
      .addTable([
        [
          { data: 'Tests run', header: true },
          { data: 'Passed', header: true },
          { data: 'Failed', header: true },
          { data: 'Pass rate', header: true },
        ],
        [
          String(report.summary.testsRun),
          String(report.summary.passed),
          String(report.summary.failed),
          `${report.summary.passRate.toFixed(2)}%`,
        ],
      ])
      .addLink('View full report in Tonic Suite', reportLink)
      .write();
  } catch (err) {
    core.warning(`Failed to write job summary: ${(err as Error).message}`);
  }
}

async function uploadJunitArtifact(junitXmlUrl: string): Promise<void> {
  try {
    const client = new http.HttpClient('tonic-ci-github-action');
    const response = await client.get(junitXmlUrl);
    const xml = await response.readBody();
    const tmpFile = path.join(os.tmpdir(), 'tonic-junit-report.xml');
    fs.writeFileSync(tmpFile, xml, 'utf8');
    const artifactClient = new DefaultArtifactClient();
    await artifactClient.uploadArtifact('tonic-junit-report', [tmpFile], os.tmpdir());
    core.info('JUnit report uploaded as workflow artifact.');
  } catch (err) {
    core.warning(`Failed to upload JUnit artifact: ${(err as Error).message}`);
  }
}

async function run(): Promise<void> {
  const inputs = getInputs();
  const buildContext = getBuildContext();

  const auth = buildBasicAuth(inputs.clientId, inputs.clientSecret);

  core.info(`Triggering run for address ${inputs.runAddressId}…`);
  const { runId } = await triggerRun(auth, inputs.runAddressId, buildContext);
  core.info(`Run started — ID: ${runId}`);
  core.setOutput('run-id', runId);

  process.once('SIGTERM', async () => {
    core.info('Pipeline cancelled — cancelling Tonic run…');
    await cancelRun(auth, runId).catch(() => {});
    process.exit(1);
  });

  core.info('Waiting for run to complete…');
  const finalStatus = await pollUntilComplete(auth, runId, inputs.timeoutMinutes);

  if (finalStatus === 'CANCELLED') {
    core.setFailed(`Run ${runId} was cancelled.`);
    return;
  }

  core.info('Fetching run report…');
  const report = await getRunReport(auth, runId);

  core.setOutput('verdict', report.verdict);
  core.setOutput('pass-rate', report.summary.passRate.toFixed(2));
  core.setOutput('report-url', report.reportUrl);
  if (report.tonicUrl) {
    core.setOutput('tonic-url', report.tonicUrl);
  }

  core.info(`Verdict: ${report.verdict} — pass rate: ${report.summary.passRate.toFixed(2)}%`);

  await writeSummary(report);
  if (report.junitXmlUrl) {
    await uploadJunitArtifact(report.junitXmlUrl);
  }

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

  if (report.verdict === 'CANCELLED') {
    core.setFailed(`Run ${runId} was cancelled.`);
    return;
  }

  core.info('All tests passed.');
}

run().catch((err: Error) => {
  core.setFailed(err.message);
});
