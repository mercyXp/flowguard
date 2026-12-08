import type {
  ConfluenceDocument,
  JiraIssue,
  JiraProject,
  JiraVersion,
} from '../types/domain.js';

export interface DemoProjectBundle {
  project: JiraProject;
  versions: JiraVersion[];
  issues: JiraIssue[];
  confluenceDocs: ConfluenceDocument[];
}

function isoDaysAgo(reference: Date, days: number): string {
  return new Date(reference.getTime() - days * 86_400_000).toISOString();
}

function dateDaysOffset(reference: Date, offsetDays: number): string {
  const date = new Date(reference.getTime() + offsetDays * 86_400_000);
  return date.toISOString().slice(0, 10);
}

export function getDemoProjects(): JiraProject[] {
  return [
    {
      id: '10001',
      key: 'CORE',
      name: 'Core Platform API',
      projectTypeKey: 'software',
      leadName: 'Elena Vance',
    },
    {
      id: '10002',
      key: 'WEB',
      name: 'Customer Portal Web',
      projectTypeKey: 'software',
      leadName: 'Marcus Chen',
    },
  ];
}

export function getDemoProjectBundle(
  projectKey: string,
  referenceDate: Date = new Date(),
): DemoProjectBundle {
  const normalized = projectKey.toUpperCase();
  if (normalized === 'WEB') {
    return buildWebBundle(referenceDate);
  }
  return buildCoreBundle(referenceDate);
}

