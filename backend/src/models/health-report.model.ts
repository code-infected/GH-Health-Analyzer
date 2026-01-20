// Health Report Models

export interface MetricResult {
  score: number;
  maxScore: number;
  details: string;
  rawData?: Record<string, unknown>;
}

export interface HealthMetrics {
  commitActivity: MetricResult;
  busFactor: MetricResult;
  prHealth: MetricResult;
  issueHealth: MetricResult;
  testCiPresence: MetricResult;
  releaseDiscipline: MetricResult;
}

export interface HealthReport {
  repo: string;
  analyzedAt: string;
  overallScore: number;
  maxScore: number;
  risk: 'LOW' | 'MEDIUM' | 'HIGH';
  metrics: HealthMetrics;
}

export interface GitHubCommit {
  sha: string;
  commit: {
    author: {
      name: string;
      date: string;
    };
    message: string;
  };
  author?: {
    login: string;
  };
}

export interface GitHubPullRequest {
  number: number;
  state: 'open' | 'closed';
  created_at: string;
  merged_at: string | null;
  closed_at: string | null;
  user: {
    login: string;
  };
}

export interface GitHubIssue {
  number: number;
  state: 'open' | 'closed';
  created_at: string;
  closed_at: string | null;
  pull_request?: unknown;
}

export interface GitHubRelease {
  tag_name: string;
  published_at: string;
  created_at: string;
}

export interface GitHubContent {
  name: string;
  path: string;
  type: 'file' | 'dir';
}

export interface GitHubRepoInfo {
  name: string;
  full_name: string;
  description: string;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  created_at: string;
  updated_at: string;
  pushed_at: string;
  default_branch: string;
}

export interface AnalyzeRequestDto {
  repo: string;
  token?: string;
}

export interface ErrorResponse {
  error: string;
  message: string;
  retryAfter?: string;
}
