import { pollUntilComplete } from '../poller';
import * as client from '../client';
import * as core from '@actions/core';

jest.mock('../client');
jest.mock('@actions/core', () => ({
  info: jest.fn(),
  warning: jest.fn(),
}));

const mockGetRunStatus = client.getRunStatus as jest.MockedFunction<typeof client.getRunStatus>;

const BASE = { apiUrl: 'https://api.example.com', token: 'tok', runId: 'run-1' };

describe('pollUntilComplete', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns COMPLETE immediately when first poll is terminal', async () => {
    mockGetRunStatus.mockResolvedValueOnce({ runId: BASE.runId, status: 'COMPLETE' });
    const promise = pollUntilComplete(BASE.apiUrl, BASE.token, BASE.runId, 30);
    jest.runAllTimersAsync();
    expect(await promise).toBe('COMPLETE');
  });

  it('returns FAILED when run fails on second poll', async () => {
    mockGetRunStatus
      .mockResolvedValueOnce({ runId: BASE.runId, status: 'RUNNING' })
      .mockResolvedValueOnce({ runId: BASE.runId, status: 'FAILED' });

    const promise = pollUntilComplete(BASE.apiUrl, BASE.token, BASE.runId, 30);
    await jest.runAllTimersAsync();
    expect(await promise).toBe('FAILED');
  });

  it('returns CANCELLED when run is cancelled', async () => {
    mockGetRunStatus.mockResolvedValueOnce({ runId: BASE.runId, status: 'CANCELLED' });
    const promise = pollUntilComplete(BASE.apiUrl, BASE.token, BASE.runId, 30);
    jest.runAllTimersAsync();
    expect(await promise).toBe('CANCELLED');
  });

  it('returns ERROR when timeout expires before terminal state', async () => {
    mockGetRunStatus.mockResolvedValue({ runId: BASE.runId, status: 'RUNNING' });

    const timeoutMinutes = 0; // expires immediately
    const promise = pollUntilComplete(BASE.apiUrl, BASE.token, BASE.runId, timeoutMinutes);
    await jest.runAllTimersAsync();
    expect(await promise).toBe('ERROR');
    expect(core.warning).toHaveBeenCalledWith(expect.stringContaining('did not complete'));
  });
});
