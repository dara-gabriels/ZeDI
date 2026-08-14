import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface WeeklyStatementData {
  period: { start: string; end: string };
  totalIncome: number; // in kobo
  totalExpenses: number; // in kobo
  netCashflow: number; // in kobo
  savingsRate: number; // percentage
  expenseBreakdown: Array<{
    category: string;
    amount: number; // kobo
    percentage: number;
    trend: 'up' | 'down' | 'stable';
  }>;
  topExpenses: Array<{
    name: string;
    amount: number;
    changePercent: number;
  }>;
  goalsProgress: Array<{
    name: string;
    targetAmount: number;
    currentAmount: number;
    percentage: number;
  }>;
  unusualTransactions: Array<{
    description: string;
    amount: number;
    date: string;
  }>;
}

export interface LLMSummaryResult {
  executiveSummary: string;
  insights: string[];
  recommendations: string[];
  riskAlerts: string[];
  nextWeekFocus: string;
}

@Injectable()
export class LLMService {
  private readonly logger = new Logger(LLMService.name);
  private readonly apiKey: string | undefined;
  private readonly model: string;
  private readonly mockMode: boolean;

  constructor(private readonly config: ConfigService) {
    this.apiKey = this.config.get<string>('OPENAI_API_KEY');
    this.model = this.config.get<string>('LLM_MODEL', 'gpt-4o-mini');
    this.mockMode = !this.apiKey || this.config.get<string>('NODE_ENV') === 'test';
  }

  /**
   * Generate an investment-grade weekly financial summary.
   * Falls back to mock generation if no API key or in test mode.
   */
  async generateWeeklySummary(data: WeeklyStatementData): Promise<LLMSummaryResult> {
    if (this.mockMode) {
      this.logger.log('Generating mock LLM summary (no API key or test mode)');
      return this.generateMockSummary(data);
    }

    try {
      return await this.callOpenAI(data);
    } catch (error) {
      this.logger.error('LLM API call failed, falling back to mock', error);
      return this.generateMockSummary(data);
    }
  }

