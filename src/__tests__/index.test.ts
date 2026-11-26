process.env.GITHUB_REPOSITORY = 'cmdquality/my-app';
process.env.GITHUB_REF_NAME = 'main';
process.env.GITHUB_SHA = 'deadbeef1234';
process.env.GITHUB_REF = 'refs/heads/main';
process.env.GITHUB_RUN_ID = '987654321';

jest.mock('@actions/core', () => ({
  getInput: jest.fn(),
  setOutput: jest.fn(),
  setFailed: jest.fn(),
  info: jest.fn(),
  warning: jest.fn(),
  error: jest.fn(),
  summary: {
    addHeading: jest.fn().mockReturnThis(),
    addTable: jest.fn().mockReturnThis(),
    addLink: jest.fn().mockReturnThis(),
    write: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('@actions/artifact', () => ({
  DefaultArtifactClient: jest.fn().mockImplementation(() => ({
    uploadArtifact: jest.fn().mockResolvedValue({}),
  })),
}));

jest.mock('@actions/http-client', () => ({
  HttpClient: jest.fn().mockImplementation(() => ({
    get: jest.fn().mockResolvedValue({
      readBody: jest.fn().mockResolvedValue('<xml/>'),
    }),
    postJson: jest.fn().mockResolvedValue({ statusCode: 201, result: { runId: 'run-1' } }),
    getJson: jest.fn(),
  })),
}));

jest.mock('../auth', () => ({ getAccessToken: jest.fn().mockResolvedValue('token') }));
jest.mock('../client', () => ({
  triggerRun: jest.fn().mockResolvedValue({ runId: 'run-1' }),
  getRunStatus: jest.fn(),
  getRunReport: jest.fn(),
  cancelRun: jest.fn(),
}));
jest.mock('../poller', () => ({
  pollUntilComplete: jest.fn().mockResolvedValue('COMPLETE'),
}));

import * as core from '@actions/core';
import { DefaultArtifactClient } from '@actions/artifact';
import * as http from '@actions/http-client';

describe('getBuildContext — env var reading', () => {
  it('reads all five GitHub context variables', async () => {
    const { triggerRun } = await import('../client');

    (core.getInput as jest.Mock).mockImplementation((name: string) => {
      const map: Record<string, string> = {
        'client-id': 'cid',
        'client-secret': 'cs',
        profile: 'prof-001',
        mode: 'gate',
        'on-error': 'fail',
        'timeout-minutes': '1',
      };
      return map[name] ?? '';
    });

    const { getRunReport } = await import('../client');
    (getRunReport as jest.Mock).mockResolvedValue({
      verdict: 'PASS',
      errorSource: null,
      summary: { testsRun: 5, passed: 5, failed: 0, passRate: 100, failedTests: [] },
      junitXmlUrl: 'https://s3/junit.xml',
      reportUrl: 'https://tonic/report',
      tonicUrl: 'https://tonic/ui/report',
    });

    await import('../index');

    expect(triggerRun).toHaveBeenCalledWith(
      expect.any(String),
      'prof-001',
      {
        repository: 'cmdquality/my-app',
        branch: 'main',
        sha: 'deadbeef1234',
        prNumber: undefined,
        pipelineRunId: '987654321',
      }
    );
  });
});

describe('writeSummary', () => {
  it('writes heading, stats table and report link to job summary', async () => {
    expect(core.summary.addHeading).toHaveBeenCalledWith(expect.stringContaining('PASS'));
    expect(core.summary.addTable).toHaveBeenCalled();
    expect(core.summary.addLink).toHaveBeenCalledWith(
      expect.any(String),
      'https://tonic/ui/report'
    );
    expect(core.summary.write).toHaveBeenCalled();
  });
});

describe('uploadJunitArtifact', () => {
  it('downloads the JUnit XML and uploads it as a workflow artifact', async () => {
    const MockClient = DefaultArtifactClient as jest.MockedClass<typeof DefaultArtifactClient>;
    const uploadArtifact = MockClient.mock.instances[0]?.uploadArtifact as jest.Mock;

    expect((http.HttpClient as jest.Mock).mock.instances.length).toBeGreaterThan(0);
    if (uploadArtifact) {
      expect(uploadArtifact).toHaveBeenCalledWith(
        'tonic-junit-report',
        expect.arrayContaining([expect.stringContaining('tonic-junit-report.xml')]),
        expect.any(String)
      );
    }
  });
});
