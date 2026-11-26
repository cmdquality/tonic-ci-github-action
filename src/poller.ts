import * as core from '@actions/core';
import { getRunStatus } from './client';
import { RunStatus } from './types';

const TERMINAL_STATES: RunStatus[] = ['COMPLETE', 'FAILED', 'ERROR', 'CANCELLED'];

// Backoff intervals in ms: 10s → 20s → 30s → 60s (cap)
const BACKOFF_MS = [10_000, 20_000, 30_000, 60_000];

function jitter(ms: number): number {
  return ms + Math.floor(Math.random() * 3_000);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function pollUntilComplete(
  apiUrl: string,
  token: string,
  runId: string,
  timeoutMinutes: number
): Promise<RunStatus> {
  const deadline = Date.now() + timeoutMinutes * 60 * 1_000;
  let attempt = 0;

  while (true) {
    const { status } = await getRunStatus(apiUrl, token, runId);
    core.info(`Run ${runId} — status: ${status}`);

    if (TERMINAL_STATES.includes(status)) {
      return status;
    }

    if (Date.now() >= deadline) {
      core.warning(`Run ${runId} did not complete within ${timeoutMinutes} minutes.`);
      return 'ERROR';
    }

    const delay = jitter(BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)]);
    core.info(`Next check in ${Math.round(delay / 1000)}s…`);
    await sleep(delay);
    attempt++;
  }
}
