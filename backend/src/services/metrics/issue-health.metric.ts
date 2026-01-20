import { Injectable } from '@nestjs/common';
import { MetricResult, GitHubIssue } from '../../models/health-report.model';

@Injectable()
export class IssueHealthMetric {
  private readonly maxScore = 15;

  calculate(issues: GitHubIssue[]): MetricResult {
    if (issues.length === 0) {
      return {
        score: 10, // No issues can mean well-maintained or just no user engagement
        maxScore: this.maxScore,
        details: 'No issues found - may indicate good stability or low usage',
        rawData: { totalIssues: 0, openIssues: 0, closedIssues: 0 },
      };
    }

    const openIssues = issues.filter(i => i.state === 'open');
    const closedIssues = issues.filter(i => i.state === 'closed');
    
    const closedRatio = (closedIssues.length / issues.length) * 100;

    // Calculate average age of open issues
    const now = new Date();
    let avgOpenAge = 0;
    
    if (openIssues.length > 0) {
      const totalAge = openIssues.reduce((sum, issue) => {
        const created = new Date(issue.created_at);
        const days = (now.getTime() - created.getTime()) / (1000 * 60 * 60 * 24);
        return sum + days;
      }, 0);
      avgOpenAge = totalAge / openIssues.length;
    }

    let score: number;
    let details: string;

    // Check for stale issues first
    if (avgOpenAge > 90) {
      score = 0;
      details = `Avg open issue age: ${Math.round(avgOpenAge)} days - Many stale issues`;
    } else if (closedRatio > 70 && avgOpenAge < 30) {
      score = 15;
      details = `${closedRatio.toFixed(0)}% closed, avg age ${Math.round(avgOpenAge)} days - Excellent`;
    } else if (closedRatio >= 50) {
      score = 10;
      details = `${closedRatio.toFixed(0)}% closed, avg age ${Math.round(avgOpenAge)} days - Good`;
    } else {
      score = 5;
      details = `${closedRatio.toFixed(0)}% closed, avg age ${Math.round(avgOpenAge)} days - Needs attention`;
    }

    return {
      score,
      maxScore: this.maxScore,
      details,
      rawData: {
        totalIssues: issues.length,
        openIssues: openIssues.length,
        closedIssues: closedIssues.length,
        closedRatio: Math.round(closedRatio),
        avgOpenAgeDays: Math.round(avgOpenAge),
      },
    };
  }
}
