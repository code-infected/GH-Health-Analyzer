import {
  Controller,
  Post,
  Body,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ScoringService } from '../services/scoring.service';
import {
  RateLimitError,
  RepoNotFoundError,
} from '../services/github-client.service';
import { AnalyzeRequestDto, HealthReport, ErrorResponse } from '../models/health-report.model';

@Controller()
export class AnalyzeController {
  private readonly logger = new Logger(AnalyzeController.name);

  constructor(private readonly scoringService: ScoringService) {}

  @Post('analyze')
  async analyze(@Body() body: AnalyzeRequestDto): Promise<HealthReport | ErrorResponse> {
    const { repo, token } = body;

    if (!repo) {
      throw new HttpException(
        {
          error: 'INVALID_REQUEST',
          message: 'Repository is required in format "owner/repo"',
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    // Parse owner/repo
    const parts = repo.split('/');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      throw new HttpException(
        {
          error: 'INVALID_REPO_FORMAT',
          message: 'Repository must be in format "owner/repo"',
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    const [owner, repoName] = parts;

    try {
      this.logger.log(`Analyzing repository: ${owner}/${repoName}`);
      const report = await this.scoringService.analyzeRepository(owner, repoName, token);
      return report;
    } catch (error) {
      if (error instanceof RateLimitError) {
        throw new HttpException(
          {
            error: 'RATE_LIMIT_EXCEEDED',
            message: 'GitHub API rate limit exceeded. Try again later or provide a personal access token.',
            retryAfter: error.retryAfter,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      if (error instanceof RepoNotFoundError) {
        throw new HttpException(
          {
            error: 'REPO_NOT_FOUND',
            message: `Repository "${repo}" not found. Make sure it exists and is public.`,
          },
          HttpStatus.NOT_FOUND,
        );
      }

      this.logger.error(`Error analyzing ${repo}: ${(error as Error).message}`);
      throw new HttpException(
        {
          error: 'ANALYSIS_FAILED',
          message: 'Failed to analyze repository. Please try again.',
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
