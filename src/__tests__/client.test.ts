import { triggerRun, getRunStatus, getRunReport, cancelRun } from '../client';
import * as http from '@actions/http-client';

jest.mock('@actions/http-client');

const MockHttpClient = http.HttpClient as jest.MockedClass<typeof http.HttpClient>;

const TOKEN = 'bearer-tok';
const RUN_ID = 'run-abc123';
const BUILD_CONTEXT = {
  repository: 'cmdquality/my-app',
  branch: 'main',
  sha: 'deadbeef',
  prNumber: undefined,
  pipelineRunId: '987654',
};

function mockJson<T>(statusCode: number, result: T) {
  return { statusCode, result };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('triggerRun', () => {
  it('POSTs profileId and buildContext, returns runId', async () => {
    const postJson = jest.fn().mockResolvedValue(mockJson(201, { runId: RUN_ID }));
    MockHttpClient.mockImplementation(() => ({ postJson } as unknown as http.HttpClient));

    const result = await triggerRun(TOKEN, 'prof-001', BUILD_CONTEXT);

    expect(postJson).toHaveBeenCalledWith(
      expect.stringContaining('/ci/runs'),
      { profileId: 'prof-001', buildContext: BUILD_CONTEXT }
    );
    expect(result.runId).toBe(RUN_ID);
  });

  it('throws when status is not 200 or 201', async () => {
    const postJson = jest.fn().mockResolvedValue(mockJson(403, null));
    MockHttpClient.mockImplementation(() => ({ postJson } as unknown as http.HttpClient));

    await expect(triggerRun(TOKEN, 'prof-001', BUILD_CONTEXT)).rejects.toThrow('403');
  });
});

describe('getRunStatus', () => {
  it('GETs run status by runId', async () => {
    const getJson = jest.fn().mockResolvedValue(mockJson(200, { runId: RUN_ID, status: 'RUNNING' }));
    MockHttpClient.mockImplementation(() => ({ getJson } as unknown as http.HttpClient));

    const result = await getRunStatus(TOKEN, RUN_ID);

    expect(getJson).toHaveBeenCalledWith(expect.stringContaining(`/ci/runs/${RUN_ID}`));
    expect(result.status).toBe('RUNNING');
  });

  it('throws on non-200', async () => {
    const getJson = jest.fn().mockResolvedValue(mockJson(404, null));
    MockHttpClient.mockImplementation(() => ({ getJson } as unknown as http.HttpClient));

    await expect(getRunStatus(TOKEN, RUN_ID)).rejects.toThrow('404');
  });
});

describe('getRunReport', () => {
  it('GETs the report from the /report endpoint', async () => {
    const report = { verdict: 'PASS', summary: { testsRun: 10, passed: 10, failed: 0, passRate: 100, failedTests: [] }, junitXmlUrl: 'https://s3/junit.xml', reportUrl: 'https://tonic/report' };
    const getJson = jest.fn().mockResolvedValue(mockJson(200, report));
    MockHttpClient.mockImplementation(() => ({ getJson } as unknown as http.HttpClient));

    const result = await getRunReport(TOKEN, RUN_ID);

    expect(getJson).toHaveBeenCalledWith(expect.stringContaining(`/ci/runs/${RUN_ID}/report`));
    expect(result.verdict).toBe('PASS');
  });
});

describe('cancelRun', () => {
  it('POSTs to the cancel endpoint', async () => {
    const postJson = jest.fn().mockResolvedValue(mockJson(200, {}));
    MockHttpClient.mockImplementation(() => ({ postJson } as unknown as http.HttpClient));

    await cancelRun(TOKEN, RUN_ID);

    expect(postJson).toHaveBeenCalledWith(
      expect.stringContaining(`/ci/runs/${RUN_ID}/cancel`),
      {}
    );
  });

  it('does not throw on a non-200 cancel response', async () => {
    const postJson = jest.fn().mockResolvedValue(mockJson(404, null));
    MockHttpClient.mockImplementation(() => ({ postJson } as unknown as http.HttpClient));

    await expect(cancelRun(TOKEN, RUN_ID)).resolves.not.toThrow();
  });
});
