/**
 * E2E: FontSizeSetup screen — shown on first visit when eadl_text_size is not set.
 * Does NOT call bypassFontSizeSetup so the screen appears.
 */
import { test, expect } from '@playwright/test';
import { failOnPageError, mockApiSessions } from './helpers';

test.beforeEach(async ({ page }) => {
  failOnPageError(page);
  await mockApiSessions(page);
  // Explicitly clear the key so the setup screen appears on this visit
  await page.addInitScript(() => {
    localStorage.removeItem('eadl_text_size');
    localStorage.removeItem('eadl_font_size');
  });
  await page.goto('/');
});

test('shows font-size setup screen on first visit', async ({ page }) => {
  await expect(page.getByText(/set your text size/i)).toBeVisible();
  await expect(page.getByRole('slider', { name: /text size/i })).toBeVisible();
});

test('"Looks Good!" saves preference and dismisses setup', async ({ page }) => {
  await page.getByRole('button', { name: /looks good/i }).click();
  // Setup screen should be gone
  await expect(page.getByText(/set your text size/i)).not.toBeVisible();
  // Key is now written to localStorage
  const stored = await page.evaluate(() => localStorage.getItem('eadl_text_size'));
  expect(stored).not.toBeNull();
});

test('"Use default size" dismisses setup and stores normal', async ({ page }) => {
  await page.getByRole('button', { name: /use default size/i }).click();
  await expect(page.getByText(/set your text size/i)).not.toBeVisible();
  const stored = await page.evaluate(() => localStorage.getItem('eadl_text_size'));
  expect(stored).toBe('normal');
});

test('slider changes apply immediately (data-text-size attribute)', async ({ page }) => {
  const slider = page.getByRole('slider', { name: /text size/i });
  // Move slider to position 3 (x-large)
  await slider.fill('3');
  const attr = await page.evaluate(() => document.documentElement.getAttribute('data-text-size'));
  expect(attr).toBe('x-large');
});
