import { describe, expect, it } from 'vitest';
import { getDemoProjectBundle } from '../src/demo/sampleData.js';
import {
  deduplicateIssues,
  evaluateProjectRisks,
  isIssueCompleted,
  parseValidDate,
} from '../src/services/riskEngine.js';
import type {
  ConfluenceDocument,
  IntegrationStatus,
  JiraIssue,
  JiraProject,
  JiraVersion,
} from '../src/types/domain.js';
import { DEFAULT_SETTINGS } from '../src/types/validation.js';

const NOW = new Date('2026-05-15T12:00:00.000Z');

const BASE_PROJECT: JiraProject = {
  id: '100',
  key: 'TEST',
  name: 'Test Project',
};

const BASE_STATUS: IntegrationStatus = {
  jira: { connected: true, message: 'Connected' },
  confluence: { connected: true, accessibleDocsCount: 0, message: 'Connected' },
  rovo: { configured: true, agentKey: 'flowguard-delivery-agent', note: 'Configured' },
};

function makeIssue(overrides: Partial<JiraIssue> = {}): JiraIssue {
  return {
    id: overrides.id ?? '1',
    key: overrides.key ?? 'TEST-1',
    summary: overrides.summary ?? 'Sample issue',
    statusName: overrides.statusName ?? 'In Progress',
    statusCategory: overrides.statusCategory ?? 'indeterminate',
    priorityName: 'priorityName' in overrides ? overrides.priorityName ?? null : 'Medium',
    issueTypeName: overrides.issueTypeName ?? 'Task',
    assigneeAccountId:
      'assigneeAccountId' in overrides ? overrides.assigneeAccountId ?? null : 'acc-1',
    assigneeName: 'assigneeName' in overrides ? overrides.assigneeName ?? null : 'Alex',
    reporterName: 'Reporter',
    dueDate: 'dueDate' in overrides ? overrides.dueDate ?? null : null,
    createdAt: overrides.createdAt ?? '2026-05-10T10:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-05-14T10:00:00.000Z',
    resolvedAt: overrides.resolvedAt ?? null,
    labels: overrides.labels ?? [],
    fixVersions: overrides.fixVersions ?? [],
    links: overrides.links ?? [],
    browseUrl: `/browse/${overrides.key ?? 'TEST-1'}`,
  };
}

