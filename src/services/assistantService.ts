import type {
  AssistantCitation,
  AssistantResponse,
  DeliveryRisk,
  ProjectAnalysisResult,
} from '../types/domain.js';
import { sanitizeSearchQuery } from '../types/validation.js';

function uniqueCitations(items: AssistantCitation[]): AssistantCitation[] {
  const seen = new Set<string>();
  const result: AssistantCitation[] = [];
  for (const item of items) {
    const key = `${item.type}:${item.label}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result.slice(0, 12);
}

function collectCitationsForRisks(risks: DeliveryRisk[]): AssistantCitation[] {
  const citations: AssistantCitation[] = [];
  for (const risk of risks) {
    for (const issue of risk.affectedIssues) {
      citations.push({
        type: 'jira_issue',
        label: issue.key,
        title: `${issue.key}: ${issue.summary}`,
        url: issue.browseUrl,
      });
    }
    for (const doc of risk.confluenceRefs) {
      citations.push({
        type: 'confluence_page',
        label: doc.title,
        title: doc.title,
        url: doc.url,
      });
    }
  }
  return uniqueCitations(citations);
}

export function generateDeliveryAnswer(
  rawQuestion: string,
  analysis: ProjectAnalysisResult,
): AssistantResponse {
  const question = sanitizeSearchQuery(rawQuestion, 300) || 'What is putting this project at risk?';
  const qLower = question.toLowerCase();
  const { project, health, risks, confluenceDocs, integrationStatus, versions } = analysis;

  const unknowns: string[] = [];
  if (!integrationStatus.confluence.connected) {
    unknowns.push(
      `Confluence context is currently unavailable (${integrationStatus.confluence.message}), so undocumented risks or decisions cannot be verified.`,
    );
  } else if (confluenceDocs.length === 0) {
    unknowns.push(
      `No accessible Confluence pages matched "${project.key}" or "${project.name}". Technical decisions and release notes are unverified from documentation.`,
    );
  }

  const missingDueDatesCount = analysis.issues.filter(
    (i) => i.statusCategory !== 'done' && !i.dueDate,
  ).length;
  if (missingDueDatesCount > 0) {
    unknowns.push(
      `${missingDueDatesCount} open Jira issue(s) have no due date set, so overdue calculations cannot cover them.`,
    );
  }

  if (versions.filter((v) => !v.released && !v.archived && v.releaseDate).length === 0) {
    unknowns.push(
      'No unreleased Jira version with a target release date was found; release deadline risk could not be evaluated.',
    );
  }

  if (analysis.issues.length === 0) {
    return {
      question,
      answer: `There is not enough Jira data to assess delivery risks for ${project.name} (${project.key}). No issues were returned for this project.`,
      verifiedFacts: [
        `Project ${project.key} (${project.name}) returned 0 accessible Jira issues.`,
      ],
      unknownsOrAssumptions: [
        ...unknowns,
        'Project health score is unavailable until issues exist or become accessible to your account.',
      ],
      recommendedNextSteps: [
        'Confirm you selected the right Jira project and have Browse Projects permission.',
        'Check Settings if a higher issue fetch limit or different project is needed.',
      ],
      citations: [],
      dataSource: analysis.dataSource,
      generatedAt: new Date().toISOString(),
    };
  }

  // Check if user asks about a specific issue key present in the project
  const mentionedIssueKeys = Array.from(
    new Set((question.toUpperCase().match(/\b[A-Z][A-Z0-9_]{1,19}-\d+\b/g) ?? [])),
  );
  if (mentionedIssueKeys.length > 0) {
    const matchedIssues = analysis.issues.filter((i) =>
      mentionedIssueKeys.includes(i.key.toUpperCase()),
    );
    const matchedRisks = risks.filter((r) =>
      r.affectedIssues.some((ai) => mentionedIssueKeys.includes(ai.key.toUpperCase())),
    );
    const matchedDocs = confluenceDocs.filter((d) =>
      d.linkedIssueKeys.some((k) => mentionedIssueKeys.includes(k.toUpperCase())),
    );

    if (matchedIssues.length === 0) {
      return {
        question,
        answer: `I could not find ${mentionedIssueKeys.join(', ')} among the ${analysis.issues.length} analyzed issues in ${project.key}.`,
        verifiedFacts: [
          `Analyzed ${analysis.issues.length} accessible issue(s) in ${project.key}; none matched ${mentionedIssueKeys.join(', ')}.`,
        ],
        unknownsOrAssumptions: [
          'The issue may belong to another project, exceed the configured issue fetch cap, or be restricted by Jira permissions.',
          ...unknowns,
        ],
        recommendedNextSteps: [
          'Verify the issue key or switch to the owning project in the Project Selector.',
        ],
        citations: [],
        dataSource: analysis.dataSource,
        generatedAt: new Date().toISOString(),
      };
    }

    const facts = matchedIssues.map(
      (i) =>
        `${i.key} ("${i.summary}") is ${i.statusName}, priority ${i.priorityName ?? 'unset'}, assigned to ${i.assigneeName ?? 'Unassigned'}, due ${i.dueDate ?? 'not set'}.`,
    );
    matchedRisks.forEach((r) => facts.push(`Risk [${r.severity.toUpperCase()}]: ${r.whyDetected}`));

    const citations = uniqueCitations([
      ...matchedIssues.map((i) => ({
        type: 'jira_issue' as const,
        label: i.key,
        title: `${i.key}: ${i.summary}`,
        url: i.browseUrl,
      })),
      ...matchedDocs.map((d) => ({
        type: 'confluence_page' as const,
        label: d.title,
        title: d.title,
        url: d.url,
      })),
    ]);

    return {
      question,
      answer:
        matchedRisks.length > 0
          ? `${matchedIssues.map((i) => i.key).join(', ')} currently triggers ${matchedRisks.length} FlowGuard delivery risk(s), led by ${matchedRisks[0]?.severity.toUpperCase()} risk "${matchedRisks[0]?.title}".`
          : `${matchedIssues.map((i) => i.key).join(', ')} currently triggers no open FlowGuard risk rules.`,
      verifiedFacts: facts,
      unknownsOrAssumptions: unknowns,
      recommendedNextSteps:
        matchedRisks.length > 0
          ? matchedRisks.slice(0, 3).map((r) => r.suggestedAction)
          : ['No immediate follow-up action required by FlowGuard rules for this issue.'],
      citations,
      dataSource: analysis.dataSource,
      generatedAt: new Date().toISOString(),
    };
  }

  // Topic routing based on intent
  if (/\b(block|blocker|impediment|dependency|dependencies|stuck)\b/.test(qLower)) {
    const blockedRisks = risks.filter(
      (r) => r.category === 'blocked_work' || r.category === 'dependency_risk',
    );
    if (blockedRisks.length === 0) {
      return {
        question,
        answer: `No blocked issues or unresolved blocking dependencies were detected in ${project.key} based on configured blocked statuses and Jira blocking links.`,
        verifiedFacts: [
          `0 issues matched blocked statuses and 0 unresolved blocking issue links were found across ${health.openIssues} open issues.`,
        ],
        unknownsOrAssumptions: [
          'Teams sometimes track blockers only in comments rather than status or issue links; FlowGuard only inspects explicit statuses and blocking link types.',
          ...unknowns,
        ],
        recommendedNextSteps: [
          'Ensure cross-team impediments are recorded with Jira "Blocks" links or a Blocked status.',
        ],
        citations: [],
        dataSource: analysis.dataSource,
        generatedAt: new Date().toISOString(),
      };
    }

    return {
      question,
      answer: `${blockedRisks.length} blocking or dependency risk(s) are slowing ${project.name} (${project.key}). Top blocker: ${blockedRisks[0]?.title}.`,
      verifiedFacts: blockedRisks.slice(0, 5).map((r) => `${r.title}: ${r.whyDetected}`),
      unknownsOrAssumptions: unknowns,
      recommendedNextSteps: blockedRisks.slice(0, 4).map((r) => r.suggestedAction),
      citations: collectCitationsForRisks(blockedRisks.slice(0, 5)),
      dataSource: analysis.dataSource,
      generatedAt: new Date().toISOString(),
    };
  }

  if (/\b(overdue|late|past due|missed deadline)\b/.test(qLower)) {
    const overdueRisks = risks.filter((r) => r.category === 'overdue_work');
    if (overdueRisks.length === 0) {
      return {
        question,
        answer: `No unresolved issues with past due dates were found in ${project.key}.`,
        verifiedFacts: [`0 of ${health.openIssues} open issues have a due date in the past.`],
        unknownsOrAssumptions: unknowns,
        recommendedNextSteps: [
          missingDueDatesCount > 0
            ? `Add due dates to the ${missingDueDatesCount} open issue(s) missing target dates so schedule risk stays visible.`
            : 'Keep target dates updated as sprint scope changes.',
        ],
        citations: [],
        dataSource: analysis.dataSource,
        generatedAt: new Date().toISOString(),
      };
    }

    return {
      question,
      answer: `${overdueRisks.length} open issue(s) in ${project.key} are past their due dates. Most urgent: ${overdueRisks[0]?.title}.`,
      verifiedFacts: overdueRisks.slice(0, 5).map((r) => `${r.title} — ${r.whyDetected}`),
      unknownsOrAssumptions: unknowns,
      recommendedNextSteps: overdueRisks.slice(0, 4).map((r) => r.suggestedAction),
      citations: collectCitationsForRisks(overdueRisks.slice(0, 5)),
      dataSource: analysis.dataSource,
      generatedAt: new Date().toISOString(),
    };
  }

  if (/\b(decision|confluence|document|docs|release|adr|requirement)\b/.test(qLower)) {
    const decisionAndReleaseRisks = risks.filter(
      (r) => r.category === 'unresolved_decision' || r.category === 'release_deadline_risk',
    );
    const unresolvedDocs = confluenceDocs.filter((d) => d.decisionStatus === 'unresolved');
    const releaseDocs = confluenceDocs.filter((d) => d.category === 'release_plan');

    const facts: string[] = [];
    decisionAndReleaseRisks.forEach((r) => facts.push(`${r.title}: ${r.whyDetected}`));
    if (facts.length === 0 && confluenceDocs.length > 0) {
      facts.push(
        `Found ${confluenceDocs.length} accessible Confluence page(s), with 0 confirmed unresolved decision markers.`,
      );
    }

    const citations = uniqueCitations([
      ...collectCitationsForRisks(decisionAndReleaseRisks),
      ...confluenceDocs.slice(0, 6).map((d) => ({
        type: 'confluence_page' as const,
        label: d.title,
        title: d.title,
        url: d.url,
      })),
    ]);

    return {
      question,
      answer:
        decisionAndReleaseRisks.length > 0
          ? `Found ${unresolvedDocs.length} unresolved Confluence decision(s) and ${decisionAndReleaseRisks.filter((r) => r.category === 'release_deadline_risk').length} release deadline risk(s) affecting ${project.key}.`
          : `No confirmed unresolved decisions or imminent release deadline risks were flagged for ${project.key}${releaseDocs.length > 0 ? `, though ${releaseDocs.length} release document(s) are linked for reference` : ''}.`,
      verifiedFacts:
        facts.length > 0
          ? facts
          : ['No open release version deadlines or confirmed unresolved Confluence decisions detected.'],
      unknownsOrAssumptions: unknowns,
      recommendedNextSteps:
        decisionAndReleaseRisks.length > 0
          ? decisionAndReleaseRisks.slice(0, 4).map((r) => r.suggestedAction)
          : ['Review linked Confluence pages in Project Context to verify latest sign-off status.'],
      citations,
      dataSource: analysis.dataSource,
      generatedAt: new Date().toISOString(),
    };
  }

  // General risk summary / "What should we resolve first?" / "What should the team do today?"
  const topRisks = risks.slice(0, 5);
  if (topRisks.length === 0) {
    return {
      question,
      answer: `${project.name} (${project.key}) currently has 0 detected delivery risks across ${health.totalIssues} analyzed issues (Health Score: ${health.healthScore ?? 'N/A'}/100).`,
      verifiedFacts: [
        `${health.completedIssues} completed and ${health.openIssues} open issues analyzed.`,
        `0 overdue, 0 blocked, and 0 unassigned high-priority issues detected.`,
      ],
      unknownsOrAssumptions: unknowns,
      recommendedNextSteps: ['Continue normal sprint tracking and refresh before release milestones.'],
      citations: [],
      dataSource: analysis.dataSource,
      generatedAt: new Date().toISOString(),
    };
  }

  return {
    question,
    answer: `${project.name} (${project.key}) has ${health.riskCounts.total} active delivery risk(s) (${health.riskCounts.critical} critical, ${health.riskCounts.high} high) with a deterministic health score of ${health.healthScore}/100. Start with ${topRisks[0]?.title}.`,
    verifiedFacts: [
      `Open work: ${health.openIssues}/${health.totalIssues} issues open (${health.overdueIssues} overdue, ${health.blockedIssues} blocked, ${health.unassignedCriticalIssues} unassigned high-priority).`,
      ...topRisks.map((r) => `[${r.severity.toUpperCase()}] ${r.title} — ${r.whyDetected}`),
    ],
    unknownsOrAssumptions: unknowns,
    recommendedNextSteps: analysis.recommendedActions
      .slice(0, 4)
      .map((a) => `${a.title} (${a.evidenceSummary})`),
    citations: collectCitationsForRisks(topRisks),
    dataSource: analysis.dataSource,
    generatedAt: new Date().toISOString(),
  };
}
