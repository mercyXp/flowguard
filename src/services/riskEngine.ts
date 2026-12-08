import type {
  ConfluenceDocument,
  ConfluenceRef,
  DataSourceMode,
  DeliveryRisk,
  FlowGuardSettings,
  HealthStatus,
  IntegrationStatus,
  JiraIssue,
  JiraProject,
  JiraVersion,
  OverdueBucketItem,
  ProjectAnalysisResult,
  ProjectHealthSummary,
  RecentActivityItem,
  RecommendedAction,
  RiskCategory,
  RiskIssueRef,
  RiskSeverity,
  StatusDistributionItem,
} from '../types/domain.js';
import { DEFAULT_SETTINGS } from '../types/validation.js';

const MS_PER_DAY = 86_400_000;

const SEVERITY_ORDER: Record<RiskSeverity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export function parseValidDate(value: string | null | undefined): Date | null {
  if (!value || typeof value !== 'string') {
    return null;
  }
  // Normalize YYYY-MM-DD as end of that UTC day for fair overdue comparison.
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]) - 1;
    const day = Number(dateOnlyMatch[3]);
    const parsed = new Date(Date.UTC(year, month, day, 23, 59, 59, 999));
    if (
      parsed.getUTCFullYear() === year &&
      parsed.getUTCMonth() === month &&
      parsed.getUTCDate() === day
    ) {
      return parsed;
    }
    return null;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function isIssueCompleted(issue: JiraIssue): boolean {
  if (issue.statusCategory === 'done') {
    return true;
  }
  if (issue.resolvedAt && parseValidDate(issue.resolvedAt) !== null) {
    return true;
  }
  const lower = issue.statusName.trim().toLowerCase();
  return lower === 'done' || lower === 'closed' || lower === 'resolved';
}

export function deduplicateIssues(issues: JiraIssue[]): JiraIssue[] {
  const seen = new Set<string>();
  const unique: JiraIssue[] = [];
  for (const issue of issues) {
    const dedupKey = issue.key || issue.id;
    if (!dedupKey || seen.has(dedupKey)) {
      continue;
    }
    seen.add(dedupKey);
    unique.push(issue);
  }
  return unique;
}

function toIssueRef(issue: JiraIssue): RiskIssueRef {
  return {
    key: issue.key,
    summary: issue.summary,
    statusName: issue.statusName,
    priorityName: issue.priorityName,
    assigneeName: issue.assigneeName,
    dueDate: issue.dueDate,
    browseUrl: issue.browseUrl,
  };
}

function findMatchingConfluenceRefs(
  issueKeys: string[],
  docs: ConfluenceDocument[],
): ConfluenceRef[] {
  if (issueKeys.length === 0 || docs.length === 0) {
    return [];
  }
  const keySet = new Set(issueKeys.map((k) => k.toUpperCase()));
  return docs
    .filter((doc) => doc.linkedIssueKeys.some((k) => keySet.has(k.toUpperCase())))
    .map((doc) => ({
      id: doc.id,
      title: doc.title,
      url: doc.url,
      category: doc.category,
      lastUpdated: doc.lastUpdated,
    }));
}

function matchesAnyToken(value: string | null | undefined, configured: string[]): boolean {
  if (!value) {
    return false;
  }
  const normalized = value.trim().toLowerCase();
  return configured.some((token) => token.trim().toLowerCase() === normalized);
}

function daysBetween(earlier: Date, later: Date): number {
  return Math.floor((later.getTime() - earlier.getTime()) / MS_PER_DAY);
}

export interface RiskEngineInput {
  project: JiraProject;
  versions: JiraVersion[];
  issues: JiraIssue[];
  confluenceDocs: ConfluenceDocument[];
  settings?: FlowGuardSettings;
  dataSource: DataSourceMode;
  integrationStatus: IntegrationStatus;
  warnings?: string[];
  now?: Date;
}