describe('riskEngine', () => {
  it('handles empty projects honestly with unknown health and zero fabricated risks', () => {
    const result = evaluateProjectRisks({
      project: BASE_PROJECT,
      versions: [],
      issues: [],
      confluenceDocs: [],
      dataSource: 'live',
      integrationStatus: BASE_STATUS,
      now: NOW,
    });

    expect(result.health.overallStatus).toBe('unknown');
    expect(result.health.healthScore).toBeNull();
    expect(result.health.totalIssues).toBe(0);
    expect(result.risks).toHaveLength(0);
    expect(result.health.historicalTrendAvailable).toBe(false);
  });

  it('deduplicates duplicate Jira issues by key', () => {
    const i1 = makeIssue({ key: 'TEST-10', id: '10' });
    const i2 = makeIssue({ key: 'TEST-10', id: '10', summary: 'Duplicate' });
    expect(deduplicateIssues([i1, i2])).toHaveLength(1);
  });

  it('excludes completed issues from overdue, blocked, aging, and unassigned risks', () => {
    const doneIssue = makeIssue({
      key: 'TEST-20',
      statusName: 'Done',
      statusCategory: 'done',
      priorityName: 'Highest',
      assigneeAccountId: null,
      assigneeName: null,
      dueDate: '2026-01-01',
      createdAt: '2026-01-01T00:00:00.000Z',
      resolvedAt: '2026-02-01T00:00:00.000Z',
    });

    expect(isIssueCompleted(doneIssue)).toBe(true);

    const result = evaluateProjectRisks({
      project: BASE_PROJECT,
      versions: [],
      issues: [doneIssue],
      confluenceDocs: [],
      dataSource: 'live',
      integrationStatus: BASE_STATUS,
      now: NOW,
    });

    expect(result.health.completedIssues).toBe(1);
    expect(result.health.openIssues).toBe(0);
    expect(result.risks).toHaveLength(0);
    expect(result.health.healthScore).toBe(100);
    expect(result.health.overallStatus).toBe('healthy');
  });

  it('does not create risks solely for missing due dates or invalid dates', () => {
    expect(parseValidDate('not-a-date')).toBeNull();
    expect(parseValidDate('2026-02-31')).toBeNull();

    const issue = makeIssue({
      key: 'TEST-30',
      dueDate: 'invalid-date',
      createdAt: '2026-05-12T00:00:00.000Z',
      priorityName: null,
      statusName: 'Custom Triage',
      statusCategory: 'unknown',
    });

    const result = evaluateProjectRisks({
      project: BASE_PROJECT,
      versions: [],
      issues: [issue],
      confluenceDocs: [],
      dataSource: 'live',
      integrationStatus: BASE_STATUS,
      now: NOW,
    });

    expect(result.risks).toHaveLength(0);
    expect(result.health.overdueIssues).toBe(0);
  });

  it('detects overdue, blocked, aging, high-priority, unassigned, and dependency risks accurately', () => {
    const issues: JiraIssue[] = [
      makeIssue({
        key: 'TEST-1',
        priorityName: 'Highest',
        dueDate: '2026-05-05', // 10 days overdue
        createdAt: '2026-04-20T00:00:00.000Z', // 25 days old
        assigneeAccountId: null,
        assigneeName: null,
        links: [
          {
            id: 'l1',
            typeName: 'Blocks',
            inwardLabel: 'is blocked by',
            outwardLabel: 'blocks',
            direction: 'inward',
            linkedIssueKey: 'TEST-2',
            linkedIssueSummary: 'Upstream blocker',
            linkedIssueStatus: 'In Progress',
            linkedIssueStatusCategory: 'indeterminate',
            isBlockingRelation: true,
          },
          {
            id: 'l2',
            typeName: 'Relates',
            inwardLabel: 'relates to',
            outwardLabel: 'relates to',
            direction: 'inward',
            linkedIssueKey: 'TEST-99',
            linkedIssueSummary: 'Non-blocking link',
            linkedIssueStatus: 'Open',
            linkedIssueStatusCategory: 'new',
            isBlockingRelation: false,
          },
        ],
      }),
      makeIssue({
        key: 'TEST-2',
        statusName: 'Blocked',
        priorityName: 'Medium',
        createdAt: '2026-05-12T00:00:00.000Z',
        links: [
          {
            id: 'l3',
            typeName: 'Blocks',
            inwardLabel: 'is blocked by',
            outwardLabel: 'blocks',
            direction: 'outward',
            linkedIssueKey: 'TEST-1',
            linkedIssueSummary: 'Downstream blocked',
            linkedIssueStatus: 'In Progress',
            linkedIssueStatusCategory: 'indeterminate',
            isBlockingRelation: true,
          },
        ],
      }),
    ];

    const result = evaluateProjectRisks({
      project: BASE_PROJECT,
      versions: [],
      issues,
      confluenceDocs: [],
      settings: { ...DEFAULT_SETTINGS, agingThresholdDays: 14 },
      dataSource: 'live',
      integrationStatus: BASE_STATUS,
      now: NOW,
    });

    const categories = new Set(result.risks.map((r) => r.category));
    expect(categories.has('overdue_work')).toBe(true);
    expect(categories.has('blocked_work')).toBe(true);
    expect(categories.has('aging_work')).toBe(true);
    expect(categories.has('high_priority_unresolved')).toBe(true);
    expect(categories.has('unassigned_critical')).toBe(true);
    expect(categories.has('dependency_risk')).toBe(true);

    // Non-blocking link TEST-99 must NOT be cited as a blocker
    const blockedRisk = result.risks.find((r) => r.id === 'blocked-TEST-1');
    expect(blockedRisk?.whyDetected).not.toContain('TEST-99');
    expect(blockedRisk?.whyDetected).toContain('TEST-2');
    expect(result.health.scoreExplanation).toContain('deterministic checklist');
  });

  it('respects configurable aging threshold', () => {
    const issue = makeIssue({
      key: 'TEST-40',
      createdAt: '2026-04-25T00:00:00.000Z', // 20 days old
    });

    const with14 = evaluateProjectRisks({
      project: BASE_PROJECT,
      versions: [],
      issues: [issue],
      confluenceDocs: [],
      settings: { ...DEFAULT_SETTINGS, agingThresholdDays: 14 },
      dataSource: 'live',
      integrationStatus: BASE_STATUS,
      now: NOW,
    });
    expect(with14.risks.some((r) => r.category === 'aging_work')).toBe(true);

    const with30 = evaluateProjectRisks({
      project: BASE_PROJECT,
      versions: [],
      issues: [issue],
      confluenceDocs: [],
      settings: { ...DEFAULT_SETTINGS, agingThresholdDays: 30 },
      dataSource: 'live',
      integrationStatus: BASE_STATUS,
      now: NOW,
    });
    expect(with30.risks.some((r) => r.category === 'aging_work')).toBe(false);
  });

  it('flags release deadline risk only for unreleased versions with real dates and open work', () => {
    const versions: JiraVersion[] = [
      { id: 'v1', name: 'v1.0', released: false, archived: false, releaseDate: '2026-05-20' },
      { id: 'v2', name: 'v0.9', released: true, archived: false, releaseDate: '2026-05-01' },
      { id: 'v3', name: 'Backlog', released: false, archived: false, releaseDate: null },
    ];
    const openIssue = makeIssue({ key: 'TEST-50', fixVersions: ['v1.0'] });

    const result = evaluateProjectRisks({
      project: BASE_PROJECT,
      versions,
      issues: [openIssue],
      confluenceDocs: [],
      dataSource: 'live',
      integrationStatus: BASE_STATUS,
      now: NOW,
    });

    const releaseRisks = result.risks.filter((r) => r.category === 'release_deadline_risk');
    expect(releaseRisks).toHaveLength(1);
    expect(releaseRisks[0]?.title).toContain('v1.0');
  });

  it('distinguishes confirmed unresolved Confluence decisions from resolved or mentioned-only pages', () => {
    const docs: ConfluenceDocument[] = [
      {
        id: 'd1',
        title: 'ADR-1: Auth strategy',
        url: '/wiki/1',
        spaceKey: 'ENG',
        lastUpdated: '2026-05-14T00:00:00.000Z',
        excerpt: 'Decision status: OPEN / PENDING APPROVAL',
        category: 'technical_decision',
        decisionStatus: 'unresolved',
        decisionEvidence: 'Explicit OPEN marker',
        linkedIssueKeys: ['TEST-60'],
      },
      {
        id: 'd2',
        title: 'Old notes',
        url: '/wiki/2',
        spaceKey: 'ENG',
        lastUpdated: '2026-05-14T00:00:00.000Z',
        excerpt: 'References a prior decision from last quarter.',
        category: 'general',
        decisionStatus: 'mentioned_only',
        linkedIssueKeys: [],
      },
    ];

    const result = evaluateProjectRisks({
      project: BASE_PROJECT,
      versions: [],
      issues: [makeIssue({ key: 'TEST-60' })],
      confluenceDocs: docs,
      dataSource: 'live',
      integrationStatus: BASE_STATUS,
      now: NOW,
    });

    const decisionRisks = result.risks.filter((r) => r.category === 'unresolved_decision');
    expect(decisionRisks).toHaveLength(1);
    expect(decisionRisks[0]?.id).toBe('decision-d1');
  });

  it('covers all 8 risk categories in the CORE demo bundle', () => {
    const bundle = getDemoProjectBundle('CORE', NOW);
    const result = evaluateProjectRisks({
      ...bundle,
      dataSource: 'demo',
      integrationStatus: BASE_STATUS,
      now: NOW,
    });

    const categories = new Set(result.risks.map((r) => r.category));
    expect(categories.size).toBe(8);
  });
});
