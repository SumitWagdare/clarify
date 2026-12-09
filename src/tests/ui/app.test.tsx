// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../client/App';
import { analyzeWithServer } from '../../client/lib/aiClient';
import { MAX_REQUEST_LENGTH, TBC_VALUE } from '../../shared/index';

describe('M5 UI end-to-end rules-only flow', () => {
  const writeTextMock = vi.fn<(text: string) => Promise<void>>();

  beforeEach(() => {
    writeTextMock.mockReset();
    writeTextMock.mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock }
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('shows empty state initially, handles blank input, and rejects >4000 chars without calling remote', () => {
    const analyzeRemote = vi.fn();
    render(<App analyzeRemote={analyzeRemote} />);

    expect(screen.getByText(/No request analysed yet/i)).toBeTruthy();

    // Blank input error
    fireEvent.click(screen.getByRole('button', { name: 'Analyze' }));
    expect(screen.getByRole('alert').textContent).toMatch(/1 to 4,000 characters/i);

    // Over-limit (4001 chars)
    const textarea = screen.getByLabelText(/Client message or email/i);
    fireEvent.change(textarea, { target: { value: 'a'.repeat(MAX_REQUEST_LENGTH + 1) } });
    expect(screen.getByText('4001 / 4000')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Analyze' }));
    expect(screen.getByRole('alert').textContent).toMatch(/exceeds the 4,000-character limit/i);
    expect(analyzeRemote).not.toHaveBeenCalled();
  });

  it('runs end-to-end rules-only flow, shows normalizedNotice, supports N/A & item removal', () => {
    render(<App />);

    const textarea = screen.getByLabelText(/Client message or email/i);
    fireEvent.change(textarea, {
      target: { value: 'Build a modern \u200Bwebsite quickly.' }
    });

    fireEvent.click(screen.getByRole('button', { name: 'Analyze' }));

    // Normalized notice displayed
    expect(screen.getByText(/Original text was cleaned before analysis/i)).toBeTruthy();

    // Highlighted original text preserves clean text and renders <mark> tags
    const display = screen.getByTestId('original-text-display');
    expect(display.textContent).toBe('Build a modern website quickly.');
    expect(display.querySelectorAll('mark').length).toBe(3);

    // Brief shows confirmed deliverable and TBC for others
    const deliverableInput = screen.getByLabelText('Deliverable') as HTMLInputElement;
    const deadlineInput = screen.getByLabelText('Deadline') as HTMLInputElement;
    expect(deliverableInput.value).toBe('website');
    expect(deadlineInput.value).toBe(TBC_VALUE);

    // Remove the confirmed deliverable finding -> brief reverts to TBC
    fireEvent.click(screen.getByRole('button', { name: 'Remove confirmed finding website' }));
    expect((screen.getByLabelText('Deliverable') as HTMLInputElement).value).toBe(TBC_VALUE);

    // Mark a missing field Not applicable -> hides its question
    const beforeQuestions = screen.getAllByRole('button', { name: 'Copy question' }).length;
    const naButtons = screen.getAllByRole('button', { name: 'Mark not applicable' });
    fireEvent.click(naButtons[0]!);
    const afterQuestions = screen.getAllByRole('button', { name: 'Copy question' }).length;
    expect(afterQuestions).toBe(beforeQuestions - 1);
  });

  it('Test 11 (XSS): renders script and img payloads as inert text', () => {
    render(<App />);
    // Count initial scripts (SpeedInsights may add legitimate scripts)
    const initialScriptCount = document.querySelectorAll('script').length;
    
    const payload = '<script>alert(1)</script> and <img src=x onerror=alert(1)> for a website.';
    const textarea = screen.getByLabelText(/Client message or email/i);
    fireEvent.change(textarea, { target: { value: payload } });
    fireEvent.click(screen.getByRole('button', { name: 'Analyze' }));

    const display = screen.getByTestId('original-text-display');
    expect(display.textContent).toContain('<script>alert(1)</script>');
    expect(display.textContent).toContain('<img src=x onerror=alert(1)>');
    // No new malicious scripts should be added beyond initial legitimate ones
    expect(document.querySelectorAll('script').length).toBe(initialScriptCount);
    expect(document.querySelectorAll('img').length).toBe(0);
  });

  it('Test 18 (Edit, Copy, Re-analyse Warning & Reset): copies edited brief and wipes state on Reset', async () => {
    render(<App />);

    // Load sample and analyze
    fireEvent.click(screen.getByRole('button', { name: 'Partial facts' }));
    fireEvent.click(screen.getByRole('button', { name: 'Analyze' }));

    // Edit a brief field -> shows "Edited by you"
    const deadlineInput = screen.getByLabelText('Deadline') as HTMLInputElement;
    fireEvent.change(deadlineInput, { target: { value: 'May 15 (hard launch)' } });
    expect(screen.getByText('Edited by you')).toBeTruthy();

    // Copy brief -> includes edited text
    fireEvent.click(screen.getByRole('button', { name: 'Copy brief' }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
    });
    expect(writeTextMock.mock.calls[0]?.[0]).toContain('Deadline: May 15 (hard launch)');

    // Copy full summary -> includes both edited brief and numbered questions
    fireEvent.click(screen.getByRole('button', { name: 'Copy full summary' }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(2);
    });
    expect(writeTextMock.mock.calls[1]?.[0]).toContain('Deadline: May 15 (hard launch)');
    expect(writeTextMock.mock.calls[1]?.[0]).toContain('Client Questions:');

    // Copy all questions
    fireEvent.click(screen.getByRole('button', { name: 'Copy all' }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(3);
    });
    expect(writeTextMock.mock.calls[2]?.[0]).toContain('1.');

    // Re-analysing warns before overwriting edits
    fireEvent.click(screen.getByRole('button', { name: 'Analyze' }));
    expect(screen.getByRole('alert').textContent).toMatch(
      /Re-analysing will overwrite them/i
    );

    // Cancel preserves edit
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect((screen.getByLabelText('Deadline') as HTMLInputElement).value).toBe(
      'May 15 (hard launch)'
    );

    // Confirm re-analyse overwrites edit
    fireEvent.click(screen.getByRole('button', { name: 'Analyze' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm re-analyse' }));
    expect((screen.getByLabelText('Deadline') as HTMLInputElement).value).toBe('May 15');

    // Clear / Reset wipes all state
    fireEvent.click(screen.getByRole('button', { name: 'Clear / Reset' }));
    expect((screen.getByLabelText(/Client message or email/i) as HTMLTextAreaElement).value).toBe('');
    expect(screen.getByText(/No request analysed yet/i)).toBeTruthy();
  });

  it('requires AI consent checkbox and supports retry + rules-only fallback on provider errors', async () => {
    const analyzeRemote = vi.fn().mockRejectedValue(new Error('TIMEOUT'));
    render(<App analyzeRemote={analyzeRemote} />);

    fireEvent.click(screen.getByRole('button', { name: 'Vague request' }));
    fireEvent.click(screen.getByLabelText(/AI-assisted/i));

    // Analyze disabled until consent checkbox is ticked
    const analyzeButton = screen.getByRole('button', { name: 'Analyze' }) as HTMLButtonElement;
    expect(analyzeButton.disabled).toBe(true);

    fireEvent.click(
      screen.getByLabelText('My request text will be sent to NVIDIA NIM (free tier) for analysis.')
    );
    expect(analyzeButton.disabled).toBe(false);

    fireEvent.click(analyzeButton);
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/timed out/i);
    });

    // Retry calls remote again
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      expect(analyzeRemote).toHaveBeenCalledTimes(2);
    });

    // Fallback runs local rules-only analysis with banner
    fireEvent.click(screen.getByRole('button', { name: 'Use rules-only fallback' }));
    expect(screen.getByText(/fell back to deterministic rules-only analysis/i)).toBeTruthy();
    expect((screen.getByLabelText('Deliverable') as HTMLInputElement).value).toBe('website');
  });

  it('Test 13 (aiClient): rejects malformed JSON/schema mismatch and maps API error codes cleanly', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('not-json', { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'RATE_LIMITED' }), { status: 429 })
      );

    await expect(analyzeWithServer('Build a website.')).rejects.toThrow('INVALID_OUTPUT');
    await expect(analyzeWithServer('Build a website.')).rejects.toThrow('RATE_LIMITED');

    fetchSpy.mockRestore();
  });
});