function buildCoreBundle(now: Date): DemoProjectBundle {
  const project: JiraProject = {
    id: '10001',
    key: 'CORE',
    name: 'Core Platform API',
    projectTypeKey: 'software',
    leadName: 'Elena Vance',
  };

  const versions: JiraVersion[] = [
    {
      id: 'v-240',
      name: 'v2.4.0 Production Release',
      released: false,
      archived: false,
      releaseDate: dateDaysOffset(now, 6),
      description: 'OAuth token rotation, multi-tenant billing webhook hardening, and audit trail.',
    },
    {
      id: 'v-230',
      name: 'v2.3.0',
      released: true,
      archived: false,
      releaseDate: dateDaysOffset(now, -22),
    },
  ];

  const issues: JiraIssue[] = [
    {
      id: '2001',
      key: 'CORE-101',
      summary: 'Implement OAuth 2.1 refresh token rotation and revocation checks',
      descriptionExcerpt: 'Rotate refresh tokens on every exchange and invalidate token families on reuse.',
      statusName: 'In Progress',
      statusCategory: 'indeterminate',
      priorityName: 'Highest',
      issueTypeName: 'Story',
      assigneeAccountId: 'acc-elena',
      assigneeName: 'Elena Vance',
      reporterName: 'David Park',
      dueDate: dateDaysOffset(now, -5),
      createdAt: isoDaysAgo(now, 21),
      updatedAt: isoDaysAgo(now, 1),
      resolvedAt: null,
      labels: ['security', 'auth'],
      fixVersions: ['v2.4.0 Production Release'],
      links: [
        {
          id: 'lnk-1',
          typeName: 'Blocks',
          inwardLabel: 'is blocked by',
          outwardLabel: 'blocks',
          direction: 'inward',
          linkedIssueKey: 'CORE-102',
          linkedIssueSummary: 'Finalize KMS signing key rotation policy across regions',
          linkedIssueStatus: 'Blocked',
          linkedIssueStatusCategory: 'indeterminate',
          isBlockingRelation: true,
        },
      ],
      browseUrl: '/browse/CORE-101',
    },
    {
      id: '2002',
      key: 'CORE-102',
      summary: 'Finalize KMS signing key rotation policy across regions',
      descriptionExcerpt: 'Waiting on security architecture sign-off for multi-region KMS key alias strategy.',
      statusName: 'Blocked',
      statusCategory: 'indeterminate',
      priorityName: 'Critical',
      issueTypeName: 'Task',
      assigneeAccountId: 'acc-marcus',
      assigneeName: 'Marcus Chen',
      reporterName: 'Elena Vance',
      dueDate: dateDaysOffset(now, -3),
      createdAt: isoDaysAgo(now, 24),
      updatedAt: isoDaysAgo(now, 2),
      resolvedAt: null,
      labels: ['security', 'infra'],
      fixVersions: ['v2.4.0 Production Release'],
      links: [
        {
          id: 'lnk-2',
          typeName: 'Blocks',
          inwardLabel: 'is blocked by',
          outwardLabel: 'blocks',
          direction: 'outward',
          linkedIssueKey: 'CORE-101',
          linkedIssueSummary: 'Implement OAuth 2.1 refresh token rotation and revocation checks',
          linkedIssueStatus: 'In Progress',
          linkedIssueStatusCategory: 'indeterminate',
          isBlockingRelation: true,
        },
      ],
      browseUrl: '/browse/CORE-102',
    },
    {
      id: '2003',
      key: 'CORE-103',
      summary: 'Fix webhook signature verification timeout under burst load',
      descriptionExcerpt: 'High-priority customer escalation on Stripe/billing webhook signature checks.',
      statusName: 'To Do',
      statusCategory: 'new',
      priorityName: 'Highest',
      issueTypeName: 'Bug',
      assigneeAccountId: null,
      assigneeName: null,
      reporterName: 'Priya Nair',
      dueDate: dateDaysOffset(now, 2),
      createdAt: isoDaysAgo(now, 16),
      updatedAt: isoDaysAgo(now, 4),
      resolvedAt: null,
      labels: ['webhooks', 'production-risk'],
      fixVersions: ['v2.4.0 Production Release'],
      links: [],
      browseUrl: '/browse/CORE-103',
    },
    {
      id: '2004',
      key: 'CORE-104',
      summary: 'Add idempotency key store cleanup job for PostgreSQL partitions',
      descriptionExcerpt: 'Prevents unbounded partition growth on high-volume API tenants.',
      statusName: 'In Review',
      statusCategory: 'indeterminate',
      priorityName: 'High',
      issueTypeName: 'Task',
      assigneeAccountId: 'acc-priya',
      assigneeName: 'Priya Nair',
      reporterName: 'Marcus Chen',
      dueDate: dateDaysOffset(now, 4),
      createdAt: isoDaysAgo(now, 19),
      updatedAt: isoDaysAgo(now, 1),
      resolvedAt: null,
      labels: ['database'],
      fixVersions: ['v2.4.0 Production Release'],
      links: [
        {
          id: 'lnk-3',
          typeName: 'Relates',
          inwardLabel: 'relates to',
          outwardLabel: 'relates to',
          direction: 'outward',
          linkedIssueKey: 'CORE-107',
          linkedIssueSummary: 'Publish v2.4 migration runbook and rollback checklist',
          linkedIssueStatus: 'Done',
          linkedIssueStatusCategory: 'done',
          isBlockingRelation: false,
        },
      ],
      browseUrl: '/browse/CORE-104',
    },
    {
      id: '2005',
      key: 'CORE-105',
      summary: 'Expose tenant rate-limit headers on GraphQL gateway',
      descriptionExcerpt: 'Standardize X-RateLimit-Remaining and Retry-After headers.',
      statusName: 'To Do',
      statusCategory: 'new',
      priorityName: 'Medium',
      issueTypeName: 'Story',
      assigneeAccountId: 'acc-david',
      assigneeName: 'David Park',
      reporterName: 'Elena Vance',
      dueDate: null,
      createdAt: isoDaysAgo(now, 26),
      updatedAt: isoDaysAgo(now, 9),
      resolvedAt: null,
      labels: ['api'],
      fixVersions: ['v2.4.0 Production Release'],
      links: [],
      browseUrl: '/browse/CORE-105',
    },
    {
      id: '2006',
      key: 'CORE-106',
      summary: 'Upgrade audit log export stream to NDJSON gzip format',
      statusName: 'Done',
      statusCategory: 'done',
      priorityName: 'Medium',
      issueTypeName: 'Story',
      assigneeAccountId: 'acc-elena',
      assigneeName: 'Elena Vance',
      reporterName: 'Elena Vance',
      dueDate: dateDaysOffset(now, -7),
      createdAt: isoDaysAgo(now, 30),
      updatedAt: isoDaysAgo(now, 8),
      resolvedAt: isoDaysAgo(now, 8),
      labels: ['audit'],
      fixVersions: ['v2.4.0 Production Release'],
      links: [],
      browseUrl: '/browse/CORE-106',
    },
    {
      id: '2007',
      key: 'CORE-107',
      summary: 'Publish v2.4 migration runbook and rollback checklist',
      statusName: 'Done',
      statusCategory: 'done',
      priorityName: 'High',
      issueTypeName: 'Task',
      assigneeAccountId: 'acc-priya',
      assigneeName: 'Priya Nair',
      reporterName: 'David Park',
      dueDate: dateDaysOffset(now, -2),
      createdAt: isoDaysAgo(now, 15),
      updatedAt: isoDaysAgo(now, 3),
      resolvedAt: isoDaysAgo(now, 3),
      labels: ['release'],
      fixVersions: ['v2.4.0 Production Release'],
      links: [],
      browseUrl: '/browse/CORE-107',
    },
    {
      id: '2008',
      key: 'CORE-108',
      summary: 'Verify zero-downtime schema migration on staging cluster',
      statusName: 'Done',
      statusCategory: 'done',
      priorityName: 'High',
      issueTypeName: 'Task',
      assigneeAccountId: 'acc-marcus',
      assigneeName: 'Marcus Chen',
      reporterName: 'Marcus Chen',
      dueDate: dateDaysOffset(now, -4),
      createdAt: isoDaysAgo(now, 14),
      updatedAt: isoDaysAgo(now, 4),
      resolvedAt: isoDaysAgo(now, 4),
      labels: ['database', 'release'],
      fixVersions: ['v2.4.0 Production Release'],
      links: [],
      browseUrl: '/browse/CORE-108',
    },
  ];

  const confluenceDocs: ConfluenceDocument[] = [
    {
      id: 'conf-901',
      title: 'ADR-014: Multi-Region KMS Key Rotation & Token Signing Strategy',
      url: '#demo-confluence-conf-901',
      spaceKey: 'ENG',
      spaceName: 'Engineering Architecture',
      lastUpdated: isoDaysAgo(now, 2),
      excerpt:
        'Decision status: OPEN / PENDING APPROVAL. Architecture team has not yet finalized whether regional KMS replicas share a primary key alias for CORE-102 and CORE-101.',
      category: 'technical_decision',
      decisionStatus: 'unresolved',
      decisionEvidence: 'Contains explicit "Decision status: OPEN / PENDING APPROVAL" linked to CORE-102.',
      linkedIssueKeys: ['CORE-101', 'CORE-102'],
    },
    {
      id: 'conf-902',
      title: 'CORE v2.4.0 Production Release Readiness Plan',
      url: '#demo-confluence-conf-902',
      spaceKey: 'REL',
      spaceName: 'Release Management',
      lastUpdated: isoDaysAgo(now, 1),
      excerpt:
        'Target production cutover window for v2.4.0. Requires CORE-101, CORE-102, and CORE-103 closed prior to freeze.',
      category: 'release_plan',
      decisionStatus: 'none',
      linkedIssueKeys: ['CORE-101', 'CORE-102', 'CORE-103'],
    },
    {
      id: 'conf-903',
      title: 'Webhook Reliability & Idempotency Requirements (PRD-204)',
      url: '#demo-confluence-conf-903',
      spaceKey: 'PROD',
      spaceName: 'Product Requirements',
      lastUpdated: isoDaysAgo(now, 5),
      excerpt:
        'Defines P99 latency budget (<250ms) for billing webhook signature verification (CORE-103) and retention cleanup (CORE-104).',
      category: 'requirement',
      decisionStatus: 'resolved',
      decisionEvidence: 'Marked Approved by Product & Platform leads.',
      linkedIssueKeys: ['CORE-103', 'CORE-104'],
    },
    {
      id: 'conf-904',
      title: 'API Gateway Rate Limit Header Compatibility Notes',
      url: '#demo-confluence-conf-904',
      spaceKey: 'ENG',
      spaceName: 'Engineering Architecture',
      lastUpdated: isoDaysAgo(now, 7),
      excerpt:
        'Discusses customer SDK parsing behavior; mentions prior decision on Retry-After seconds format (CORE-105).',
      category: 'general',
      decisionStatus: 'mentioned_only',
      decisionEvidence: 'References a past decision without an open-decision marker.',
      linkedIssueKeys: ['CORE-105'],
    },
  ];

  return { project, versions, issues, confluenceDocs };
}

