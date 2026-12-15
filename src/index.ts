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

const POST_DEPLOY_EVENTS = new Set(['deployment', 'deployment_status']);

/** A bad input is the caller's mistake, so it fails the step in every mode. */
class InputError extends Error {}

function getInputs(): ActionInputs {
  const mode = (core.getInput('mode') || 'gate') as Mode;
  const onError = (core.getInput('on-error') || 'fail') as OnError;

  if (mode !== 'gate' && mode !== 'report-only') {
    throw new InputError(`Invalid mode "${mode}". Expected "gate" or "report-only".`);
  }
  if (onError !== 'fail' && onError !== 'continue') {
    throw new InputError(`Invalid on-error "${onError}". Expected "fail" or "continue".`);
  }

  const runAddressId = core.getInput('run-address-id', { required: true });
  if (!/^ra_/.test(runAddressId)) {
    throw new InputError(
      `run-address-id "${runAddressId}" is not a run address ID. It starts with "ra_"; copy it from Pipeline connections in Tonic.`
    );
  }

  return {
    clientId: core.getInput('client-id', { required: true }),
    clientSecret: core.getInput('client-secret', { required: true }),
    runAddressId,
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

  // BRS Q8: detect trigger type for deploy-frequency metrics.
  // The 'trigger' input overrides auto-detection from GITHUB_EVENT_NAME.
  const triggerOverride = core.getInput('trigger') || undefined;
  const detectedTrigger = POST_DEPLOY_EVENTS.has(process.env.GITHUB_EVENT_NAME ?? '')
    ? 'post-deployment'
    : undefined;
  const triggerType = triggerOverride ?? detectedTrigger;

  const includeBranch = core.getInput('include-branch') === 'true';
  const rawBuildNumber = parseInt(process.env.GITHUB_RUN_NUMBER ?? '', 10);
  return {
    repository: process.env.GITHUB_REPOSITORY,
    branch: includeBranch ? process.env.GITHUB_REF_NAME : undefined,
    sha: process.env.GITHUB_SHA,
    prNumber: process.env.GITHUB_REF?.match(/refs\/pull\/(\d+)\//)?.[1],
    pipelineRunId: process.env.GITHUB_RUN_ID,
    buildNumber: isNaN(rawBuildNumber) ? undefined : rawBuildNumber,
    workflow: process.env.GITHUB_WORKFLOW,
    commitTimestamp,
    triggerType,
  };
}

async function writeSummary(report: RunReportResponse): Promise<void> {
  try {
    const icon = report.verdict === 'PASS' ? '✅' : report.verdict === 'FAIL' ? '❌' : '⚠️';
    const reportLink = report.tonicUrl ?? report.reportUrl;
    const { testsRun, failed, failedTests } = report.summary;

    const builder = core.summary
      .addHeading(`${icon} Tonic Suite — ${report.verdict}`)
      .addTable([
        [
          { data: 'Tests run', header: true },
          { data: 'Passed', header: true },
          { data: 'Failed', header: true },
          { data: 'Pass rate', header: true },
        ],
        [
          String(testsRun),
          String(report.summary.passed),
          String(failed),
          `${report.summary.passRate.toFixed(2)}%`,
        ],
      ]);

    // Explain when the run ended before any tests were recorded.
    if (testsRun === 0 && report.verdict !== 'PASS') {
      const sourceNote = report.errorSource ? ` (source: ${report.errorSource})` : '';
      builder.addRaw(
        `<p>⚠️ The run ended with <strong>${report.verdict}</strong> before any tests were recorded${sourceNote}. This is typically a configuration or environment issue.</p>`,
        true
      );
    }

    // List failed tests in a collapsible section.
    if (failedTests.length > 0) {
      const items = failedTests
        .map(t => {
          const label = t.suiteName ? `${t.suiteName} › ${t.name}` : t.name;
          return `<li>${label}${t.message ? ` — ${t.message}` : ''}</li>`;
        })
        .join('');
      builder.addDetails(
        `${failed} failed test${failed !== 1 ? 's' : ''}`,
        `<ul>${items}</ul>`
      );
    }

    await builder.addLink('View full report in Tonic Suite', reportLink).write();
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

async function generateFallbackJunit(report: RunReportResponse): Promise<void> {
  try {
    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const { testsRun, failed, failedTests } = report.summary;
    const verdict = report.verdict;
    const testcaseXml = failedTests.map(t => {
      const name = esc(`${t.suiteName ? `${t.suiteName} > ` : ''}${t.name}`);
      const cls  = esc(t.suiteName || 'tonic');
      const msg  = esc(t.message || 'Test failed');
      return `    <testcase name="${name}" classname="${cls}" time="0"><failure message="${msg}"/></testcase>`;
    });
    // When the run ended before any tests ran, add a synthetic testcase so JUnit parsers surface the failure.
    const noTestsRan = testsRun === 0 && failedTests.length === 0;
    if (noTestsRan) {
      const src = report.errorSource ? ` (source: ${esc(report.errorSource)})` : '';
      if (verdict === 'ERROR') {
        testcaseXml.push(`    <testcase name="Tonic run" classname="tonic" time="0"><error message="Run ended with ERROR${src}"/></testcase>`);
      } else if (verdict === 'FAIL') {
        testcaseXml.push(`    <testcase name="Tonic run" classname="tonic" time="0"><failure message="Run ended with FAIL — no tests recorded${src}"/></testcase>`);
      }
    }
    const totalTests = testsRun || testcaseXml.length;
    const totalFailures = failed + (noTestsRan && verdict === 'FAIL' ? 1 : 0);
    const totalErrors = noTestsRan && verdict === 'ERROR' ? 1 : 0;
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      `<testsuites name="Tonic Suite" tests="${totalTests}" failures="${totalFailures}" errors="${totalErrors}" time="0">`,
      `  <testsuite name="Tonic Suite" tests="${totalTests}" failures="${totalFailures}" errors="${totalErrors}" skipped="0" time="0">`,
      ...testcaseXml,
      `  </testsuite>`,
      `</testsuites>`,
    ].join('\n');
    const tmpFile = path.join(os.tmpdir(), 'tonic-junit-report.xml');
    fs.writeFileSync(tmpFile, xml, 'utf8');
    const artifactClient = new DefaultArtifactClient();
    await artifactClient.uploadArtifact('tonic-junit-report', [tmpFile], os.tmpdir());
    core.info('JUnit report generated from run summary and uploaded as workflow artifact.');
  } catch (err) {
    core.warning(`Failed to generate JUnit artifact: ${(err as Error).message}`);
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

  // GitHub sends SIGINT first when a workflow is cancelled, then SIGTERM; handle both, cancel once.
  let cancelling = false;
  const onCancel = async (): Promise<void> => {
    if (cancelling) return;
    cancelling = true;
    core.info('Pipeline cancelled — cancelling Tonic run…');
    await cancelRun(auth, runId).catch(() => {});
    process.exit(1);
  };
  process.once('SIGINT', onCancel);
  process.once('SIGTERM', onCancel);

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
  } else {
    await generateFallbackJunit(report);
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
    // BRS §8.5: report-only never fails the step; in gate mode on-error decides.
    if (inputs.mode === 'gate' && inputs.onError === 'fail') {
      core.setFailed(msg);
    } else {
      core.warning(`${msg} Continuing because ${inputs.mode === 'report-only' ? 'mode is report-only' : 'on-error is set to "continue"'}.`);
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
  // A request error (Tonic unreachable, bad credentials) is an ERROR outcome: report-only and
  // on-error: continue must not fail the step (BRS §8.5, Q4). A bad input always fails.
  let tolerate = false;
  try {
    tolerate = core.getInput('mode') === 'report-only' || core.getInput('on-error') === 'continue';
  } catch { /* inputs unreadable */ }
  if (tolerate && !(err instanceof InputError)) {
    core.warning(`${err.message} Continuing because the step is report-only or on-error is "continue".`);
  } else {
    core.setFailed(err.message);
  }
});
