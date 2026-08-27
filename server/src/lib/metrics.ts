/**
 * In-process counters, exposed at `GET /api/metrics`. Enough to answer "is
 * anyone using this and is it erroring?" without standing up Prometheus for a
 * first iteration.
 */
class Metrics {
  private readonly counters = new Map<string, number>();
  readonly startedAt = Date.now();

  increment(name: string, by = 1): void {
    this.counters.set(name, (this.counters.get(name) ?? 0) + by);
  }

  snapshot(): Record<string, number> {
    return Object.fromEntries([...this.counters.entries()].sort(([a], [b]) => a.localeCompare(b)));
  }

  reset(): void {
    this.counters.clear();
  }
}

export const metrics = new Metrics();
