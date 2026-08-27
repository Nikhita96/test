import { describe, expect, it } from 'vitest';
import { destinationUrlSchema, normaliseSlug, slugSchema } from '../src/domain/link.js';

describe('slug validation', () => {
  it.each([
    ['  Design-System  ', 'design-system'],
    ['/oncall/', 'oncall'],
    ['RUNBOOKS/Checkout', 'runbooks/checkout'],
  ])('normalises %s to %s', (input, expected) => {
    expect(normaliseSlug(input)).toBe(expected);
    expect(slugSchema.parse(input)).toBe(expected);
  });

  it.each([
    ['', 'empty'],
    ['has spaces', 'spaces'],
    ['double--dash-is-fine-but-not--', 'trailing separator'],
    ['emoji-🎉', 'non-ascii'],
    ['a'.repeat(65), 'too long'],
    ['api/keys', 'reserved namespace'],
  ])('rejects %s (%s)', (input) => {
    expect(slugSchema.safeParse(input).success).toBe(false);
  });
});

describe('destination validation', () => {
  it.each(['https://example.com', 'http://intranet.local/docs?a=1#b'])('accepts %s', (url) => {
    expect(destinationUrlSchema.safeParse(url).success).toBe(true);
  });

  it.each(['javascript:alert(1)', 'data:text/html,<script>', 'file:///etc/passwd', 'example.com'])(
    'rejects %s',
    (url) => {
      expect(destinationUrlSchema.safeParse(url).success).toBe(false);
    },
  );
});
