import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

function collectFilesRecursive(dirPath: string): string[] {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFilesRecursive(full));
    } else {
      files.push(full);
    }
  }
  return files;
}

type AxePage = ConstructorParameters<typeof AxeBuilder>[0]['page'];

test.describe('Clarify E2E, Accessibility, Network & Hygiene', () => {
  test('Test 16 & 19: Rules-only makes ZERO network requests, passes axe WCAG checks, and works via keyboard', async ({
    page
  }) => {
    const allRequests: string[] = [];
    page.on('request', (req) => {
      allRequests.push(req.url());
    });

    await page.goto('/');

    // Every initial load request must stay on localhost
    for (const url of allRequests) {
      expect(url.startsWith('http://127.0.0.1:4173/')).toBe(true);
    }

    // Axe accessibility check on initial state
    const initialAxe = await new AxeBuilder({ page: page as unknown as AxePage }).analyze();
    expect(initialAxe.violations).toEqual([]);

    // Clear recorded initial requests before rules-only interaction
    const postLoadRequests: string[] = [];
    page.on('request', (req) => {
      postLoadRequests.push(req.url());
    });

    // Keyboard-only interaction: focus textarea, type request, tab to Analyze or activate
    const textarea = page.getByLabel(/Client message or email/i);
    await textarea.focus();
    await page.keyboard.type('Build a modern website quickly.');

    const analyzeButton = page.getByRole('button', { name: 'Analyze' });
    await analyzeButton.focus();
    await page.keyboard.press('Enter');

    await expect(page.getByTestId('original-text-display')).toContainText(
      'Build a modern website quickly.'
    );
    await expect(page.getByLabel('Deliverable')).toHaveValue('website');
    await expect(page.getByLabel('Deadline')).toHaveValue('To be confirmed');

    // Status labels are explicit words, not colour alone
    await expect(page.getByRole('heading', { name: /✓ Confirmed/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /\? Unclear/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /— Missing/ })).toBeVisible();

    // Zero network requests during rules-only analysis
    expect(postLoadRequests).toEqual([]);

    // Axe accessibility check on populated results workspace
    const resultsAxe = await new AxeBuilder({ page: page as unknown as AxePage }).analyze();
    expect(resultsAxe.violations).toEqual([]);
  });

  test('Test 11 & 18: Renders XSS payloads inertly, supports brief edit/re-analyse warning/reset', async ({
    page
  }) => {
    await page.goto('/');

    const textarea = page.getByLabel(/Client message or email/i);
    await textarea.fill(
      '<script>window.__clarifyXss=1</script> <img src=x onerror="window.__clarifyXss=2"> Build a website.'
    );
    await page.getByRole('button', { name: 'Analyze' }).click();

    await expect(page.getByTestId('original-text-display')).toContainText(
      '<script>window.__clarifyXss=1</script>'
    );
    const xssFlag = await page.evaluate(
      () => (globalThis as unknown as { __clarifyXss?: unknown }).__clarifyXss
    );
    expect(xssFlag).toBeUndefined();

    // Edit brief and verify re-analyse warning
    const deadlineInput = page.getByLabel('Deadline');
    await deadlineInput.fill('June 30');
    await expect(page.getByText('Edited by you')).toBeVisible();

    await page.getByRole('button', { name: 'Analyze' }).click();
    await expect(page.getByRole('alert')).toContainText('Re-analysing will overwrite them');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(deadlineInput).toHaveValue('June 30');

    // Reset clears everything
    await page.getByRole('button', { name: 'Clear / Reset' }).click();
    await expect(textarea).toHaveValue('');
    await expect(page.getByText(/No request analysed yet/i)).toBeVisible();
  });

  test('Test 17: Built dist/ contains no secret-like patterns or server env names', async () => {
    const distDir = path.resolve(process.cwd(), 'dist');
    const files = collectFilesRecursive(distDir);
    expect(files.length).toBeGreaterThan(0);

    const forbiddenPatterns = [
      'AIza',
      'sk-',
      'nvapi-',
      'GEMINI_API_KEY',
      'NVIDIA_API_KEY',
      'x-goog-api-key'
    ];
    for (const filePath of files) {
      if (!/\.(html|js|css|json|txt)$/i.test(filePath)) {
        continue;
      }
      const content = fs.readFileSync(filePath, 'utf8');
      for (const pattern of forbiddenPatterns) {
        expect(content).not.toContain(pattern);
      }
    }
  });
});
