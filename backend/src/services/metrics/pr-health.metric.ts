import { Injectable } from '@nestjs/common';
import { MetricResult, GitHubPullRequest } from '../../models/health-report.model';

@Injectable()
export class PrHealthMetric {
  private readonly maxScore = 15;

  calculate(pullRequests: GitHubPullRequest[]): MetricResult {
    if (pullRequests.length === 0) {
      return {
        score: 0,
        maxScore: this.maxScore,
        details: 'No pull requests found',
        rawData: { prCount: 0, avgReviewDays: null },
      };
    }

    // Filter PRs from last 6 months
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    
    const recentPRs = pullRequests.filter(
      pr => new Date(pr.created_at) >= sixMonthsAgo
    );

    if (recentPRs.length === 0) {
      return {
        score: 0,
        maxScore: this.maxScore,
        details: 'No recent pull requests in last 6 months',
        rawData: { prCount: 0, avgReviewDays: null },
      };
    }

    // Calculate average time to close/merge for closed PRs
    const closedPRs = recentPRs.filter(pr => pr.state === 'closed');
    
    if (closedPRs.length === 0) {
      return {
        score: 5,
        maxScore: this.maxScore,
        details: `${recentPRs.length} open PRs, none closed recently`,
        rawData: { prCount: recentPRs.length, avgReviewDays: null, mergedCount: 0 },
      };
    }

    const reviewTimes: number[] = [];
    let mergedCount = 0;

    for (const pr of closedPRs) {
      const created = new Date(pr.created_at);
      const closed = new Date(pr.merged_at || pr.closed_at!);
      const daysToClose = (closed.getTime() - created.getTime()) / (1000 * 60 * 60 * 24);
      reviewTimes.push(daysToClose);
      
      if (pr.merged_at) {
        mergedCount++;
      }
    }

    const avgReviewDays = reviewTimes.reduce((a, b) => a + b, 0) / reviewTimes.length;
    const mergeRatio = (mergedCount / closedPRs.length) * 100;

    let score: number;
    let details: string;

    if (avgReviewDays < 2) {
      score = 15;
      details = `Avg review time: ${avgReviewDays.toFixed(1)} days - Excellent`;
    } else if (avgReviewDays <= 7) {
      score = 10;
      details = `Avg review time: ${avgReviewDays.toFixed(1)} days - Good`;
    } else if (avgReviewDays <= 14) {
      score = 5;
      details = `Avg review time: ${avgReviewDays.toFixed(1)} days - Slow`;
    } else {
      score = 0;
      details = `Avg review time: ${avgReviewDays.toFixed(1)} days - Very slow`;
    }

    return {
      score,
      maxScore: this.maxScore,
      details: `${details}, ${mergeRatio.toFixed(0)}% merge rate`,
      rawData: {
        prCount: recentPRs.length,
        closedCount: closedPRs.length,
        mergedCount,
        avgReviewDays: Math.round(avgReviewDays * 10) / 10,
        mergeRatio: Math.round(mergeRatio),
      },
    };
  }
}