function buildWebBundle(now: Date): DemoProjectBundle {
  const project: JiraProject = {
    id: '10002',
    key: 'WEB',
    name: 'Customer Portal Web',
    projectTypeKey: 'software',
    leadName: 'Marcus Chen',
  };

  const versions: JiraVersion[] = [
    {
      id: 'v-310',
      name: 'Portal Q4 Refresh',
      released: false,
      archived: false,
      releaseDate: dateDaysOffset(now, 21),
    },
  ];

  const issues: JiraIssue[] = [
    {
      id: '3001',
      key: 'WEB-41',
      summary: 'Adopt new OAuth 2.1 silent refresh flow in portal SPA',
      statusName: 'To Do',
      statusCategory: 'new',
      priorityName: 'High',
      issueTypeName: 'Story',
      assigneeAccountId: 'acc-sarah',
      assigneeName: 'Sarah Kim',
      reporterName: 'Marcus Chen',
      dueDate: dateDaysOffset(now, 10),
      createdAt: isoDaysAgo(now, 10),
      updatedAt: isoDaysAgo(now, 2),
      resolvedAt: null,
      labels: ['auth', 'frontend'],
      fixVersions: ['Portal Q4 Refresh'],
      links: [
        {
          id: 'lnk-web-1',
          typeName: 'Blocks',
          inwardLabel: 'is blocked by',
          outwardLabel: 'blocks',
          direction: 'inward',
          linkedIssueKey: 'CORE-101',
          linkedIssueSummary: 'Implement OAuth 2.1 refresh token rotation and revocation checks',
          linkedIssueStatus: 'In Progress',
          linkedIssueStatusCategory: 'indeterminate',
          isBlockingRelation: true,
        },
      ],
      browseUrl: '/browse/WEB-41',
    },
    {
      id: '3002',
      key: 'WEB-42',
      summary: 'Update accessible contrast tokens for billing tables',
      statusName: 'Done',
      statusCategory: 'done',
      priorityName: 'Medium',
      issueTypeName: 'Task',
      assigneeAccountId: 'acc-sarah',
      assigneeName: 'Sarah Kim',
      reporterName: 'Sarah Kim',
      dueDate: dateDaysOffset(now, -1),
      createdAt: isoDaysAgo(now, 11),
      updatedAt: isoDaysAgo(now, 1),
      resolvedAt: isoDaysAgo(now, 1),
      labels: ['a11y'],
      fixVersions: ['Portal Q4 Refresh'],
      links: [],
      browseUrl: '/browse/WEB-42',
    },
    {
      id: '3003',
      key: 'WEB-43',
      summary: 'Add empty-state guidance on invoice history page',
      statusName: 'Done',
      statusCategory: 'done',
      priorityName: 'Low',
      issueTypeName: 'Task',
      assigneeAccountId: 'acc-david',
      assigneeName: 'David Park',
      reporterName: 'Marcus Chen',
      dueDate: null,
      createdAt: isoDaysAgo(now, 9),
      updatedAt: isoDaysAgo(now, 2),
      resolvedAt: isoDaysAgo(now, 2),
      labels: ['ux'],
      fixVersions: ['Portal Q4 Refresh'],
      links: [],
      browseUrl: '/browse/WEB-43',
    },
  ];

  const confluenceDocs: ConfluenceDocument[] = [
    {
      id: 'conf-910',
      title: 'Customer Portal Q4 UX & Auth Integration Spec',
      url: '#demo-confluence-conf-910',
      spaceKey: 'PROD',
      spaceName: 'Product Requirements',
      lastUpdated: isoDaysAgo(now, 3),
      excerpt: 'Frontend portal auth sequence depending on CORE-101 refresh endpoint.',
      category: 'requirement',
      decisionStatus: 'resolved',
      linkedIssueKeys: ['WEB-41', 'CORE-101'],
    },
  ];

  return { project, versions, issues, confluenceDocs };
}
