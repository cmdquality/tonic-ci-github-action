export type Mode = 'gate' | 'report-only';
export type OnError = 'fail' | 'continue';

export interface BuildContext {
  repository?: string;
  branch?: string;
  sha?: string;
  prNumber?: string;
  pipelineRunId?: string;
  /** Sequential build number — GITHUB_RUN_NUMBER. */
  buildNumber?: number;
  /** Workflow name — GITHUB_WORKFLOW. */
  workflow?: string;
  /** ISO 8601 commit author timestamp — present only when actions/checkout precedes this step. */
  commitTimestamp?: string;
  /** The event that triggered this run (e.g. "post-deployment", "push"). Used for BRS Q8 deploy-frequency metrics. */
  triggerType?: string;
}

export interface ActionInputs {
  clientId: string;
  clientSecret: string;
  runAddressId: string;
  mode: Mode;
  onError: OnError;
  timeoutMinutes: number;
}

export interface TriggerRunResponse {
  runId: string;
}

export type RunStatus = 'PENDING' | 'RUNNING' | 'COMPLETE' | 'FAILED' | 'ERROR' | 'CANCELLED';

export interface RunStatusResponse {
  runId: string;
  status: RunStatus;
}

export type Verdict = 'PASS' | 'FAIL' | 'ERROR' | 'CANCELLED';
export type ErrorSource = 'PLATFORM' | 'ENVIRONMENT' | 'CONFIGURATION' | null;

export interface StatusMember {
  runId?: string | null;
  displayName?: string | null;
  status?: string | null;
  failureReason?: string | null;
}

export interface FailedTest {
  name: string;
  suiteName?: string;
  message?: string;
}

export interface RunReportResponse {
  verdict: Verdict;
  errorSource: ErrorSource;
  summary: {
    testsRun: number;
    passed: number;
    failed: number;
    passRate: number;
    failedTests: FailedTest[];
  };
  junitXmlUrl: string;
  reportUrl: string;
  tonicUrl?: string;
}
