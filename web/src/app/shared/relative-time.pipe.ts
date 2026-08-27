import { Pipe, type PipeTransform } from '@angular/core';

const UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 60 * 60 * 1000],
  ['month', 30 * 24 * 60 * 60 * 1000],
  ['week', 7 * 24 * 60 * 60 * 1000],
  ['day', 24 * 60 * 60 * 1000],
  ['hour', 60 * 60 * 1000],
  ['minute', 60 * 1000],
];

/** "3 days ago" — timestamps are easier to scan than ISO strings in a list. */
@Pipe({ name: 'relativeTime', standalone: true })
export class RelativeTimePipe implements PipeTransform {
  private readonly formatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

  transform(value: string | null | undefined): string {
    if (!value) return 'never';
    const elapsed = Date.parse(value) - Date.now();
    if (Number.isNaN(elapsed)) return 'unknown';

    for (const [unit, ms] of UNITS) {
      if (Math.abs(elapsed) >= ms) return this.formatter.format(Math.round(elapsed / ms), unit);
    }
    return 'just now';
  }
}
