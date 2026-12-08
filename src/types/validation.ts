import type { CreateFollowUpTaskInput, FlowGuardSettings } from './domain.js';

export const DEFAULT_SETTINGS: FlowGuardSettings = {
  agingThresholdDays: 14,
  releaseWarningDays: 14,
  highPriorityNames: ['Highest', 'High', 'Critical', 'Blocker'],
  blockedStatusNames: ['Blocked', 'On Hold', 'Impediment'],
  autoRefreshMinutes: 0,
  defaultProjectKey: '',
  maxIssuesToAnalyze: 200,
};

export const PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9_]{0,19}$/;

export function normalizeProjectKey(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().toUpperCase();
}

export function isValidProjectKey(value: string): boolean {
  return PROJECT_KEY_PATTERN.test(value);
}

function sanitizeStringList(
  value: unknown,
  fallback: string[],
  maxItems = 15,
): string[] {
  if (!Array.isArray(value)) {
    return fallback;
  }
  const cleaned = value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0 && item.length <= 40);

  if (cleaned.length === 0) {
    return fallback;
  }
  return Array.from(new Set(cleaned)).slice(0, maxItems);
}

export function validateSettings(input: unknown): {
  valid: boolean;
  settings: FlowGuardSettings;
  errors: string[];
} {
  const errors: string[] = [];
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;

  let agingThresholdDays = DEFAULT_SETTINGS.agingThresholdDays;
  if (raw.agingThresholdDays !== undefined) {
    const parsed = Number(raw.agingThresholdDays);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 365) {
      errors.push('Aging work threshold must be a whole number between 1 and 365 days.');
    } else {
      agingThresholdDays = parsed;
    }
  }

  let releaseWarningDays = DEFAULT_SETTINGS.releaseWarningDays;
  if (raw.releaseWarningDays !== undefined) {
    const parsed = Number(raw.releaseWarningDays);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 180) {
      errors.push('Release warning window must be a whole number between 1 and 180 days.');
    } else {
      releaseWarningDays = parsed;
    }
  }

  let autoRefreshMinutes = DEFAULT_SETTINGS.autoRefreshMinutes;
  if (raw.autoRefreshMinutes !== undefined) {
    const parsed = Number(raw.autoRefreshMinutes);
    if (![0, 5, 15, 30].includes(parsed)) {
      errors.push('Auto-refresh interval must be 0 (manual), 5, 15, or 30 minutes.');
    } else {
      autoRefreshMinutes = parsed;
    }
  }

  let maxIssuesToAnalyze = DEFAULT_SETTINGS.maxIssuesToAnalyze;
  if (raw.maxIssuesToAnalyze !== undefined) {
    const parsed = Number(raw.maxIssuesToAnalyze);
    if (!Number.isInteger(parsed) || parsed < 25 || parsed > 500) {
      errors.push('Max issues to analyze must be a whole number between 25 and 500.');
    } else {
      maxIssuesToAnalyze = parsed;
    }
  }

  let defaultProjectKey = DEFAULT_SETTINGS.defaultProjectKey;
  if (raw.defaultProjectKey !== undefined && raw.defaultProjectKey !== '') {
    const normalized = normalizeProjectKey(raw.defaultProjectKey);
    if (!isValidProjectKey(normalized)) {
      errors.push('Default project key must be uppercase letters/numbers (e.g., PROJ).');
    } else {
      defaultProjectKey = normalized;
    }
  }

  const highPriorityNames = sanitizeStringList(
    raw.highPriorityNames,
    DEFAULT_SETTINGS.highPriorityNames,
  );
  const blockedStatusNames = sanitizeStringList(
    raw.blockedStatusNames,
    DEFAULT_SETTINGS.blockedStatusNames,
  );

  return {
    valid: errors.length === 0,
    settings: {
      agingThresholdDays,
      releaseWarningDays,
      highPriorityNames,
      blockedStatusNames,
      autoRefreshMinutes,
      defaultProjectKey,
      maxIssuesToAnalyze,
    },
    errors,
  };
}

export function validateCreateFollowUpInput(input: unknown): {
  valid: boolean;
  payload?: CreateFollowUpTaskInput;
  errors: string[];
} {
  const errors: string[] = [];
  if (typeof input !== 'object' || input === null) {
    return { valid: false, errors: ['Request payload must be an object.'] };
  }
  const raw = input as Record<string, unknown>;

  const projectKey = normalizeProjectKey(raw.projectKey);
  if (!isValidProjectKey(projectKey)) {
    errors.push('A valid Jira project key is required (e.g., PROJ).');
  }

  const summary = typeof raw.summary === 'string' ? raw.summary.trim() : '';
  if (summary.length < 4 || summary.length > 255) {
    errors.push('Task summary must be between 4 and 255 characters.');
  }

  const description = typeof raw.description === 'string' ? raw.description.trim() : '';
  if (description.length < 10 || description.length > 4000) {
    errors.push('Task description must be between 10 and 4000 characters.');
  }

  const confirmed = raw.confirmed === true;
  if (!confirmed) {
    errors.push('Explicit user confirmation (confirmed=true) is required before creating a Jira issue.');
  }

  const issueTypeName =
    typeof raw.issueTypeName === 'string' && raw.issueTypeName.trim().length > 0
      ? raw.issueTypeName.trim().slice(0, 50)
      : 'Task';

  const sourceRiskId =
    typeof raw.sourceRiskId === 'string' ? raw.sourceRiskId.trim().slice(0, 120) : undefined;

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    payload: {
      projectKey,
      summary,
      description,
      issueTypeName,
      sourceRiskId,
      confirmed: true,
    },
    errors: [],
  };
}

export function sanitizeSearchQuery(input: unknown, maxLength = 120): string {
  if (typeof input !== 'string') {
    return '';
  }
  return input
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, maxLength);
}
