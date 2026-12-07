class MetricsCollector {
  private requestCount = 0;
  private errorCount = 0;
  private statusCounts = new Map<number, number>();
  private latencySumMs = 0;
  private automationRuns = new Map<string, number>();

  recordRequest(statusCode: number, durationMs: number): void {
    this.requestCount += 1;
    this.latencySumMs += durationMs;
    if (statusCode >= 500) {
      this.errorCount += 1;
    }
    this.statusCounts.set(statusCode, (this.statusCounts.get(statusCode) ?? 0) + 1);
  }

  recordAutomation(status: string): void {
    this.automationRuns.set(status, (this.automationRuns.get(status) ?? 0) + 1);
  }

  toPrometheusText(): string {
    const lines: string[] = [
      '# HELP clientsphere_http_requests_total Total HTTP requests processed',
      '# TYPE clientsphere_http_requests_total counter',
      `clientsphere_http_requests_total ${this.requestCount}`,
      '# HELP clientsphere_http_errors_total Total 5xx HTTP errors',
      '# TYPE clientsphere_http_errors_total counter',
      `clientsphere_http_errors_total ${this.errorCount}`,
      '# HELP clientsphere_http_duration_ms_sum Sum of request durations in ms',
      '# TYPE clientsphere_http_duration_ms_sum counter',
      `clientsphere_http_duration_ms_sum ${this.latencySumMs.toFixed(2)}`,
    ];
    for (const [status, count] of this.statusCounts.entries()) {
      lines.push(`clientsphere_http_status_total{code="${status}"} ${count}`);
    }
    for (const [status, count] of this.automationRuns.entries()) {
      lines.push(`clientsphere_automation_runs_total{status="${status}"} ${count}`);
    }
    return lines.join('\n') + '\n';
  }
}

export const metrics = new MetricsCollector();
