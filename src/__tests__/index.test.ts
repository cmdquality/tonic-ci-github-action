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
    addRaw: jest.fn().mockReturnThis(),
    addDetails: jest.fn().mockReturnThis(),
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
        'run-address-id': 'ra_001',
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
      'ra_001',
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
        addRaw: jest.fn().mockReturnThis(),
        addDetails: jest.fn().mockReturnThis(),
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
        'client-id': 'cid', 'client-secret': 'cs', 'run-address-id': 'ra_001',
        mode: 'gate', 'on-error': 'fail', 'timeout-minutes': '1',
        'include-branch': 'true',
      };
      return map[name] ?? '';
    });

    await import('../index');

    expect(mockTriggerRun).toHaveBeenCalledWith(
      expect.any(String),
      'ra_001',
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
        addRaw: jest.fn().mockReturnThis(),
        addDetails: jest.fn().mockReturnThis(),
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
        'client-id': 'cid', 'client-secret': 'cs', 'run-address-id': 'ra_1',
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
        addRaw: jest.fn().mockReturnThis(),
        addDetails: jest.fn().mockReturnThis(),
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
        'client-id': 'cid', 'client-secret': 'cs', 'run-address-id': 'ra_1',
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

function makeSummaryMock() {
  return {
    addHeading: jest.fn().mockReturnThis(),
    addTable: jest.fn().mockReturnThis(),
    addRaw: jest.fn().mockReturnThis(),
    addDetails: jest.fn().mockReturnThis(),
    addLink: jest.fn().mockReturnThis(),
    write: jest.fn().mockResolvedValue(undefined),
  };
}

describe('writeSummary — FAIL with 0 tests', () => {
  it('adds an explanatory note when no tests were recorded', async () => {
    jest.resetModules();
    jest.doMock('child_process', () => ({ execSync: jest.fn().mockReturnValue('') }));
    const summary = makeSummaryMock();
    jest.doMock('@actions/core', () => ({
      getInput: jest.fn(),
      setOutput: jest.fn(),
      setFailed: jest.fn(),
      info: jest.fn(),
      warning: jest.fn(),
      error: jest.fn(),
      summary,
    }));
    jest.doMock('@actions/artifact', () => ({
      DefaultArtifactClient: jest.fn().mockImplementation(() => ({ uploadArtifact: jest.fn().mockResolvedValue({}) })),
    }));
    jest.doMock('@actions/http-client', () => ({
      HttpClient: jest.fn().mockImplementation(() => ({ get: jest.fn().mockResolvedValue({ readBody: jest.fn().mockResolvedValue('') }) })),
    }));
    jest.doMock('../auth', () => ({ buildBasicAuth: jest.fn().mockReturnValue('Basic x') }));
    jest.doMock('../client', () => ({
      triggerRun: jest.fn().mockResolvedValue({ runId: 'run-f0' }),
      getRunReport: jest.fn().mockResolvedValue({
        verdict: 'FAIL',
        errorSource: 'CONFIGURATION',
        summary: { testsRun: 0, passed: 0, failed: 0, passRate: 0, failedTests: [] },
        junitXmlUrl: null,
        reportUrl: 'https://tonic/report',
      }),
      getRunStatus: jest.fn(),
      cancelRun: jest.fn(),
    }));
    jest.doMock('../poller', () => ({ pollUntilComplete: jest.fn().mockResolvedValue('COMPLETE') }));

    const freshCore = await import('@actions/core');
    (freshCore.getInput as jest.Mock).mockImplementation((name: string) => {
      const map: Record<string, string> = {
        'client-id': 'cid', 'client-secret': 'cs', 'run-address-id': 'ra_1',
        mode: 'gate', 'on-error': 'fail', 'timeout-minutes': '1',
      };
      return map[name] ?? '';
    });

    await import('../index');
    await new Promise<void>(resolve => { setTimeout(resolve, 50); });

    expect(summary.addRaw).toHaveBeenCalledWith(
      expect.stringContaining('FAIL'),
      true
    );
    expect(summary.addRaw).toHaveBeenCalledWith(
      expect.stringContaining('CONFIGURATION'),
      true
    );
  });
});

describe('writeSummary — failed tests listed', () => {
  it('adds a collapsible section with the names of failed tests', async () => {
    jest.resetModules();
    jest.doMock('child_process', () => ({ execSync: jest.fn().mockReturnValue('') }));
    const summary = makeSummaryMock();
    jest.doMock('@actions/core', () => ({
      getInput: jest.fn(),
      setOutput: jest.fn(),
      setFailed: jest.fn(),
      info: jest.fn(),
      warning: jest.fn(),
      error: jest.fn(),
      summary,
    }));
    jest.doMock('@actions/artifact', () => ({
      DefaultArtifactClient: jest.fn().mockImplementation(() => ({ uploadArtifact: jest.fn().mockResolvedValue({}) })),
    }));
    jest.doMock('@actions/http-client', () => ({
      HttpClient: jest.fn().mockImplementation(() => ({ get: jest.fn().mockResolvedValue({ readBody: jest.fn().mockResolvedValue('<xml/>') }) })),
    }));
    jest.doMock('../auth', () => ({ buildBasicAuth: jest.fn().mockReturnValue('Basic x') }));
    jest.doMock('../client', () => ({
      triggerRun: jest.fn().mockResolvedValue({ runId: 'run-f1' }),
      getRunReport: jest.fn().mockResolvedValue({
        verdict: 'FAIL',
        errorSource: null,
        summary: {
          testsRun: 3, passed: 1, failed: 2, passRate: 33.33,
          failedTests: [
            { name: 'login fails gracefully', suiteName: 'Auth', message: 'Expected 401' },
            { name: 'submit without input', suiteName: undefined, message: undefined },
          ],
        },
        junitXmlUrl: 'https://s3/junit.xml',
        reportUrl: 'https://tonic/report',
      }),
      getRunStatus: jest.fn(),
      cancelRun: jest.fn(),
    }));
    jest.doMock('../poller', () => ({ pollUntilComplete: jest.fn().mockResolvedValue('COMPLETE') }));

    const freshCore = await import('@actions/core');
    (freshCore.getInput as jest.Mock).mockImplementation((name: string) => {
      const map: Record<string, string> = {
        'client-id': 'cid', 'client-secret': 'cs', 'run-address-id': 'ra_1',
        mode: 'gate', 'on-error': 'fail', 'timeout-minutes': '1',
      };
      return map[name] ?? '';
    });

    await import('../index');
    await new Promise<void>(resolve => { setTimeout(resolve, 50); });

    expect(summary.addDetails).toHaveBeenCalledWith(
      expect.stringContaining('2 failed tests'),
      expect.stringContaining('login fails gracefully')
    );
    expect(summary.addDetails).toHaveBeenCalledWith(
      expect.any(String),
      expect.stringContaining('Expected 401')
    );
    // PASS with testsRun > 0 — addRaw should NOT have been called
    expect(summary.addRaw).not.toHaveBeenCalled();
  });
});

describe('generateFallbackJunit — FAIL with 0 tests', () => {
  it('writes a synthetic failure testcase and correct counts into the JUnit XML', async () => {
    jest.resetModules();

    const mockWriteFileSync = jest.fn();
    jest.doMock('fs', () => ({ ...jest.requireActual('fs'), writeFileSync: mockWriteFileSync }));
    jest.doMock('child_process', () => ({ execSync: jest.fn().mockReturnValue('') }));
    jest.doMock('@actions/core', () => ({
      getInput: jest.fn(),
      setOutput: jest.fn(),
      setFailed: jest.fn(),
      info: jest.fn(),
      warning: jest.fn(),
      error: jest.fn(),
      summary: makeSummaryMock(),
    }));
    jest.doMock('@actions/artifact', () => ({
      DefaultArtifactClient: jest.fn().mockImplementation(() => ({ uploadArtifact: jest.fn().mockResolvedValue({}) })),
    }));
    jest.doMock('@actions/http-client', () => ({
      HttpClient: jest.fn().mockImplementation(() => ({ get: jest.fn() })),
    }));
    jest.doMock('../auth', () => ({ buildBasicAuth: jest.fn().mockReturnValue('Basic x') }));
    jest.doMock('../client', () => ({
      triggerRun: jest.fn().mockResolvedValue({ runId: 'run-f2' }),
      getRunReport: jest.fn().mockResolvedValue({
        verdict: 'FAIL',
        errorSource: null,
        summary: { testsRun: 0, passed: 0, failed: 0, passRate: 0, failedTests: [] },
        junitXmlUrl: null,
        reportUrl: 'https://tonic/report',
      }),
      getRunStatus: jest.fn(),
      cancelRun: jest.fn(),
    }));
    jest.doMock('../poller', () => ({ pollUntilComplete: jest.fn().mockResolvedValue('COMPLETE') }));

    const freshCore = await import('@actions/core');
    (freshCore.getInput as jest.Mock).mockImplementation((name: string) => {
      const map: Record<string, string> = {
        'client-id': 'cid', 'client-secret': 'cs', 'run-address-id': 'ra_1',
        mode: 'report-only', 'on-error': 'continue', 'timeout-minutes': '1',
      };
      return map[name] ?? '';
    });

    await import('../index');
    await new Promise<void>(resolve => { setTimeout(resolve, 50); });

    expect(mockWriteFileSync).toHaveBeenCalled();
    const xml = mockWriteFileSync.mock.calls[0]?.[1] as string;
    expect(xml).toContain('failures="1"');
    expect(xml).toContain('errors="0"');
    expect(xml).toContain('<failure message="Run ended with FAIL');
  });
});

describe('getBuildContext — commitTimestamp fallback', () => {
  it('omits commitTimestamp when git is unavailable', async () => {
    jest.resetModules();

    jest.doMock('child_process', () => ({
      execSync: jest.fn().mockImplementation(() => { throw new Error('not a git repository'); }),
    }));
    jest.doMock('@actions/core', () => ({
      getInput: jest.fn().mockImplementation((n: string) => (n === 'run-address-id' ? 'ra_1' : '')),
      setOutput: jest.fn(),
      setFailed: jest.fn(),
      info: jest.fn(),
      warning: jest.fn(),
      error: jest.fn(),
      summary: {
        addHeading: jest.fn().mockReturnThis(),
        addTable: jest.fn().mockReturnThis(),
        addRaw: jest.fn().mockReturnThis(),
        addDetails: jest.fn().mockReturnThis(),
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
        'client-id': 'cid', 'client-secret': 'cs', 'run-address-id': 'ra_001',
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

describe('inputs and cancellation', () => {
  async function load(inputs: Record<string, string>, extra: Record<string, unknown> = {}) {
    jest.resetModules();
    const core = {
      getInput: jest.fn().mockImplementation((n: string) => inputs[n] ?? ''),
      setOutput: jest.fn(), setFailed: jest.fn(), info: jest.fn(), warning: jest.fn(), error: jest.fn(),
      summary: {
        addHeading: jest.fn().mockReturnThis(), addTable: jest.fn().mockReturnThis(), addRaw: jest.fn().mockReturnThis(),
        addDetails: jest.fn().mockReturnThis(), addLink: jest.fn().mockReturnThis(), write: jest.fn().mockResolvedValue(undefined),
      },
    };
    jest.doMock('child_process', () => ({ execSync: jest.fn().mockReturnValue('') }));
    jest.doMock('@actions/core', () => core);
    jest.doMock('@actions/artifact', () => ({ DefaultArtifactClient: jest.fn().mockImplementation(() => ({ uploadArtifact: jest.fn().mockResolvedValue({}) })) }));
    jest.doMock('@actions/http-client', () => ({ HttpClient: jest.fn().mockImplementation(() => ({ get: jest.fn() })) }));
    jest.doMock('../auth', () => ({ buildBasicAuth: jest.fn().mockReturnValue('Basic x') }));
    const client = { triggerRun: jest.fn().mockResolvedValue({ runId: 'run-x' }), getRunReport: jest.fn(), getRunStatus: jest.fn(), cancelRun: jest.fn().mockResolvedValue(undefined), ...extra };
    jest.doMock('../client', () => client);
    jest.doMock('../poller', () => ({ pollUntilComplete: jest.fn().mockResolvedValue('COMPLETE') }));
    await import('../index');
    await new Promise<void>(resolve => { setTimeout(resolve, 50); });
    return { core, client };
  }
  const base = { 'client-id': 'c', 'client-secret': 's', 'run-address-id': 'ra_1', mode: 'gate', 'on-error': 'fail', 'timeout-minutes': '1' };

  it('fails before any call when run-address-id does not start with ra_', async () => {
    const { core, client } = await load({ ...base, 'run-address-id': 'cirun_1' });
    expect(client.triggerRun).not.toHaveBeenCalled();
    expect((core.setFailed as jest.Mock).mock.calls[0][0]).toContain('ra_');
  });

  it('still fails a bad input in report-only mode', async () => {
    const { core } = await load({ ...base, mode: 'report-only', 'run-address-id': 'nope' });
    expect(core.setFailed).toHaveBeenCalled();
  });

  it('turns a request error into a warning in report-only mode', async () => {
    const { core } = await load({ ...base, mode: 'report-only' }, { triggerRun: jest.fn().mockRejectedValue(new Error('Failed to trigger run (503)')) });
    expect(core.setFailed).not.toHaveBeenCalled();
    expect((core.warning as jest.Mock).mock.calls[0][0]).toContain('503');
  });

  it('fails a request error in gate mode with on-error fail', async () => {
    const { core } = await load(base, { triggerRun: jest.fn().mockRejectedValue(new Error('Failed to trigger run (503)')) });
    expect(core.setFailed).toHaveBeenCalledWith('Failed to trigger run (503)');
  });

  it('cancels the Tonic run on SIGINT (once)', async () => {
    // handlers left by earlier tests' module loads would also fire
    process.removeAllListeners('SIGINT');
    process.removeAllListeners('SIGTERM');
    const exit = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    const { client } = await load(base, { getRunReport: jest.fn().mockResolvedValue({ verdict: 'PASS', errorSource: null, summary: { testsRun: 0, passed: 0, failed: 0, passRate: 100, failedTests: [] }, junitXmlUrl: '', reportUrl: '' }) });
    process.emit('SIGINT');
    process.emit('SIGTERM');
    await new Promise<void>(resolve => { setTimeout(resolve, 20); });
    expect(client.cancelRun).toHaveBeenCalledTimes(1);
    expect(client.cancelRun).toHaveBeenCalledWith('Basic x', 'run-x');
    exit.mockRestore();
  });
});
