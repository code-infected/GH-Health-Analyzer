import { Injectable } from '@nestjs/common';
import { MetricResult } from '../../models/health-report.model';

export interface TestCiData {
  hasTests: boolean;
  testPaths: string[];
  hasCi: boolean;
  ciType: string | null;
}

@Injectable()
export class TestCiMetric {
  private readonly maxScore = 15;

  calculate(data: TestCiData): MetricResult {
    const { hasTests, testPaths, hasCi, ciType } = data;

    let score: number;
    let details: string;

    if (hasTests && hasCi) {
      score = 15;
      details = `Tests found (${testPaths.join(', ')}), CI: ${ciType}`;
    } else if (hasTests) {
      score = 8;
      details = `Tests found (${testPaths.join(', ')}), no CI detected`;
    } else if (hasCi) {
      score = 5;
      details = `CI detected (${ciType}), no test directories found`;
    } else {
      score = 0;
      details = 'No tests or CI configuration detected';
    }

    return {
      score,
      maxScore: this.maxScore,
      details,
      rawData: {
        hasTests,
        testPaths,
        hasCi,
        ciType,
      },
    };
  }
}
