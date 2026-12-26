import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const shared = {
  plugins: [react()],
  resolve: { alias: { '@shared': fromRoot('./shared') } },
};

export default defineConfig({
  test: {
    projects: [
      { ...shared, test: { name: 'server', environment: 'node', include: ['tests/{unit,application,api}/**/*.test.ts'] } },
      {
        ...shared,
        test: {
          name: 'client',
          environment: 'jsdom',
          include: ['tests/client/**/*.test.{ts,tsx}'],
          setupFiles: ['tests/client/setup.ts'],
        },
      },
    ],
  },
});
