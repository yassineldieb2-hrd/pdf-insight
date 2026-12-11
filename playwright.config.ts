import { defineConfig, devices } from '@playwright/test';

// The app is served from the same sub-path GitHub Pages uses.
const baseURL = 'http://localhost:4173/pdf-insight/';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  workers: process.env.CI ? 1 : 2,
  retries: process.env.CI ? 2 : 0,
  // Annotations make a CI failure readable without downloading logs.
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile-360',
      use: { ...devices['Galaxy S9+'], viewport: { width: 360, height: 740 } },
    },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: baseURL,
    env: { VITE_API_URL: 'http://api.test', VITE_BASE: '/pdf-insight/' },
    timeout: 120_000,
  },
});