export function evaluateProjectRisks(input: RiskEngineInput): ProjectAnalysisResult {
  const settings = input.settings ?? DEFAULT_SETTINGS;
  const now = input.now ?? new Date();
  const detectedAt = now.toISOString();
  const issues = deduplicateIssues(input.issues);
  const docs = input.confluenceDocs;
  const versions = input.versions;

  const risks: DeliveryRisk[] = [];
  const overdueDaysList: number[] = [];
  const blockedIssueKeys = new Set<string>();
  const overdueIssueKeys = new Set<string>();
  const highPriorityUnresolvedKeys = new Set<string>();
  const unassignedCriticalKeys = new Set<string>();

  for (const issue of issues) {
    const completed = isIssueCompleted(issue);
    if (completed) {
      continue;
    }

    const isHighPriority = matchesAnyToken(issue.priorityName, settings.highPriorityNames);
    const isTopCriticalPriority = matchesAnyToken(issue.priorityName, ['Highest', 'Critical', 'Blocker']);
    const isUnassigned = !issue.assigneeAccountId && !issue.assigneeName;
    const confluenceRefs = findMatchingConfluenceRefs([issue.key], docs);

    if (isHighPriority) {
      highPriorityUnresolvedKeys.add(issue.key);
    }

    // Rule A: Overdue work
    const dueDate = parseValidDate(issue.dueDate);
    let daysOverdue = 0;
    if (dueDate && now.getTime() > dueDate.getTime()) {
      daysOverdue = Math.max(1, Math.ceil((now.getTime() - dueDate.getTime()) / MS_PER_DAY));
      overdueIssueKeys.add(issue.key);
      overdueDaysList.push(daysOverdue);

      const severity: RiskSeverity =
        isHighPriority || daysOverdue >= 7
          ? 'critical'
          : daysOverdue >= 3
            ? 'high'
            : 'medium';

      const id = `overdue-${issue.key}`;
      risks.push({
        id,
        title: `${issue.key} is ${daysOverdue} day(s) overdue`,
        category: 'overdue_work',
        severity,
        projectKey: input.project.key,
        status: 'open',
        description: `${issue.summary} (Due ${issue.dueDate}, Status: ${issue.statusName}).`,
        whyDetected: `Issue ${issue.key} is unresolved (status "${issue.statusName}") and its due date (${issue.dueDate}) passed ${daysOverdue} day(s) ago${issue.priorityName ? ` with priority "${issue.priorityName}"` : ''}.`,
        evidence: [
          `Due date: ${issue.dueDate} (${daysOverdue} day(s) past due)`,
          `Current status: ${issue.statusName}`,
          `Priority: ${issue.priorityName ?? 'Not set'}`,
          `Assignee: ${issue.assigneeName ?? 'Unassigned'}`,
        ],
        affectedIssues: [toIssueRef(issue)],
        confluenceRefs,
        suggestedAction: isUnassigned
          ? `Assign an owner to ${issue.key} and revise its due date or scope.`
          : `Review ${issue.key} with ${issue.assigneeName} to unblock completion or re-baseline the target date.`,
        followUpDraft: {
          projectKey: input.project.key,
          summary: `Follow up on overdue issue ${issue.key}: ${issue.summary.slice(0, 120)}`,
          description: `FlowGuard detected that ${issue.key} is ${daysOverdue} day(s) overdue (due ${issue.dueDate}, status: ${issue.statusName}, priority: ${issue.priorityName ?? 'Unknown'}).\n\nRequested next step: Confirm remaining work, unblock any dependencies, and update the target date.`,
          issueTypeName: 'Task',
          sourceRiskId: id,
        },
        detectedAt,
        scoreDeduction: severity === 'critical' ? 15 : severity === 'high' ? 8 : 4,
        scoreRule: 'Rule A (Overdue Work): Unresolved issue past due date.',
      });
    }

    // Rule B: Blocked work (explicit blocked status OR unresolved inward blocking link)
    const hasBlockedStatus = matchesAnyToken(issue.statusName, settings.blockedStatusNames);
    const activeInwardBlockers = issue.links.filter(
      (link) =>
        link.isBlockingRelation &&
        link.direction === 'inward' &&
        link.linkedIssueStatusCategory !== 'done',
    );

    if (hasBlockedStatus || activeInwardBlockers.length > 0) {
      blockedIssueKeys.add(issue.key);
      const severity: RiskSeverity = isHighPriority || daysOverdue > 0 ? 'critical' : 'high';
      const blockerKeys = activeInwardBlockers.map((b) => b.linkedIssueKey);
      const whyReasons: string[] = [];
      if (hasBlockedStatus) {
        whyReasons.push(`status is "${issue.statusName}"`);
      }
      if (activeInwardBlockers.length > 0) {
        whyReasons.push(
          `blocked by unresolved issue(s): ${activeInwardBlockers
            .map((b) => `${b.linkedIssueKey} (${b.linkedIssueStatus ?? 'unresolved'})`)
            .join(', ')}`,
        );
      }

      const id = `blocked-${issue.key}`;
      const relatedKeys = Array.from(new Set([issue.key, ...blockerKeys]));
      risks.push({
        id,
        title: `${issue.key} is blocked`,
        category: 'blocked_work',
        severity,
        projectKey: input.project.key,
        status: 'open',
        description: `${issue.summary}${blockerKeys.length > 0 ? ` — waiting on ${blockerKeys.join(', ')}` : ''}.`,
        whyDetected: `Issue ${issue.key} is unresolved and ${whyReasons.join(' and ')}.`,
        evidence: [
          `Status: ${issue.statusName}`,
          ...(activeInwardBlockers.length > 0
            ? activeInwardBlockers.map(
                (b) =>
                  `Blocking link (${b.typeName}): ${b.linkedIssueKey} — ${b.linkedIssueSummary} [${b.linkedIssueStatus ?? 'Status unknown'}]`,
              )
            : ['Matched configured blocked status label']),
        ],
        affectedIssues: [toIssueRef(issue)],
        confluenceRefs: findMatchingConfluenceRefs(relatedKeys, docs),
        suggestedAction:
          blockerKeys.length > 0
            ? `Prioritize resolving upstream blocker ${blockerKeys[0]} or decouple ${issue.key}.`
            : `Identify the external impediment blocking ${issue.key} and assign an unblocking action.`,
        followUpDraft: {
          projectKey: input.project.key,
          summary: `Unblock ${issue.key}: resolve impediment${blockerKeys.length ? ` (${blockerKeys.join(', ')})` : ''}`,
          description: `FlowGuard flagged ${issue.key} as blocked (${whyReasons.join('; ')}).\n\nRequested next step: Coordinate with owners to clear the blocker and resume delivery.`,
          issueTypeName: 'Task',
          sourceRiskId: id,
        },
        detectedAt,
        scoreDeduction: severity === 'critical' ? 15 : 8,
        scoreRule: 'Rule B (Blocked Work): Explicit blocked status or unresolved inward blocking dependency.',
      });
    }

    // Rule C: Aging unresolved work (> configurable threshold)
    const createdDate = parseValidDate(issue.createdAt);
    if (createdDate) {
      const ageDays = daysBetween(createdDate, now);
      if (ageDays > settings.agingThresholdDays) {
        const severity: RiskSeverity =
          ageDays >= settings.agingThresholdDays * 2 || isHighPriority ? 'high' : 'medium';
        const id = `aging-${issue.key}`;
        risks.push({
          id,
          title: `${issue.key} open for ${ageDays} days`,
          category: 'aging_work',
          severity,
          projectKey: input.project.key,
          status: 'open',
          description: `${issue.summary} has remained unresolved beyond the ${settings.agingThresholdDays}-day threshold.`,
          whyDetected: `Created ${ageDays} day(s) ago (${issue.createdAt.slice(0, 10)}), exceeding the configured ${settings.agingThresholdDays}-day aging threshold while still in "${issue.statusName}".`,
          evidence: [
            `Age: ${ageDays} days (threshold: ${settings.agingThresholdDays} days)`,
            `Last updated: ${issue.updatedAt.slice(0, 10)}`,
            `Status: ${issue.statusName}`,
          ],
          affectedIssues: [toIssueRef(issue)],
          confluenceRefs,
          suggestedAction: `Triage ${issue.key} to confirm it is still valid, break down scope, or schedule for completion.`,
          followUpDraft: {
            projectKey: input.project.key,
            summary: `Triage aging issue ${issue.key} (${ageDays} days open)`,
            description: `${issue.key} has been open for ${ageDays} days (threshold: ${settings.agingThresholdDays} days) in status "${issue.statusName}".\n\nRequested next step: Re-verify priority, split scope if needed, or close if obsolete.`,
            issueTypeName: 'Task',
            sourceRiskId: id,
          },
          detectedAt,
          scoreDeduction: severity === 'high' ? 8 : 4,
          scoreRule: `Rule C (Aging Work): Open longer than ${settings.agingThresholdDays} days.`,
        });
      }
    }

    // Rule D: High-priority unresolved work
    if (isHighPriority) {
      const severity: RiskSeverity = isTopCriticalPriority && (isUnassigned || daysOverdue > 0)
        ? 'critical'
        : isTopCriticalPriority
          ? 'high'
          : 'medium';
      const id = `priority-${issue.key}`;
      risks.push({
        id,
        title: `Unresolved ${issue.priorityName} issue: ${issue.key}`,
        category: 'high_priority_unresolved',
        severity,
        projectKey: input.project.key,
        status: 'open',
        description: `${issue.summary} remains in "${issue.statusName}".`,
        whyDetected: `Issue ${issue.key} carries priority "${issue.priorityName}" (configured high-priority list) and is still unresolved.`,
        evidence: [
          `Priority: ${issue.priorityName}`,
          `Status: ${issue.statusName}`,
          `Assignee: ${issue.assigneeName ?? 'Unassigned'}`,
          `Due date: ${issue.dueDate ?? 'Not set'}`,
        ],
        affectedIssues: [toIssueRef(issue)],
        confluenceRefs,
        suggestedAction: `Confirm ${issue.key} is actively progressing and has no hidden blockers.`,
        followUpDraft: {
          projectKey: input.project.key,
          summary: `Verify delivery plan for ${issue.priorityName} issue ${issue.key}`,
          description: `${issue.key} (${issue.priorityName}) is still unresolved in "${issue.statusName}".\n\nRequested next step: Confirm delivery owner, timeline, and acceptance readiness.`,
          issueTypeName: 'Task',
          sourceRiskId: id,
        },
        detectedAt,
        scoreDeduction: severity === 'critical' ? 15 : severity === 'high' ? 8 : 4,
        scoreRule: 'Rule D (High-Priority Unresolved): Matches configured high-priority names and is not Done.',
      });
    }

    // Rule E: Unassigned critical / high-priority work
    if (isHighPriority && isUnassigned) {
      unassignedCriticalKeys.add(issue.key);
      const severity: RiskSeverity = isTopCriticalPriority ? 'critical' : 'high';
      const id = `unassigned-${issue.key}`;
      risks.push({
        id,
        title: `Unassigned ${issue.priorityName} work: ${issue.key}`,
        category: 'unassigned_critical',
        severity,
        projectKey: input.project.key,
        status: 'open',
        description: `${issue.summary} has no owner assigned.`,
        whyDetected: `Issue ${issue.key} is high-priority ("${issue.priorityName}") and unresolved, but the Jira assignee field is empty.`,
        evidence: [
          `Priority: ${issue.priorityName}`,
          `Assignee: Unassigned`,
          `Status: ${issue.statusName}`,
        ],
        affectedIssues: [toIssueRef(issue)],
        confluenceRefs,
        suggestedAction: `Assign an engineering owner to ${issue.key} immediately.`,
        followUpDraft: {
          projectKey: input.project.key,
          summary: `Assign owner for unassigned ${issue.priorityName} issue ${issue.key}`,
          description: `FlowGuard detected that ${issue.key} ("${issue.summary}") is ${issue.priorityName} priority with no assignee.\n\nRequested next step: Assign an owner and confirm target delivery date.`,
          issueTypeName: 'Task',
          sourceRiskId: id,
        },
        detectedAt,
        scoreDeduction: severity === 'critical' ? 15 : 8,
        scoreRule: 'Rule E (Unassigned Critical Work): High-priority unresolved issue with no assignee.',
      });
    }

    // Rule F: Dependency risk (outward blocking links where downstream target is unresolved)
    const outwardBlocking = issue.links.filter(
      (link) =>
        link.isBlockingRelation &&
        link.direction === 'outward' &&
        link.linkedIssueStatusCategory !== 'done',
    );
    if (outwardBlocking.length > 0) {
      const targetKeys = outwardBlocking.map((l) => l.linkedIssueKey);
      const severity: RiskSeverity =
        daysOverdue > 0 || hasBlockedStatus || isHighPriority ? 'high' : 'medium';
      const id = `dependency-${issue.key}`;
      risks.push({
        id,
        title: `${issue.key} blocks downstream delivery (${targetKeys.join(', ')})`,
        category: 'dependency_risk',
        severity,
        projectKey: input.project.key,
        status: 'open',
        description: `${issue.key} is an unresolved upstream dependency blocking ${targetKeys.join(', ')}.`,
        whyDetected: `Jira issue links show ${issue.key} (${issue.statusName}) has ${outwardBlocking.length} active blocking link(s) to unresolved work: ${outwardBlocking.map((l) => `${l.linkedIssueKey} [${l.linkedIssueStatus ?? 'unresolved'}]`).join(', ')}.`,
        evidence: outwardBlocking.map(
          (l) =>
            `${issue.key} ${l.outwardLabel} ${l.linkedIssueKey} (${l.linkedIssueSummary}) — target status: ${l.linkedIssueStatus ?? 'Unknown'}`,
        ),
        affectedIssues: [toIssueRef(issue)],
        confluenceRefs: findMatchingConfluenceRefs([issue.key, ...targetKeys], docs),
        suggestedAction: `Prioritize ${issue.key} to unblock ${targetKeys.join(', ')}.`,
        followUpDraft: {
          projectKey: input.project.key,
          summary: `Track dependency clearance for ${issue.key} -> ${targetKeys.join(', ')}`,
          description: `${issue.key} is currently blocking ${targetKeys.join(', ')}.\n\nRequested next step: Confirm completion criteria for ${issue.key} and notify downstream owners.`,
          issueTypeName: 'Task',
          sourceRiskId: id,
        },
        detectedAt,
        scoreDeduction: severity === 'high' ? 8 : 4,
        scoreRule: 'Rule F (Dependency Risk): Unresolved issue with active blocking link to unresolved downstream work.',
      });
    }
  }

  // Rule G: Release deadline risk (only when real Jira versions with releaseDate exist)
  const openIssues = issues.filter((i) => !isIssueCompleted(i));
  for (const version of versions) {
    if (version.released || version.archived) {
      continue;
    }
    const releaseDate = parseValidDate(version.releaseDate);
    if (!releaseDate) {
      continue;
    }

    const daysUntilRelease = Math.ceil((releaseDate.getTime() - now.getTime()) / MS_PER_DAY);
    if (daysUntilRelease > settings.releaseWarningDays) {
      continue;
    }

    const versionOpenIssues = openIssues.filter((i) =>
      i.fixVersions.some((fv) => fv.toLowerCase() === version.name.toLowerCase()),
    );
    const scopedOpenIssues = versionOpenIssues.length > 0 ? versionOpenIssues : openIssues;
    if (scopedOpenIssues.length === 0) {
      continue;
    }

    const releaseOverdue = daysUntilRelease < 0;
    const hasCriticalSignals = scopedOpenIssues.some(
      (i) => blockedIssueKeys.has(i.key) || overdueIssueKeys.has(i.key),
    );
    const severity: RiskSeverity =
      releaseOverdue || (daysUntilRelease <= 7 && hasCriticalSignals)
        ? 'critical'
        : 'high';

    const id = `release-${version.id || version.name}`;
    const affectedRefs = scopedOpenIssues.slice(0, 8).map(toIssueRef);
    const releaseRefs = findMatchingConfluenceRefs(
      scopedOpenIssues.map((i) => i.key),
      docs,
    );

    risks.push({
      id,
      title: releaseOverdue
        ? `Release "${version.name}" is ${Math.abs(daysUntilRelease)} day(s) past target date`
        : `Release "${version.name}" due in ${daysUntilRelease} day(s) with ${scopedOpenIssues.length} open issue(s)`,
      category: 'release_deadline_risk',
      severity,
      projectKey: input.project.key,
      status: 'open',
      description: `${scopedOpenIssues.length} unresolved issue(s) remain ahead of release "${version.name}" (${version.releaseDate}).`,
      whyDetected:
        versionOpenIssues.length > 0
          ? `Jira version "${version.name}" has target release date ${version.releaseDate} and ${versionOpenIssues.length} unresolved fixVersion issue(s).`
          : `Jira version "${version.name}" has target release date ${version.releaseDate}, and ${openIssues.length} project issue(s) remain open (none explicitly tagged with fixVersion).`,
      evidence: [
        `Version: ${version.name}`,
        `Target release date: ${version.releaseDate} (${releaseOverdue ? `${Math.abs(daysUntilRelease)}d past` : `${daysUntilRelease}d remaining`})`,
        `Open issues impacted: ${scopedOpenIssues.map((i) => i.key).slice(0, 8).join(', ')}`,
      ],
      affectedIssues: affectedRefs,
      confluenceRefs: releaseRefs,
      suggestedAction: `Hold a release readiness review for "${version.name}" to descope non-critical items or clear blockers.`,
      followUpDraft: {
        projectKey: input.project.key,
        summary: `Release readiness check for ${version.name} (${version.releaseDate})`,
        description: `FlowGuard detected ${scopedOpenIssues.length} unresolved issue(s) for upcoming release "${version.name}" (target ${version.releaseDate}).\n\nOpen keys: ${scopedOpenIssues.map((i) => i.key).slice(0, 10).join(', ')}`,
        issueTypeName: 'Task',
        sourceRiskId: id,
      },
      detectedAt,
      scoreDeduction: severity === 'critical' ? 15 : 8,
      scoreRule: `Rule G (Release Deadline Risk): Unreleased version within ${settings.releaseWarningDays}-day window with open issues.`,
    });
  }

  // Rule H: Unresolved decisions from Confluence (strictly confirmed unresolved markers only)
  for (const doc of docs) {
    if (doc.decisionStatus !== 'unresolved') {
      continue;
    }

    const linkedOpenIssues = openIssues.filter((issue) =>
      doc.linkedIssueKeys.includes(issue.key),
    );
    const severity: RiskSeverity = linkedOpenIssues.length > 0 ? 'high' : 'medium';
    const id = `decision-${doc.id}`;

    risks.push({
      id,
      title: `Unresolved decision in "${doc.title}"`,
      category: 'unresolved_decision',
      severity,
      projectKey: input.project.key,
      status: 'open',
      description: doc.excerpt,
      whyDetected:
        doc.decisionEvidence ??
        'Confluence page contains an explicit open/pending decision marker.',
      evidence: [
        `Confluence page: ${doc.title}`,
        `Evidence: ${doc.decisionEvidence ?? 'Explicit pending decision status'}`,
        ...(doc.linkedIssueKeys.length > 0
          ? [`Referenced Jira issues: ${doc.linkedIssueKeys.join(', ')}`]
          : ['No explicit Jira issue key referenced in excerpt']),
      ],
      affectedIssues: linkedOpenIssues.map(toIssueRef),
      confluenceRefs: [
        {
          id: doc.id,
          title: doc.title,
          url: doc.url,
          category: doc.category,
          lastUpdated: doc.lastUpdated,
        },
      ],
      suggestedAction: `Schedule decision sign-off on "${doc.title}" and record the outcome in Confluence.`,
      followUpDraft: {
        projectKey: input.project.key,
        summary: `Resolve open decision: ${doc.title.slice(0, 120)}`,
        description: `FlowGuard detected an unresolved decision in Confluence page "${doc.title}".\n\nEvidence: ${doc.decisionEvidence ?? 'Open decision status'}\nRelated Jira keys: ${doc.linkedIssueKeys.join(', ') || 'None detected'}`,
        issueTypeName: 'Task',
        sourceRiskId: id,
      },
      detectedAt,
      scoreDeduction: severity === 'high' ? 8 : 4,
      scoreRule: 'Rule H (Unresolved Decision): Confirmed open/pending decision marker in accessible Confluence page.',
    });
  }

  // Sort risks by severity then category then title
  risks.sort((a, b) => {
    const sevDiff = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (sevDiff !== 0) return sevDiff;
    return a.id.localeCompare(b.id);
  });

  // Calculate reproducible, transparent project health
  const health = buildHealthSummary({
    issues,
    risks,
    overdueIssueKeys,
    blockedIssueKeys,
    highPriorityUnresolvedKeys,
    unassignedCriticalKeys,
    overdueDaysList,
  });

  const recommendedActions = buildRecommendedActions(risks);
  const recentActivity = buildRecentActivity(issues, docs);

  return {
    dataSource: input.dataSource,
    dataSourceNotice:
      input.dataSource === 'live'
        ? 'Connected to live Jira Cloud data under your Atlassian user permissions.'
        : 'DEMONSTRATION DATA ONLY — Synthetic sample project data for local preview and testing.',
    generatedAt: detectedAt,
    project: input.project,
    versions,
    issues,
    confluenceDocs: docs,
    health,
    risks,
    recommendedActions,
    recentActivity,
    integrationStatus: input.integrationStatus,
    warnings: input.warnings ?? [],
  };
}

