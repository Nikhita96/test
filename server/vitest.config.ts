import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // Keep the structured request logs out of the test report.
    env: { LOG_LEVEL: 'error' },
  },
});
