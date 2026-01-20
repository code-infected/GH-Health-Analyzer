import { Injectable } from '@nestjs/common';
import { MetricResult } from '../../models/health-report.model';

interface ContributorStats {
  author: { login: string };
  total: number;
  weeks: Array<{ w: number; c: number }>;
}

@Injectable()
export class BusFactorMetric {
  private readonly maxScore = 20;

  calculate(contributors: ContributorStats[]): MetricResult {
    if (contributors.length === 0) {
      return {
        score: 0,
        maxScore: this.maxScore,
        details: 'No contributor data available',
        rawData: { contributorCount: 0, topContributorRatio: null },
      };
    }

    // Calculate commits in last 6 months
    const sixMonthsAgo = Date.now() - 6 * 30 * 24 * 60 * 60 * 1000;
    
    const recentContributions = contributors.map(contributor => {
      const recentCommits = contributor.weeks
        .filter(week => week.w * 1000 >= sixMonthsAgo)
        .reduce((sum, week) => sum + week.c, 0);
      
      return {
        login: contributor.author?.login || 'unknown',
        commits: recentCommits,
      };
    }).filter(c => c.commits > 0);

    if (recentContributions.length === 0) {
      return {
        score: 0,
        maxScore: this.maxScore,
        details: 'No recent commits in last 6 months',
        rawData: { contributorCount: 0, topContributorRatio: null },
      };
    }

    // Sort by commits descending
    recentContributions.sort((a, b) => b.commits - a.commits);
    
    const totalCommits = recentContributions.reduce((sum, c) => sum + c.commits, 0);
    const topContributorCommits = recentContributions[0].commits;
    const topContributorRatio = (topContributorCommits / totalCommits) * 100;

    let score: number;
    let details: string;

    if (topContributorRatio <= 40) {
      score = 20;
      details = `Top contributor: ${topContributorRatio.toFixed(0)}% - Well distributed`;
    } else if (topContributorRatio <= 60) {
      score = 10;
      details = `Top contributor: ${topContributorRatio.toFixed(0)}% - Moderately concentrated`;
    } else if (topContributorRatio <= 75) {
      score = 5;
      details = `Top contributor: ${topContributorRatio.toFixed(0)}% - High concentration`;
    } else {
      score = 0;
      details = `Top contributor: ${topContributorRatio.toFixed(0)}% - Very high bus factor risk`;
    }

    return {
      score,
      maxScore: this.maxScore,
      details,
      rawData: {
        contributorCount: recentContributions.length,
        topContributor: recentContributions[0].login,
        topContributorRatio: Math.round(topContributorRatio),
        totalCommits,
      },
    };
  }
}
