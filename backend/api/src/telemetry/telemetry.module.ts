import { Module, Global } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface MetricValue {
  name: string;
  value: number;
  labels?: Record<string, string>;
  timestamp: number;
}

export interface HistogramMetric {
  name: string;
  buckets: number[];
  counts: number[];
  sum: number;
  count: number;
  labels?: Record<string, string>;
}

/**
 * In-memory metrics store for Prometheus-style metrics.
 * In production, this would export to Prometheus or a SaaS like Datadog.
 */
@Global()
@Module({
  providers: [
    {
      provide: 'TELEMETRY',
      useFactory: (config: ConfigService) => {
        const enabled = config.get<boolean>('TELEMETRY_ENABLED', true);
        return { enabled };
      },
      inject: [ConfigService],
    },
  ],
  exports: ['TELEMETRY'],
})
export class TelemetryModule {
  private counters = new Map<string, Map<string, number>>();
  private gauges = new Map<string, Map<string, number>>();
  private histograms = new Map<string, Map<string, HistogramMetric>>();

  /**
   * Increment a counter metric
   */
  incrementCounter(name: string, labels: Record<string, string> = {}, value = 1): void {
    const key = JSON.stringify(labels);
    const metric = this.counters.get(name) ?? new Map();
    metric.set(key, (metric.get(key) ?? 0) + value);
    this.counters.set(name, metric);
  }

  /**
   * Set a gauge metric value
   */
  setGauge(name: string, value: number, labels: Record<string, string> = {}): void {
    const key = JSON.stringify(labels);
    const metric = this.gauges.get(name) ?? new Map();
    metric.set(key, value);
    this.gauges.set(name, metric);
  }

  /**
   * Record a histogram observation
   */
  observeHistogram(
    name: string,
    value: number,
    buckets: number[] = [0.1, 0.5, 1, 2, 5, 10],
    labels: Record<string, string> = {},
  ): void {
    const key = JSON.stringify(labels);
    const metricMap = this.histograms.get(name) ?? new Map();
    const metric = metricMap.get(key) ?? {
      name,
      buckets,
      counts: new Array(buckets.length).fill(0),
      sum: 0,
      count: 0,
      labels,
    };

    // Find appropriate bucket
    let bucketIndex = buckets.findIndex(b => value <= b);
    if (bucketIndex === -1) bucketIndex = buckets.length - 1;
    metric.counts[bucketIndex]++;
    metric.sum += value;
    metric.count++;

    metricMap.set(key, metric);
    this.histograms.set(name, metricMap);
  }

  /**
   * Export metrics in Prometheus format
   */
  exportPrometheus(): string {
    const lines: string[] = [];
    const timestamp = Date.now();

    // Counters
    for (const [name, metric] of this.counters) {
      lines.push(`# HELP ${name} Total count`);
      lines.push(`# TYPE ${name} counter`);
      for (const [labelKey, value] of metric) {
        const labels = JSON.parse(labelKey);
        const labelStr = Object.entries(labels)
          .map(([k, v]) => `${k}="${v}"`)
          .join(',');
        lines.push(`${name}{${labelStr}} ${value} ${timestamp}`);
      }
      lines.push('');
    }

    // Gauges
    for (const [name, metric] of this.gauges) {
      lines.push(`# HELP ${name} Current value`);
      lines.push(`# TYPE ${name} gauge`);
      for (const [labelKey, value] of metric) {
        const labels = JSON.parse(labelKey);
        const labelStr = Object.entries(labels)
          .map(([k, v]) => `${k}="${v}"`)
          .join(',');
        lines.push(`${name}{${labelStr}} ${value} ${timestamp}`);
      }
      lines.push('');
    }

    // Histograms
    for (const [name, metricMap] of this.histograms) {
      lines.push(`# HELP ${name} Histogram of values`);
      lines.push(`# TYPE ${name} histogram`);
      for (const [labelKey, metric] of metricMap) {
        const labels = JSON.parse(labelKey);
        const baseLabels = Object.entries(labels)
          .map(([k, v]) => `${k}="${v}"`)
          .join(',');

        for (let i = 0; i < metric.buckets.length; i++) {
          const bucketLabel = baseLabels
            ? `${baseLabels},le="${metric.buckets[i]}"`
            : `le="${metric.buckets[i]}"`;
          lines.push(`${name}_bucket{${bucketLabel}} ${metric.counts[i]} ${timestamp}`);
        }
        lines.push(`${name}_sum{${baseLabels}} ${metric.sum} ${timestamp}`);
        lines.push(`${name}_count{${baseLabels}} ${metric.count} ${timestamp}`);
      }
      lines.push('');
    }

    return lines.join('\n');
  }

  /**
   * Get all metrics as JSON
   */
  getMetrics(): {
    counters: Record<string, Record<string, number>>;
    gauges: Record<string, Record<string, number>>;
    histograms: Record<string, Record<string, HistogramMetric>>;
  } {
    return {
      counters: Object.fromEntries(
        Array.from(this.counters).map(([k, v]) => [k, Object.fromEntries(v)]),
      ),
      gauges: Object.fromEntries(
        Array.from(this.gauges).map(([k, v]) => [k, Object.fromEntries(v)]),
      ),
      histograms: Object.fromEntries(
        Array.from(this.histograms).map(([k, v]) => [k, Object.fromEntries(v)]),
      ),
    };
  }

  /**
   * Reset all metrics (useful for testing)
   */
  reset(): void {
    this.counters.clear();
    this.gauges.clear();
    this.histograms.clear();
  }
}
