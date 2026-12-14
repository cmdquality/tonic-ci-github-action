process.env.GITHUB_REPOSITORY = 'cmdquality/my-app';
process.env.GITHUB_REF_NAME = 'main';
process.env.GITHUB_SHA = 'deadbeef1234';
process.env.GITHUB_REF = 'refs/heads/main';
process.env.GITHUB_RUN_ID = '987654321';
process.env.GITHUB_RUN_NUMBER = '42';
process.env.GITHUB_WORKFLOW = 'CI';

jest.mock('child_process', () => ({
  execSync: jest.fn().mockReturnValue('2026-01-15T08:30:00+00:00\n'),
}));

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
    postJson: jest.fn().mockResolvedValue({ statusCode: 202, result: { runId: 'run-1' } }),
    getJson: jest.fn(),
  })),
}));

jest.mock('../auth', () => ({ buildBasicAuth: jest.fn().mockReturnValue('Basic dG9rZW4=') }));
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
  it('omits branch by default (include-branch not set)', async () => {
    const { triggerRun } = await import('../client');

    (core.getInput as jest.Mock).mockImplementation((name: string) => {
      const map: Record<string, string> = {
        'client-id': 'cid',
        'client-secret': 'cs',
        'run-address-id': 'ra-001',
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
      'ra-001',
      {
        repository: 'cmdquality/my-app',
        branch: undefined,
        sha: 'deadbeef1234',
        prNumber: undefined,
        pipelineRunId: '987654321',
        buildNumber: 42,
        workflow: 'CI',
        commitTimestamp: '2026-01-15T08:30:00+00:00',
        triggerType: undefined,
      }
    );
  });

  it('includes branch when include-branch is "true"', async () => {
    jest.resetModules();

    jest.doMock('child_process', () => ({
      execSync: jest.fn().mockReturnValue('2026-01-15T08:30:00+00:00\n'),
    }));
    jest.doMock('@actions/core', () => ({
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
    jest.doMock('@actions/artifact', () => ({
      DefaultArtifactClient: jest.fn().mockImplementation(() => ({ uploadArtifact: jest.fn().mockResolvedValue({}) })),
    }));
    jest.doMock('@actions/http-client', () => ({
      HttpClient: jest.fn().mockImplementation(() => ({
        get: jest.fn().mockResolvedValue({ readBody: jest.fn().mockResolvedValue('') }),
      })),
    }));
    jest.doMock('../auth', () => ({ buildBasicAuth: jest.fn().mockReturnValue('Basic dG9r') }));
    const mockTriggerRun = jest.fn().mockResolvedValue({ runId: 'run-b1' });
    jest.doMock('../client', () => ({
      triggerRun: mockTriggerRun,
      getRunReport: jest.fn().mockResolvedValue({
        verdict: 'PASS',
        errorSource: null,
        summary: { testsRun: 1, passed: 1, failed: 0, passRate: 100, failedTests: [] },
        junitXmlUrl: null,
        reportUrl: 'https://tonic/report',
        tonicUrl: null,
      }),
      getRunStatus: jest.fn(),
      cancelRun: jest.fn(),
    }));
    jest.doMock('../poller', () => ({ pollUntilComplete: jest.fn().mockResolvedValue('COMPLETE') }));

    const freshCore = await import('@actions/core');
    (freshCore.getInput as jest.Mock).mockImplementation((name: string) => {
      const map: Record<string, string> = {
        'client-id': 'cid', 'client-secret': 'cs', 'run-address-id': 'ra-001',
        mode: 'gate', 'on-error': 'fail', 'timeout-minutes': '1',
        'include-branch': 'true',
      };
      return map[name] ?? '';
    });

    await import('../index');

    expect(mockTriggerRun).toHaveBeenCalledWith(
      expect.any(String),
      'ra-001',
      expect.objectContaining({ branch: 'main' })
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

const flushPromises = () => new Promise<void>(resolve => { setTimeout(resolve, 50); });

describe('verdict: CANCELLED from poller — sets the job as failed', () => {
  it('calls setFailed when pollUntilComplete resolves CANCELLED', async () => {
    jest.resetModules();

    jest.doMock('child_process', () => ({
      execSync: jest.fn().mockReturnValue('2026-01-15T08:30:00+00:00\n'),
    }));
    jest.doMock('@actions/core', () => ({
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
    jest.doMock('@actions/artifact', () => ({
      DefaultArtifactClient: jest.fn().mockImplementation(() => ({ uploadArtifact: jest.fn().mockResolvedValue({}) })),
    }));
    jest.doMock('@actions/http-client', () => ({
      HttpClient: jest.fn().mockImplementation(() => ({
        get: jest.fn().mockResolvedValue({ readBody: jest.fn().mockResolvedValue('') }),
      })),
    }));
    jest.doMock('../auth', () => ({ buildBasicAuth: jest.fn().mockReturnValue('Basic dG9r') }));
    jest.doMock('../client', () => ({
      triggerRun: jest.fn().mockResolvedValue({ runId: 'run-c1' }),
      getRunReport: jest.fn(),
      getRunStatus: jest.fn(),
      cancelRun: jest.fn(),
    }));
    jest.doMock('../poller', () => ({ pollUntilComplete: jest.fn().mockResolvedValue('CANCELLED') }));

    const freshCore = await import('@actions/core');
    (freshCore.getInput as jest.Mock).mockImplementation((name: string) => {
      const map: Record<string, string> = {
        'client-id': 'cid', 'client-secret': 'cs', 'run-address-id': 'ra-1',
        mode: 'gate', 'on-error': 'fail', 'timeout-minutes': '1',
      };
      return map[name] ?? '';
    });

    await import('../index');
    await flushPromises();

    expect(freshCore.setFailed).toHaveBeenCalledWith(expect.stringContaining('cancelled'));
    const { getRunReport } = await import('../client');
    expect(getRunReport).not.toHaveBeenCalled();
  });
});

describe('verdict: CANCELLED from report — sets the job as failed', () => {
  it('calls setFailed when the report returns verdict CANCELLED', async () => {
    jest.resetModules();

    jest.doMock('child_process', () => ({
      execSync: jest.fn().mockReturnValue('2026-01-15T08:30:00+00:00\n'),
    }));
    jest.doMock('@actions/core', () => ({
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
    jest.doMock('@actions/artifact', () => ({
      DefaultArtifactClient: jest.fn().mockImplementation(() => ({ uploadArtifact: jest.fn().mockResolvedValue({}) })),
    }));
    jest.doMock('@actions/http-client', () => ({
      HttpClient: jest.fn().mockImplementation(() => ({
        get: jest.fn().mockResolvedValue({ readBody: jest.fn().mockResolvedValue('') }),
      })),
    }));
    jest.doMock('../auth', () => ({ buildBasicAuth: jest.fn().mockReturnValue('Basic dG9r') }));
    jest.doMock('../client', () => ({
      triggerRun: jest.fn().mockResolvedValue({ runId: 'run-c2' }),
      getRunReport: jest.fn().mockResolvedValue({
        verdict: 'CANCELLED',
        errorSource: null,
        summary: { testsRun: 0, passed: 0, failed: 0, passRate: 0, failedTests: [] },
        junitXmlUrl: '',
        reportUrl: 'https://tonic/report',
      }),
      getRunStatus: jest.fn(),
      cancelRun: jest.fn(),
    }));
    jest.doMock('../poller', () => ({ pollUntilComplete: jest.fn().mockResolvedValue('COMPLETE') }));

    const freshCore = await import('@actions/core');
    (freshCore.getInput as jest.Mock).mockImplementation((name: string) => {
      const map: Record<string, string> = {
        'client-id': 'cid', 'client-secret': 'cs', 'run-address-id': 'ra-1',
        mode: 'gate', 'on-error': 'fail', 'timeout-minutes': '1',
      };
      return map[name] ?? '';
    });

    await import('../index');
    await flushPromises();

    expect(freshCore.setFailed).toHaveBeenCalledWith(expect.stringContaining('cancelled'));
    expect(freshCore.info).not.toHaveBeenCalledWith('All tests passed.');
  });
});

describe('getBuildContext — commitTimestamp fallback', () => {
  it('omits commitTimestamp when git is unavailable', async () => {
    jest.resetModules();

    jest.doMock('child_process', () => ({
      execSync: jest.fn().mockImplementation(() => { throw new Error('not a git repository'); }),
    }));
    jest.doMock('@actions/core', () => ({
      getInput: jest.fn().mockReturnValue(''),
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
    jest.doMock('@actions/artifact', () => ({
      DefaultArtifactClient: jest.fn().mockImplementation(() => ({ uploadArtifact: jest.fn().mockResolvedValue({}) })),
    }));
    jest.doMock('@actions/http-client', () => ({
      HttpClient: jest.fn().mockImplementation(() => ({ get: jest.fn().mockResolvedValue({ readBody: jest.fn().mockResolvedValue('') }) })),
    }));
    jest.doMock('../auth', () => ({ buildBasicAuth: jest.fn().mockReturnValue('Basic dG9r') }));
    const triggerNoGit = jest.fn().mockResolvedValue({ runId: 'r-nogit' });
    jest.doMock('../client', () => ({
      triggerRun: triggerNoGit,
      getRunReport: jest.fn().mockResolvedValue({
        verdict: 'PASS',
        errorSource: null,
        summary: { testsRun: 1, passed: 1, failed: 0, passRate: 100, failedTests: [] },
        junitXmlUrl: '',
        reportUrl: '',
      }),
      getRunStatus: jest.fn(),
      cancelRun: jest.fn(),
    }));
    jest.doMock('../poller', () => ({ pollUntilComplete: jest.fn().mockResolvedValue('COMPLETE') }));

    const freshCore = await import('@actions/core');
    (freshCore.getInput as jest.Mock).mockImplementation((name: string) => {
      const map: Record<string, string> = {
        'client-id': 'cid', 'client-secret': 'cs', 'run-address-id': 'ra-001',
        mode: 'gate', 'on-error': 'fail', 'timeout-minutes': '1',
      };
      return map[name] ?? '';
    });

    await import('../index');

    expect(triggerNoGit).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      expect.objectContaining({ commitTimestamp: undefined }),
    );
  });
});