  private async callOpenAI(data: WeeklyStatementData): Promise<LLMSummaryResult> {
    const prompt = this.buildPrompt(data);

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          {
            role: 'system',
            content: `You are a professional financial advisor AI. Generate concise, investment-grade weekly financial summaries. Be direct, use numbers, avoid fluff. Format response as JSON with: executiveSummary (2-3 sentences), insights (array of 3-5 points), recommendations (array of 2-3 actionable items), riskAlerts (array of 0-2 concerns), nextWeekFocus (1 sentence priority).`,
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.3,
        max_tokens: 800,
        response_format: { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI API error: ${response.status} ${await response.text()}`);
    }

    const result = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const content = result.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error('Empty response from LLM');
    }

    return JSON.parse(content) as LLMSummaryResult;
  }

  private buildPrompt(data: WeeklyStatementData): string {
    const income = (data.totalIncome / 100).toFixed(2);
    const expenses = (data.totalExpenses / 100).toFixed(2);
    const netflow = (data.netCashflow / 100).toFixed(2);

    return `
WEEKLY FINANCIAL STATEMENT (${data.period.start} to ${data.period.end})

CASHFLOW SUMMARY:
- Total Income: ₦${income}
- Total Expenses: ₦${expenses}
- Net Cashflow: ₦${netflow}
- Savings Rate: ${data.savingsRate.toFixed(1)}%

EXPENSE BREAKDOWN:
${data.expenseBreakdown.map(e => `- ${e.category}: ₦${(e.amount / 100).toFixed(2)} (${e.percentage.toFixed(1)}%) - trending ${e.trend}`).join('\n')}

TOP EXPENSE CATEGORIES:
${data.topExpenses.map((e, i) => `${i + 1}. ${e.name}: ₦${(e.amount / 100).toFixed(2)} (${e.changePercent > 0 ? '+' : ''}${e.changePercent}% vs last week)`).join('\n')}

GOALS PROGRESS:
${data.goalsProgress.map(g => `- ${g.name}: ${g.percentage.toFixed(0)}% (₦${(g.currentAmount / 100).toFixed(2)} / ₦${(g.targetAmount / 100).toFixed(2)})`).join('\n')}

UNUSUAL TRANSACTIONS:
${data.unusualTransactions.length > 0
  ? data.unusualTransactions.map(t => `- ${t.description}: ₦${(t.amount / 100).toFixed(2)} on ${t.date}`).join('\n')
  : '- None detected'}

Generate a professional weekly financial summary with actionable insights.`;
  }

  private generateMockSummary(data: WeeklyStatementData): LLMSummaryResult {
    const netflowPositive = data.netCashflow >= 0;
    const savingsGood = data.savingsRate >= 20;

    return {
      executiveSummary: `Your week shows ${netflowPositive ? 'positive' : 'negative'} cashflow of ₦${(Math.abs(data.netCashflow) / 100).toFixed(2)} with a ${data.savingsRate.toFixed(1)}% savings rate. ${savingsGood ? 'Strong saving discipline maintained.' : 'Consider reducing discretionary spending.'}`,

      insights: [
        `Your highest spending category was ${data.expenseBreakdown[0]?.category || 'Bills'} at ${data.expenseBreakdown[0]?.percentage.toFixed(1) || '0'}% of total expenses`,
        `Savings rate of ${data.savingsRate.toFixed(1)}% ${savingsGood ? 'exceeds' : 'is below'} the recommended 20% target`,
        `${data.unusualTransactions.length > 0 ? `Detected ${data.unusualTransactions.length} unusual transaction(s) requiring review` : 'No unusual spending patterns detected this week'}`,
        data.goalsProgress.length > 0
          ? `${data.goalsProgress.filter(g => g.percentage >= 50).length} of ${data.goalsProgress.length} savings goals are at least 50% funded`
          : 'Consider setting up savings goals to improve financial discipline',
      ].filter(Boolean),

      recommendations: [
        !savingsGood ? 'Increase automatic allocation to savings buckets by 5-10%' : 'Maintain current savings discipline; consider increasing allocation',
        data.expenseBreakdown[0]?.trend === 'up'
          ? `Review ${data.expenseBreakdown[0].category} spending - trending upward`
          : 'Continue monitoring expense categories for optimization opportunities',
        data.goalsProgress.some(g => g.percentage < 25)
          ? 'Accelerate funding for goals below 25% progress'
          : 'On track with savings goals - no action needed',
      ],

      riskAlerts: [
        data.savingsRate < 10 ? 'Low savings rate may impact emergency fund building' : null,
        data.unusualTransactions.length > 2 ? 'Multiple unusual transactions detected - verify legitimacy' : null,
      ].filter((item): item is string => item !== null),

      nextWeekFocus: savingsGood
        ? 'Maintain savings momentum and review investment opportunities'
        : 'Prioritize expense reduction and increase savings rate to 20%',
    };
  }

  /**
   * Parse voice command to financial action
   */
  async parseVoiceCommand(audioTranscript: string): Promise<{
    action: 'spend' | 'allocate' | 'query' | 'unknown';
    params: Record<string, string | number>;
    confidence: number;
  }> {
    const normalized = audioTranscript.toLowerCase().trim();

    // Simple keyword-based parsing (MVP - replace with LLM for production)
    if (normalized.includes('send') || normalized.includes('pay') || normalized.includes('transfer')) {
      const amountMatch = normalized.match(/(\d+(?:\.\d{2})?)/);
      return {
        action: 'spend',
        params: {
          amount: amountMatch ? parseFloat(amountMatch[1]) : 0,
          description: audioTranscript,
        },
        confidence: amountMatch ? 0.7 : 0.4,
      };
    }

    if (normalized.includes('allocate') || normalized.includes('fund') || normalized.includes('add to')) {
      const amountMatch = normalized.match(/(\d+(?:\.\d{2})?)/);
      const expenseMatch = normalized.match(/(?:to|for)\s+(\w+)/);
      return {
        action: 'allocate',
        params: {
          amount: amountMatch ? parseFloat(amountMatch[1]) : 0,
          expenseName: expenseMatch ? expenseMatch[1] : 'unallocated',
        },
        confidence: amountMatch && expenseMatch ? 0.75 : 0.5,
      };
    }

    if (normalized.includes('balance') || normalized.includes('how much') || normalized.includes('check')) {
      return {
        action: 'query',
        params: { queryType: 'balance' },
        confidence: 0.8,
      };
    }

    return {
      action: 'unknown',
      params: { transcript: audioTranscript },
      confidence: 0.2,
    };
  }

  /**
   * Generate goal-based spending recommendations
   */
  async generateGoalRecommendations(
    goals: Array<{ name: string; targetAmount: number; currentAmount: number; deadline?: string }>,
    monthlyIncome: number,
    _currentSavings: number,
  ): Promise<Array<{
    goalName: string;
    recommendedMonthlyContribution: number;
    monthsToComplete: number;
    priority: 'high' | 'medium' | 'low';
    reasoning: string;
  }>> {
    const recommendations = goals.map(goal => {
      const remaining = goal.targetAmount - goal.currentAmount;
      const deadlineMonths = goal.deadline
        ? Math.max(1, Math.ceil((new Date(goal.deadline).getTime() - Date.now()) / (30 * 24 * 60 * 60 * 1000)))
        : Math.ceil(remaining / (monthlyIncome * 0.2)); // Assume 20% savings rate

      const monthlyNeeded = Math.ceil(remaining / deadlineMonths);
      const feasibility = monthlyNeeded / monthlyIncome;

      let priority: 'high' | 'medium' | 'low';
      let reasoning: string;

      if (feasibility > 0.5) {
        priority = 'high';
        reasoning = `Requires ${(feasibility * 100).toFixed(0)}% of monthly income - aggressive timeline`;
      } else if (feasibility > 0.2) {
        priority = 'medium';
        reasoning = `Achievable with ${(feasibility * 100).toFixed(0)}% monthly allocation`;
      } else {
        priority = 'low';
        reasoning = 'Easily achievable with current savings rate';
      }

      return {
        goalName: goal.name,
        recommendedMonthlyContribution: monthlyNeeded,
        monthsToComplete: deadlineMonths,
        priority,
        reasoning,
      };
    });

    // Sort by priority
    return recommendations.sort((a, b) => {
      const priorityOrder = { high: 0, medium: 1, low: 2 };
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });
  }
}