function buildHealthSummary(params: {
  issues: JiraIssue[];
  risks: DeliveryRisk[];
  overdueIssueKeys: Set<string>;
  blockedIssueKeys: Set<string>;
  highPriorityUnresolvedKeys: Set<string>;
  unassignedCriticalKeys: Set<string>;
  overdueDaysList: number[];
}): ProjectHealthSummary {
  const totalIssues = params.issues.length;
  const completedIssues = params.issues.filter(isIssueCompleted).length;
  const openIssues = totalIssues - completedIssues;

  const riskCounts = {
    critical: params.risks.filter((r) => r.severity === 'critical').length,
    high: params.risks.filter((r) => r.severity === 'high').length,
    medium: params.risks.filter((r) => r.severity === 'medium').length,
    low: params.risks.filter((r) => r.severity === 'low').length,
    total: params.risks.length,
  };

  // Status distribution
  const statusMap = new Map<string, StatusDistributionItem>();
  for (const issue of params.issues) {
    const existing = statusMap.get(issue.statusName);
    if (existing) {
      existing.count += 1;
    } else {
      statusMap.set(issue.statusName, {
        name: issue.statusName,
        category: issue.statusCategory,
        count: 1,
      });
    }
  }
  const statusDistribution = Array.from(statusMap.values()).sort((a, b) => b.count - a.count);

  const overdueBuckets: OverdueBucketItem[] = [
    { label: '1-3 days', count: params.overdueDaysList.filter((d) => d >= 1 && d <= 3).length },
    { label: '4-7 days', count: params.overdueDaysList.filter((d) => d >= 4 && d <= 7).length },
    { label: '8-14 days', count: params.overdueDaysList.filter((d) => d >= 8 && d <= 14).length },
    { label: '15+ days', count: params.overdueDaysList.filter((d) => d >= 15).length },
  ];

  if (totalIssues === 0) {
    return {
      overallStatus: 'unknown',
      healthScore: null,
      scoreExplanation:
        'No Jira issues were found in this project. Health score is unavailable until issues exist.',
      totalIssues: 0,
      openIssues: 0,
      completedIssues: 0,
      overdueIssues: 0,
      blockedIssues: 0,
      highPriorityUnresolvedIssues: 0,
      unassignedCriticalIssues: 0,
      completionRatePercent: null,
      riskCounts,
      statusDistribution,
      overdueBuckets,
      historicalTrendAvailable: false,
      historicalTrendNote:
        'Historical time-series snapshots are not available from a single Jira query; FlowGuard shows current overdue age buckets instead of fabricating trends.',
    };
  }

  const critDed = Math.min(45, riskCounts.critical * 15);
  const highDed = Math.min(32, riskCounts.high * 8);
  const medDed = Math.min(16, riskCounts.medium * 4);
  const lowDed = Math.min(7, riskCounts.low * 2);
  const healthScore = Math.max(0, 100 - critDed - highDed - medDed - lowDed);

  let overallStatus: HealthStatus = 'healthy';
  if (healthScore < 50 || riskCounts.critical >= 3) {
    overallStatus = 'critical';
  } else if (healthScore < 80 || riskCounts.critical > 0 || riskCounts.high >= 2) {
    overallStatus = 'at_risk';
  }

  const scoreExplanation =
    `Starts at 100 and subtracts capped rule-based deductions: ` +
    `${riskCounts.critical} critical (-${critDed}, max 45), ` +
    `${riskCounts.high} high (-${highDed}, max 32), ` +
    `${riskCounts.medium} medium (-${medDed}, max 16), ` +
    `${riskCounts.low} low (-${lowDed}, max 7) = ${healthScore}/100. ` +
    `This is a deterministic checklist indicator, not a probabilistic AI prediction.`;

  const completionRatePercent = Math.round((completedIssues / totalIssues) * 100);

  return {
    overallStatus,
    healthScore,
    scoreExplanation,
    totalIssues,
    openIssues,
    completedIssues,
    overdueIssues: params.overdueIssueKeys.size,
    blockedIssues: params.blockedIssueKeys.size,
    highPriorityUnresolvedIssues: params.highPriorityUnresolvedKeys.size,
    unassignedCriticalIssues: params.unassignedCriticalKeys.size,
    completionRatePercent,
    riskCounts,
    statusDistribution,
    overdueBuckets,
    historicalTrendAvailable: false,
    historicalTrendNote:
      'Historical daily snapshots are not stored by Jira search; showing current overdue age distribution.',
  };
}

