import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AnalyzeController } from './controllers/analyze.controller';
import { GithubClientService } from './services/github-client.service';
import { CacheService } from './services/cache.service';
import { ScoringService } from './services/scoring.service';
import { CommitActivityMetric } from './services/metrics/commit-activity.metric';
import { BusFactorMetric } from './services/metrics/bus-factor.metric';
import { PrHealthMetric } from './services/metrics/pr-health.metric';
import { IssueHealthMetric } from './services/metrics/issue-health.metric';
import { TestCiMetric } from './services/metrics/test-ci.metric';
import { ReleaseMetric } from './services/metrics/release.metric';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
  ],
  controllers: [AnalyzeController],
  providers: [
    GithubClientService,
    CacheService,
    ScoringService,
    CommitActivityMetric,
    BusFactorMetric,
    PrHealthMetric,
    IssueHealthMetric,
    TestCiMetric,
    ReleaseMetric,
  ],
})
export class AppModule {}
