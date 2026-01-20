import { Injectable } from '@nestjs/common';
import { MetricResult, GitHubRelease } from '../../models/health-report.model';

@Injectable()
export class ReleaseMetric {
  private readonly maxScore = 15;

  calculate(releases: GitHubRelease[], tags: Array<{ name: string }>): MetricResult {
    const hasReleases = releases.length > 0;
    const hasTags = tags.length > 0;

    if (!hasReleases && !hasTags) {
      return {
        score: 0,
        maxScore: this.maxScore,
        details: 'No releases or tags found',
        rawData: { releaseCount: 0, tagCount: 0, lastReleaseDaysAgo: null },
      };
    }

    // Find most recent release
    let lastReleaseDate: Date | null = null;
    
    if (hasReleases) {
      const sortedReleases = [...releases].sort(
        (a, b) => new Date(b.published_at || b.created_at).getTime() - 
                  new Date(a.published_at || a.created_at).getTime()
      );
      lastReleaseDate = new Date(sortedReleases[0].published_at || sortedReleases[0].created_at);
    }

    const now = new Date();
    const daysSinceRelease = lastReleaseDate
      ? Math.floor((now.getTime() - lastReleaseDate.getTime()) / (1000 * 60 * 60 * 24))
      : null;

    let score: number;
    let details: string;

    if (daysSinceRelease !== null) {
      if (daysSinceRelease <= 90) {
        score = 15;
        details = `Last release ${daysSinceRelease} days ago - Active releases`;
      } else if (daysSinceRelease <= 180) {
        score = 10;
        details = `Last release ${daysSinceRelease} days ago - Regular releases`;
      } else if (daysSinceRelease <= 365) {
        score = 5;
        details = `Last release ${daysSinceRelease} days ago - Infrequent releases`;
      } else {
        score = 0;
        details = `Last release ${daysSinceRelease} days ago - No recent releases`;
      }
    } else {
      // Only tags, no formal releases
      score = 5;
      details = `${tags.length} tags found, no formal releases`;
    }

    return {
      score,
      maxScore: this.maxScore,
      details,
      rawData: {
        releaseCount: releases.length,
        tagCount: tags.length,
        lastReleaseDaysAgo: daysSinceRelease,
        lastReleaseDate: lastReleaseDate?.toISOString() || null,
      },
    };
  }
}
