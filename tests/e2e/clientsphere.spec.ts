import { test, expect } from '@playwright/test';

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const SEED_PASSWORD = process.env.SEED_USER_PASSWORD ?? 'ClientSphere#2026';

test.describe('ClientSphere End-to-End Critical User Journeys', () => {
  test('homepage renders responsively across mobile and desktop viewports', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(BASE_URL);
    await expect(page.getByText(/Revenue operations built with/i)).toBeVisible();
    // Ensure no horizontal overflow on 375px mobile
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);

    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.getByText(/Interactive Pipeline Snapshot/i)).toBeVisible();
  });

  test('sign in, inspect dashboard intelligence, and navigate pipeline Kanban', async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.fill('input[name="email"]', 'elena.vance@clientsphere.io');
    await page.fill('input[name="password"]', SEED_PASSWORD);
    await page.click('button[type="submit"]');

    await page.waitForURL('**/dashboard');
    await expect(page.getByText(/Revenue & Sales Intelligence/i)).toBeVisible();
    await expect(page.getByText(/Weighted Open Pipeline/i)).toBeVisible();

    await page.goto(`${BASE_URL}/pipelines`);
    await expect(page.getByText(/Enterprise B2B Pipeline/i)).toBeVisible();
  });
});
