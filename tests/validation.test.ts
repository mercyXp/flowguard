import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  sanitizeSearchQuery,
  validateCreateFollowUpInput,
  validateSettings,
} from '../src/types/validation.js';

describe('validation', () => {
  it('validates settings and rejects out-of-range thresholds', () => {
    const valid = validateSettings({
      agingThresholdDays: 21,
      releaseWarningDays: 10,
      autoRefreshMinutes: 15,
      defaultProjectKey: ' core ',
      maxIssuesToAnalyze: 150,
    });
    expect(valid.valid).toBe(true);
    expect(valid.settings.defaultProjectKey).toBe('CORE');
    expect(valid.settings.agingThresholdDays).toBe(21);

    const invalid = validateSettings({
      agingThresholdDays: 0,
      releaseWarningDays: 999,
      autoRefreshMinutes: 7,
      defaultProjectKey: 'bad key!',
      maxIssuesToAnalyze: 5,
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.errors).toHaveLength(5);
    expect(DEFAULT_SETTINGS.agingThresholdDays).toBe(14);
  });

  it('requires explicit confirmation before creating a follow-up Jira task', () => {
    const unconfirmed = validateCreateFollowUpInput({
      projectKey: 'CORE',
      summary: 'Follow up on overdue OAuth task',
      description: 'Confirm scope and target completion date with assignee.',
      confirmed: false,
    });
    expect(unconfirmed.valid).toBe(false);
    expect(unconfirmed.errors.join(' ')).toContain('Explicit user confirmation');

    const confirmed = validateCreateFollowUpInput({
      projectKey: ' core ',
      summary: 'Follow up on overdue OAuth task',
      description: 'Confirm scope and target completion date with assignee.',
      confirmed: true,
    });
    expect(confirmed.valid).toBe(true);
    expect(confirmed.payload?.projectKey).toBe('CORE');
    expect(confirmed.payload?.issueTypeName).toBe('Task');
  });

  it('sanitizes search queries safely', () => {
    expect(sanitizeSearchQuery('  hello\u0000world  ')).toBe('hello world');
  });
});
