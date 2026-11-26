export interface ActionInputs {
  clientId: string;
  clientSecret: string;
  profileId: string;
  apiUrl: string;
  timeoutMinutes: number;
}

export interface TokenResponse {
  access_token: string;
  expires_in: number;
  token_type: string;
}

export interface TriggerRunResponse {
  runId: string;
}

export type RunStatus = 'PENDING' | 'RUNNING' | 'COMPLETE' | 'FAILED' | 'ERROR' | 'CANCELLED';

export interface RunStatusResponse {
  runId: string;
  status: RunStatus;
}

export type Verdict = 'PASS' | 'FAIL' | 'ERROR';
export type ErrorSource = 'PLATFORM' | 'ENVIRONMENT' | 'CONFIGURATION' | null;

export interface FailedTest {
  name: string;
  suiteName?: string;
  message?: string;
}

export interface RunReportResponse {
  verdict: Verdict;
  errorSource: ErrorSource;
  summary: {
    failedTests: FailedTest[];
  };
  junitXmlUrl: string;
  reportUrl: string;
}