function buildRecommendedActions(risks: DeliveryRisk[]): RecommendedAction[] {
  const seenKeys = new Set<string>();
  const actions: RecommendedAction[] = [];
  const priorityCategories: RiskCategory[] = [
    'unassigned_critical',
    'blocked_work',
    'overdue_work',
    'release_deadline_risk',
    'unresolved_decision',
    'dependency_risk',
    'aging_work',
    'high_priority_unresolved',
  ];

  const sorted = [...risks].sort((a, b) => {
    const sevDiff = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (sevDiff !== 0) return sevDiff;
    return priorityCategories.indexOf(a.category) - priorityCategories.indexOf(b.category);
  });

  for (const risk of sorted) {
    if (actions.length >= 6) break;
    const dedupToken = `${risk.category}:${risk.affectedIssues.map((i) => i.key).join(',') || risk.id}`;
    if (seenKeys.has(dedupToken)) continue;
    seenKeys.add(dedupToken);

    actions.push({
      id: `act-${risk.id}`,
      title: risk.suggestedAction,
      rationale: risk.whyDetected,
      severity: risk.severity,
      category: risk.category,
      evidenceSummary: risk.evidence[0] ?? risk.description,
      affectedIssueKeys: risk.affectedIssues.map((i) => i.key),
      followUpDraft: risk.followUpDraft,
    });
  }

  return actions;
}

function buildRecentActivity(
  issues: JiraIssue[],
  docs: ConfluenceDocument[],
): RecentActivityItem[] {
  const items: RecentActivityItem[] = [];

  for (const issue of issues) {
    if (!parseValidDate(issue.updatedAt)) continue;
    items.push({
      id: `jira-${issue.key}`,
      source: 'jira',
      title: `${issue.key}: ${issue.summary}`,
      subtitle: `${issue.statusName} • ${issue.assigneeName ?? 'Unassigned'}`,
      timestamp: issue.updatedAt,
      url: issue.browseUrl,
    });
  }

  for (const doc of docs) {
    if (!doc.lastUpdated || !parseValidDate(doc.lastUpdated)) continue;
    items.push({
      id: `conf-${doc.id}`,
      source: 'confluence',
      title: doc.title,
      subtitle: `Confluence (${doc.spaceKey || 'Page'})`,
      timestamp: doc.lastUpdated,
      url: doc.url,
    });
  }

  items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  return items.slice(0, 10);
}
