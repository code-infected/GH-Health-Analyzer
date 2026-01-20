import { Injectable } from '@nestjs/common';
import { MetricResult, GitHubCommit } from '../../models/health-report.model';

@Injectable()
export class CommitActivityMetric {
  private readonly maxScore = 20;

  calculate(commits: GitHubCommit[]): MetricResult {
    if (commits.length === 0) {
      return {
        score: 0,
        maxScore: this.maxScore,
        details: 'No commits found in the last 90 days',
        rawData: { commitCount: 0, lastCommitDaysAgo: null },
      };
    }

    // Find the most recent commit
    const sortedCommits = [...commits].sort((a, b) => 
      new Date(b.commit.author.date).getTime() - new Date(a.commit.author.date).getTime()
    );
    
    const lastCommitDate = new Date(sortedCommits[0].commit.author.date);
    const now = new Date();
    const daysSinceLastCommit = Math.floor(
      (now.getTime() - lastCommitDate.getTime()) / (1000 * 60 * 60 * 24)
    );

    let score: number;
    let details: string;

    if (daysSinceLastCommit <= 14) {
      score = 20;
      details = `Last commit ${daysSinceLastCommit} day(s) ago - Very active`;
    } else if (daysSinceLastCommit <= 30) {
      score = 15;
      details = `Last commit ${daysSinceLastCommit} days ago - Active`;
    } else if (daysSinceLastCommit <= 90) {
      score = 8;
      details = `Last commit ${daysSinceLastCommit} days ago - Moderate activity`;
    } else {
      score = 0;
      details = `Last commit ${daysSinceLastCommit} days ago - Inactive`;
    }

    return {
      score,
      maxScore: this.maxScore,
      details,
      rawData: {
        commitCount: commits.length,
        lastCommitDaysAgo: daysSinceLastCommit,
        lastCommitDate: lastCommitDate.toISOString(),
      },
    };
  }
}
