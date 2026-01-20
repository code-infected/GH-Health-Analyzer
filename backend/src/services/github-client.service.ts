import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance, AxiosError } from 'axios';
import {
  GitHubCommit,
  GitHubPullRequest,
  GitHubIssue,
  GitHubRelease,
  GitHubContent,
  GitHubRepoInfo,
} from '../models/health-report.model';

export class RateLimitError extends Error {
  retryAfter: string;
  
  constructor(retryAfter: string) {
    super('GitHub API rate limit exceeded');
    this.name = 'RateLimitError';
    this.retryAfter = retryAfter;
  }
}

export class RepoNotFoundError extends Error {
  constructor(repo: string) {
    super(`Repository not found: ${repo}`);
    this.name = 'RepoNotFoundError';
  }
}

@Injectable()
export class GithubClientService {
  private readonly logger = new Logger(GithubClientService.name);
  private readonly baseUrl = 'https://api.github.com';
  private client: AxiosInstance;

  constructor(private configService: ConfigService) {
    this.client = this.createClient();
  }

  private createClient(token?: string): AxiosInstance {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github.v3+json',
      'User-Agent': 'GitHub-Health-Analyzer',
    };

    const authToken = token || this.configService.get<string>('GITHUB_TOKEN');
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }

    return axios.create({
      baseURL: this.baseUrl,
      headers,
      timeout: 30000,
    });
  }

  setToken(token?: string): void {
    this.client = this.createClient(token);
  }

  private handleError(error: AxiosError): never {
    if (error.response) {
      const status = error.response.status;
      const headers = error.response.headers;

      if (status === 403 && headers['x-ratelimit-remaining'] === '0') {
        const resetTime = headers['x-ratelimit-reset'];
        const retryAfter = resetTime
          ? new Date(parseInt(resetTime) * 1000).toISOString()
          : new Date(Date.now() + 3600000).toISOString();
        throw new RateLimitError(retryAfter);
      }

      if (status === 404) {
        throw new RepoNotFoundError('Unknown');
      }
    }

    this.logger.error(`GitHub API error: ${error.message}`);
    throw error;
  }

  async getRepoInfo(owner: string, repo: string): Promise<GitHubRepoInfo> {
    try {
      const response = await this.client.get<GitHubRepoInfo>(`/repos/${owner}/${repo}`);
      return response.data;
    } catch (error) {
      if (error instanceof AxiosError && error.response?.status === 404) {
        throw new RepoNotFoundError(`${owner}/${repo}`);
      }
      this.handleError(error as AxiosError);
    }
  }

  async getCommits(
    owner: string,
    repo: string,
    since?: Date,
    perPage = 100,
  ): Promise<GitHubCommit[]> {
    try {
      const params: Record<string, string | number> = { per_page: perPage };
      if (since) {
        params.since = since.toISOString();
      }

      const response = await this.client.get<GitHubCommit[]>(
        `/repos/${owner}/${repo}/commits`,
        { params },
      );
      return response.data;
    } catch (error) {
      this.handleError(error as AxiosError);
    }
  }

  async getContributorStats(
    owner: string,
    repo: string,
  ): Promise<Array<{ author: { login: string }; total: number; weeks: Array<{ w: number; c: number }> }>> {
    try {
      // This endpoint may return 202 while computing, retry if needed
      let attempts = 0;
      while (attempts < 3) {
        const response = await this.client.get(
          `/repos/${owner}/${repo}/stats/contributors`,
        );
        
        if (response.status === 200 && Array.isArray(response.data)) {
          return response.data;
        }
        
        // GitHub is computing stats, wait and retry
        await new Promise(resolve => setTimeout(resolve, 2000));
        attempts++;
      }
      
      return [];
    } catch (error) {
      this.logger.warn(`Failed to get contributor stats: ${(error as Error).message}`);
      return [];
    }
  }

  async getPullRequests(
    owner: string,
    repo: string,
    state: 'open' | 'closed' | 'all' = 'all',
    perPage = 100,
  ): Promise<GitHubPullRequest[]> {
    try {
      const response = await this.client.get<GitHubPullRequest[]>(
        `/repos/${owner}/${repo}/pulls`,
        { params: { state, per_page: perPage, sort: 'updated', direction: 'desc' } },
      );
      return response.data;
    } catch (error) {
      this.handleError(error as AxiosError);
    }
  }

  async getIssues(
    owner: string,
    repo: string,
    state: 'open' | 'closed' | 'all' = 'all',
    perPage = 100,
  ): Promise<GitHubIssue[]> {
    try {
      const response = await this.client.get<GitHubIssue[]>(
        `/repos/${owner}/${repo}/issues`,
        { params: { state, per_page: perPage, sort: 'updated', direction: 'desc' } },
      );
      // Filter out pull requests (GitHub API returns PRs in issues endpoint)
      return response.data.filter(issue => !issue.pull_request);
    } catch (error) {
      this.handleError(error as AxiosError);
    }
  }

  async getReleases(owner: string, repo: string, perPage = 30): Promise<GitHubRelease[]> {
    try {
      const response = await this.client.get<GitHubRelease[]>(
        `/repos/${owner}/${repo}/releases`,
        { params: { per_page: perPage } },
      );
      return response.data;
    } catch (error) {
      this.handleError(error as AxiosError);
    }
  }

  async getTags(owner: string, repo: string, perPage = 30): Promise<Array<{ name: string }>> {
    try {
      const response = await this.client.get<Array<{ name: string }>>(
        `/repos/${owner}/${repo}/tags`,
        { params: { per_page: perPage } },
      );
      return response.data;
    } catch (error) {
      this.handleError(error as AxiosError);
    }
  }

  async getContents(
    owner: string,
    repo: string,
    path = '',
  ): Promise<GitHubContent[]> {
    try {
      const response = await this.client.get<GitHubContent | GitHubContent[]>(
        `/repos/${owner}/${repo}/contents/${path}`,
      );
      return Array.isArray(response.data) ? response.data : [response.data];
    } catch (error) {
      if ((error as AxiosError).response?.status === 404) {
        return [];
      }
      this.handleError(error as AxiosError);
    }
  }

  async checkPathExists(owner: string, repo: string, path: string): Promise<boolean> {
    try {
      await this.client.get(`/repos/${owner}/${repo}/contents/${path}`);
      return true;
    } catch {
      return false;
    }
  }

  async getWorkflows(owner: string, repo: string): Promise<Array<{ name: string; path: string }>> {
    try {
      const response = await this.client.get<{ workflows: Array<{ name: string; path: string }> }>(
        `/repos/${owner}/${repo}/actions/workflows`,
      );
      return response.data.workflows || [];
    } catch {
      return [];
    }
  }
}
