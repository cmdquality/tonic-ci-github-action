import { triggerRun, getRunStatus, getRunReport, cancelRun, describeFailure, summariseMembers } from '../client';
import * as http from '@actions/http-client';

jest.mock('@actions/http-client');

const MockHttpClient = http.HttpClient as jest.MockedClass<typeof http.HttpClient>;

const AUTH = 'Basic Y2xpX2FiYzEyMzpzZWNfeHl6NDU2';
const CI_RUN_ID = 'cirun_abc123';
const BUILD_CONTEXT = {
  repository: 'cmdquality/my-app',
  workflow: 'CI',
  buildNumber: 42,
};

function mockJson<T>(statusCode: number, result: T) {
  return { statusCode, result };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('triggerRun', () => {
  it('POSTs to /v1/run/{runAddressId} with pipeline body and returns ciRunId as runId', async () => {
    const postJson = jest.fn().mockResolvedValue(mockJson(202, { ciRunId: CI_RUN_ID }));
    MockHttpClient.mockImplementation(() => ({ postJson } as unknown as http.HttpClient));

    const result = await triggerRun(AUTH, 'ra-001', BUILD_CONTEXT);

    expect(postJson).toHaveBeenCalledWith(
      expect.stringContaining('/v1/run/ra-001'),
      { pipeline: { repositoryName: 'cmdquality/my-app', workflowName: 'CI', buildNumber: 42 } }
    );
    expect(result.runId).toBe(CI_RUN_ID);
  });

  it('throws when status is not 202', async () => {
    const postJson = jest.fn().mockResolvedValue(mockJson(403, null));
    MockHttpClient.mockImplementation(() => ({ postJson } as unknown as http.HttpClient));

    await expect(triggerRun(AUTH, 'ra-001', BUILD_CONTEXT)).rejects.toThrow('403');
  });

  it('omits pipeline fields that are undefined', async () => {
    const postJson = jest.fn().mockResolvedValue(mockJson(202, { ciRunId: CI_RUN_ID }));
    MockHttpClient.mockImplementation(() => ({ postJson } as unknown as http.HttpClient));

    await triggerRun(AUTH, 'ra-001', { buildNumber: 7 });

    expect(postJson).toHaveBeenCalledWith(
      expect.any(String),
      { pipeline: { buildNumber: 7 } }
    );
  });
});

describe('getRunStatus', () => {
  it('maps finished:false to RUNNING', async () => {
    const getJson = jest.fn().mockResolvedValue(mockJson(200, { finished: false, verdict: null }));
    MockHttpClient.mockImplementation(() => ({ getJson } as unknown as http.HttpClient));

    const result = await getRunStatus(AUTH, CI_RUN_ID);

    expect(getJson).toHaveBeenCalledWith(
      expect.stringContaining(`/v1/run/${CI_RUN_ID}/status`)
    );
    expect(result.status).toBe('RUNNING');
  });

  it('maps finished:true + verdict:PASS to COMPLETE', async () => {
    const getJson = jest.fn().mockResolvedValue(mockJson(200, { finished: true, verdict: 'PASS' }));
    MockHttpClient.mockImplementation(() => ({ getJson } as unknown as http.HttpClient));

    const result = await getRunStatus(AUTH, CI_RUN_ID);
    expect(result.status).toBe('COMPLETE');
  });

  it('maps finished:true + verdict:FAIL to FAILED', async () => {
    const getJson = jest.fn().mockResolvedValue(mockJson(200, { finished: true, verdict: 'FAIL' }));
    MockHttpClient.mockImplementation(() => ({ getJson } as unknown as http.HttpClient));

    const result = await getRunStatus(AUTH, CI_RUN_ID);
    expect(result.status).toBe('FAILED');
  });

  it('maps finished:true + verdict:CANCELLED to CANCELLED', async () => {
    const getJson = jest.fn().mockResolvedValue(mockJson(200, { finished: true, verdict: 'CANCELLED' }));
    MockHttpClient.mockImplementation(() => ({ getJson } as unknown as http.HttpClient));

    const result = await getRunStatus(AUTH, CI_RUN_ID);
    expect(result.status).toBe('CANCELLED');
  });

  it('maps finished:true + verdict:ERROR to ERROR', async () => {
    const getJson = jest.fn().mockResolvedValue(mockJson(200, { finished: true, verdict: 'ERROR' }));
    MockHttpClient.mockImplementation(() => ({ getJson } as unknown as http.HttpClient));

    const result = await getRunStatus(AUTH, CI_RUN_ID);
    expect(result.status).toBe('ERROR');
  });

  it('throws on non-200', async () => {
    const getJson = jest.fn().mockResolvedValue(mockJson(404, null));
    MockHttpClient.mockImplementation(() => ({ getJson } as unknown as http.HttpClient));

    await expect(getRunStatus(AUTH, CI_RUN_ID)).rejects.toThrow('404');
  });
});

describe('getRunReport', () => {
  it('fetches verdict from status and report URL from reports endpoint', async () => {
    const getJson = jest.fn()
      .mockResolvedValueOnce(mockJson(200, { verdict: 'PASS', errorSource: null }))
      .mockResolvedValueOnce(mockJson(200, {
        runs: [{ reports: [{ fileName: 'report.html', url: 'https://s3/report.html' }], logs: [] }],
      }));
    MockHttpClient.mockImplementation(() => ({ getJson } as unknown as http.HttpClient));

    const result = await getRunReport(AUTH, CI_RUN_ID);

    expect(getJson).toHaveBeenNthCalledWith(1,
      expect.stringContaining(`/v1/run/${CI_RUN_ID}/status`)
    );
    expect(getJson).toHaveBeenNthCalledWith(2,
      expect.stringContaining(`/v1/run/${CI_RUN_ID}/reports`)
    );
    expect(result.verdict).toBe('PASS');
    expect(result.reportUrl).toBe('https://s3/report.html');
    expect(result.summary.passRate).toBe(100);
  });

  it('extracts JUnit XML from logs when present', async () => {
    const getJson = jest.fn()
      .mockResolvedValueOnce(mockJson(200, { verdict: 'FAIL', errorSource: null }))
      .mockResolvedValueOnce(mockJson(200, {
        runs: [{
          reports: [{ fileName: 'report.html', url: 'https://s3/report.html' }],
          logs: [{ fileName: 'junit-report.xml', url: 'https://s3/junit.xml' }],
        }],
      }));
    MockHttpClient.mockImplementation(() => ({ getJson } as unknown as http.HttpClient));

    const result = await getRunReport(AUTH, CI_RUN_ID);
    expect(result.junitXmlUrl).toBe('https://s3/junit.xml');
    expect(result.summary.passRate).toBe(0);
  });

  it('still returns verdict if reports endpoint fails', async () => {
    const getJson = jest.fn()
      .mockResolvedValueOnce(mockJson(200, { verdict: 'ERROR', errorSource: 'PLATFORM' }))
      .mockRejectedValueOnce(new Error('S3 unavailable'));
    MockHttpClient.mockImplementation(() => ({ getJson } as unknown as http.HttpClient));

    const result = await getRunReport(AUTH, CI_RUN_ID);
    expect(result.verdict).toBe('ERROR');
    expect(result.errorSource).toBe('PLATFORM');
    expect(result.reportUrl).toBe('');
  });

  it('throws when status call returns non-200', async () => {
    const getJson = jest.fn().mockResolvedValue(mockJson(500, null));
    MockHttpClient.mockImplementation(() => ({ getJson } as unknown as http.HttpClient));

    await expect(getRunReport(AUTH, CI_RUN_ID)).rejects.toThrow('500');
  });
});

describe('cancelRun', () => {
  it('POSTs to /v1/run/{runId}/cancel', async () => {
    const postJson = jest.fn().mockResolvedValue(mockJson(202, {}));
    MockHttpClient.mockImplementation(() => ({ postJson } as unknown as http.HttpClient));

    await cancelRun(AUTH, CI_RUN_ID);

    expect(postJson).toHaveBeenCalledWith(
      expect.stringContaining(`/v1/run/${CI_RUN_ID}/cancel`),
      {}
    );
  });

  it('does not throw on a non-200 cancel response', async () => {
    const postJson = jest.fn().mockResolvedValue(mockJson(404, null));
    MockHttpClient.mockImplementation(() => ({ postJson } as unknown as http.HttpClient));

    await expect(cancelRun(AUTH, CI_RUN_ID)).resolves.not.toThrow();
  });
});

describe('summariseMembers', () => {
  it('counts passed and failed scripts and lists the failed ones with their reason', () => {
    const r = summariseMembers([
      { runId: 'r1', displayName: 'Login', status: 'PASSED' },
      { runId: 'r2', displayName: 'Checkout', status: 'FAILED', failureReason: 'Timeout' },
    ], 'FAIL');
    expect(r).toMatchObject({ testsRun: 2, passed: 1, failed: 1, passRate: 50 });
    expect(r.failedTests).toEqual([{ name: 'Checkout', message: 'Timeout' }]);
  });

  it('falls back to the verdict when no members are returned', () => {
    expect(summariseMembers(null, 'PASS')).toMatchObject({ testsRun: 0, passRate: 100 });
    expect(summariseMembers(undefined, 'ERROR')).toMatchObject({ testsRun: 0, passRate: 0 });
  });
});

describe('describeFailure', () => {
  it('includes errorCode and message from the body', () => {
    expect(describeFailure('Failed to trigger run', 400, { errorCode: 'VALIDATION_FAILED', message: 'bad id' }))
      .toBe('Failed to trigger run (400 VALIDATION_FAILED): bad id');
  });
  it('copes with an empty body', () => {
    expect(describeFailure('Failed', 500, null)).toBe('Failed (500)');
  });
});
