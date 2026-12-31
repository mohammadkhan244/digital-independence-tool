/**
 * E2E: Dashboard — session selector, analytics totals, filters, CSV export,
 * and offline API behaviour.
 */
import { test, expect } from '@playwright/test';
import { failOnPageError, mockApiSessions, makeCompletedSession, seedSessions, bypassFontSizeSetup } from './helpers';

test.beforeEach(async ({ page }) => {
  failOnPageError(page);
  await bypassFontSizeSetup(page);
});

test('shows "Results Not Found" when no sessions exist', async ({ page }) => {
  await mockApiSessions(page);
  await page.goto('/dashboard');
  await expect(page.getByText(/results not found/i)).toBeVisible();
});

test('shows analytics when a completed session exists', async ({ page }) => {
  const session = makeCompletedSession({ participantId: 'P-DASH' });
  await mockApiSessions(page, [session]);
  // Also seed localStorage so dashboard loads immediately without API round-trip
  await page.goto('/dashboard');
  await seedSessions(page, [session]);
  await page.reload();
  await expect(page.getByText(/DIAL Results/i)).toBeVisible();
  // Session info should show the participant
  await expect(page.getByText('Participant P-DASH')).toBeVisible();
});

test('participant filter narrows session list', async ({ page }) => {
  const s1 = makeCompletedSession({ id: 's1', participantId: 'P-AAA' });
  const s2 = makeCompletedSession({ id: 's2', participantId: 'P-BBB' });
  await page.goto('/dashboard');
  await seedSessions(page, [s1, s2]);
  await page.reload();
  // Both sessions loaded
  await expect(page.getByText(/P-AAA|P-BBB/i).first()).toBeVisible();
  // Filter to P-AAA
  await page.locator('select').first().selectOption('P-AAA');
  await expect(page.getByText('Participant P-AAA')).toBeVisible();
});

test('mode filter shows only matching sessions', async ({ page }) => {
  const assessment = makeCompletedSession({ id: 's-a', assessmentMode: 'assessment' });
  const rehab = makeCompletedSession({ id: 's-r', assessmentMode: 'rehabilitation' });
  await page.goto('/dashboard');
  await seedSessions(page, [assessment, rehab]);
  await page.reload();
  // Filter to rehabilitation
  const modeSelect = page.locator('select').nth(1);
  await modeSelect.selectOption('rehabilitation');
  await expect(page.getByText(/showing session 1 of 1 · rehabilitation mode/i)).toBeVisible();
});

test('CSV export button is present and enabled when session selected', async ({ page }) => {
  const session = makeCompletedSession();
  await page.goto('/dashboard');
  await seedSessions(page, [session]);
  await page.reload();
  const csvBtn = page.getByRole('button', { name: /csv/i });
  await expect(csvBtn).toBeVisible();
  await expect(csvBtn).toBeEnabled();
});

test('dashboard totals: composite score percentage is shown', async ({ page }) => {
  const session = makeCompletedSession();
  await page.goto('/dashboard');
  await seedSessions(page, [session]);
  await page.reload();
  // 100% score (all independent) — look for percentage display
  await expect(page.getByText(/100%|score/i).first()).toBeVisible();
});

test('API offline: dashboard still loads from localStorage', async ({ page }) => {
  // Mock API to return 503
  await page.route('**/api/sessions**', route =>
    route.fulfill({ status: 503, body: 'Service Unavailable' }),
  );
  const session = makeCompletedSession({ participantId: 'P-OFFLINE' });
  await page.goto('/dashboard');
  await seedSessions(page, [session]);
  await page.reload();
  // Should still show data from localStorage despite API failure
  await expect(page.getByText('Participant P-OFFLINE')).toBeVisible();
});

test('no uncaught errors on dashboard with empty session history', async ({ page }) => {
  await mockApiSessions(page);
  await page.goto('/dashboard');
  // Just verify no crash — the "results not found" state is expected
  await expect(page.locator('body')).toBeVisible();
});
