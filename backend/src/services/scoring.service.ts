import { Injectable, Logger } from '@nestjs/common';
import { GithubClientService } from './github-client.service';
import { CacheService } from './cache.service';
import { CommitActivityMetric } from './metrics/commit-activity.metric';
import { BusFactorMetric } from './metrics/bus-factor.metric';
import { PrHealthMetric } from './metrics/pr-health.metric';
import { IssueHealthMetric } from './metrics/issue-health.metric';
import { TestCiMetric, TestCiData } from './metrics/test-ci.metric';
import { ReleaseMetric } from './metrics/release.metric';
import { HealthReport, HealthMetrics } from '../models/health-report.model';

@Injectable()
export class ScoringService {
  private readonly logger = new Logger(ScoringService.name);

  constructor(
    private readonly githubClient: GithubClientService,
    private readonly cacheService: CacheService,
    private readonly commitActivityMetric: CommitActivityMetric,
    private readonly busFactorMetric: BusFactorMetric,
    private readonly prHealthMetric: PrHealthMetric,
    private readonly issueHealthMetric: IssueHealthMetric,
    private readonly testCiMetric: TestCiMetric,
    private readonly releaseMetric: ReleaseMetric,
  ) {}

  async analyzeRepository(owner: string, repo: string, token?: string): Promise<HealthReport> {
    // Check cache first
    const cached = await this.cacheService.get(owner, repo);
    if (cached) {
      this.logger.log(`Returning cached report for ${owner}/${repo}`);
      return cached;
    }

    // Set token if provided
    if (token) {
      this.githubClient.setToken(token);
    }

    this.logger.log(`Analyzing repository: ${owner}/${repo}`);

    // Verify repo exists
    await this.githubClient.getRepoInfo(owner, repo);

    // Fetch all data in parallel
    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

    const [commits, contributors, pullRequests, issues, releases, tags, testCiData] =
      await Promise.all([
        this.githubClient.getCommits(owner, repo, ninetyDaysAgo),
        this.githubClient.getContributorStats(owner, repo),
        this.githubClient.getPullRequests(owner, repo, 'all'),
        this.githubClient.getIssues(owner, repo, 'all'),
        this.githubClient.getReleases(owner, repo),
        this.githubClient.getTags(owner, repo),
        this.detectTestsAndCi(owner, repo),
      ]);

    // Calculate all metrics
    const metrics: HealthMetrics = {
      commitActivity: this.commitActivityMetric.calculate(commits),
      busFactor: this.busFactorMetric.calculate(contributors),
      prHealth: this.prHealthMetric.calculate(pullRequests),
      issueHealth: this.issueHealthMetric.calculate(issues),
      testCiPresence: this.testCiMetric.calculate(testCiData),
      releaseDiscipline: this.releaseMetric.calculate(releases, tags),
    };

    // Calculate overall score
    const overallScore = Object.values(metrics).reduce((sum, m) => sum + m.score, 0);
    const maxScore = Object.values(metrics).reduce((sum, m) => sum + m.maxScore, 0);

    // Determine risk level
    const risk = this.calculateRisk(metrics, overallScore, maxScore);

    const report: HealthReport = {
      repo: `${owner}/${repo}`,
      analyzedAt: new Date().toISOString(),
      overallScore,
      maxScore,
      risk,
      metrics,
    };

    // Cache the result
    await this.cacheService.set(owner, repo, report);

    return report;
  }

  private async detectTestsAndCi(owner: string, repo: string): Promise<TestCiData> {
    const testPaths: string[] = [];
    let hasCi = false;
    let ciType: string | null = null;

    // Check for test directories
    const testDirs = ['test', 'tests', '__tests__', 'spec', 'specs'];
    
    const contents = await this.githubClient.getContents(owner, repo, '');
    
    for (const item of contents) {
      if (item.type === 'dir' && testDirs.includes(item.name.toLowerCase())) {
        testPaths.push(item.name);
      }
    }

    // Check for CI configurations
    const ciChecks = [
      { path: '.github/workflows', type: 'GitHub Actions' },
      { path: '.travis.yml', type: 'Travis CI' },
      { path: '.circleci', type: 'CircleCI' },
      { path: 'Jenkinsfile', type: 'Jenkins' },
      { path: '.gitlab-ci.yml', type: 'GitLab CI' },
      { path: 'azure-pipelines.yml', type: 'Azure Pipelines' },
    ];

    for (const check of ciChecks) {
      if (await this.githubClient.checkPathExists(owner, repo, check.path)) {
        hasCi = true;
        ciType = check.type;
        break;
      }
    }

    // Also check GitHub Actions via API
    if (!hasCi) {
      const workflows = await this.githubClient.getWorkflows(owner, repo);
      if (workflows.length > 0) {
        hasCi = true;
        ciType = 'GitHub Actions';
      }
    }

    return {
      hasTests: testPaths.length > 0,
      testPaths,
      hasCi,
      ciType,
    };
  }

  private calculateRisk(
    metrics: HealthMetrics,
    overallScore: number,
    maxScore: number,
  ): 'LOW' | 'MEDIUM' | 'HIGH' {
    const scorePercentage = (overallScore / maxScore) * 100;

    // High risk indicators
    const highBusFactor = metrics.busFactor.score === 0;
    const slowPRs = metrics.prHealth.score <= 5;
    const staleIssues = metrics.issueHealth.score === 0;
    const noActivity = metrics.commitActivity.score === 0;

    const riskFactors = [highBusFactor, slowPRs, staleIssues, noActivity].filter(Boolean).length;

    if (riskFactors >= 3 || scorePercentage < 40) {
      return 'HIGH';
    } else if (riskFactors >= 1 || scorePercentage < 60) {
      return 'MEDIUM';
    } else {
      return 'LOW';
    }
  }
}
