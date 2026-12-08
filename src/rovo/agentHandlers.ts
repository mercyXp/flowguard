import type { CreateFollowUpTaskResult } from '../types/domain.js';
import { isValidProjectKey, normalizeProjectKey } from '../types/validation.js';
import { ConfluenceService } from '../services/confluenceService.js';
import { JiraService } from '../services/jiraService.js';
import { evaluateProjectRisks } from '../services/riskEngine.js';
import { settingsStore } from '../services/storageService.js';

export interface RovoActionDependencies {
  jiraService?: JiraService;
  confluenceService?: ConfluenceService;
}

export async function handleRovoGetProjectHealth(
  payload: Record<string, unknown>,
  deps: RovoActionDependencies = {},
) {
  const projectKey = normalizeProjectKey(payload.projectKey);
  if (!isValidProjectKey(projectKey)) {
    return { error: 'Please provide a valid Jira project key (for example, PROJ).' };
  }

  const jira = deps.jiraService ?? new JiraService();
  const confluence = deps.confluenceService ?? new ConfluenceService();
  const { settings } = await settingsStore.getSettings();

  const [project, versions, issues] = await Promise.all([
    jira.getProjectByKey(projectKey),
    jira.getProjectVersions(projectKey),
    jira.searchProjectIssues(projectKey, settings.maxIssuesToAnalyze),
  ]);

  const confResult = await confluence.searchProjectContext({
    projectKey: project.key,
    projectName: project.name,
    limit: 15,
  });

  const analysis = evaluateProjectRisks({
    project,
    versions,
    issues,
    confluenceDocs: confResult.docs,
    settings,
    dataSource: 'live',
    integrationStatus: {
      jira: { connected: true, message: 'Connected to Jira Cloud.' },
      confluence: {
        connected: confResult.connected,
        accessibleDocsCount: confResult.docs.length,
        message: confResult.message,
      },
      rovo: { configured: true, agentKey: 'flowguard-delivery-agent', note: 'Active in Forge.' },
    },
  });

  return {
    project: analysis.project,
    health: analysis.health,
    topRecommendedActions: analysis.recommendedActions.slice(0, 3),
    confluenceStatus: confResult.message,
  };
}

export async function handleRovoGetDeliveryRisks(
  payload: Record<string, unknown>,
  deps: RovoActionDependencies = {},
) {
  const projectKey = normalizeProjectKey(payload.projectKey);
  if (!isValidProjectKey(projectKey)) {
    return { error: 'Please provide a valid Jira project key (for example, PROJ).' };
  }

  const severityFilter =
    typeof payload.severity === 'string' ? payload.severity.trim().toLowerCase() : '';

  const jira = deps.jiraService ?? new JiraService();
  const confluence = deps.confluenceService ?? new ConfluenceService();
  const { settings } = await settingsStore.getSettings();

  const [project, versions, issues] = await Promise.all([
    jira.getProjectByKey(projectKey),
    jira.getProjectVersions(projectKey),
    jira.searchProjectIssues(projectKey, settings.maxIssuesToAnalyze),
  ]);

  const confResult = await confluence.searchProjectContext({
    projectKey: project.key,
    projectName: project.name,
    limit: 15,
  });

  const analysis = evaluateProjectRisks({
    project,
    versions,
    issues,
    confluenceDocs: confResult.docs,
    settings,
    dataSource: 'live',
    integrationStatus: {
      jira: { connected: true, message: 'Connected to Jira Cloud.' },
      confluence: {
        connected: confResult.connected,
        accessibleDocsCount: confResult.docs.length,
        message: confResult.message,
      },
      rovo: { configured: true, agentKey: 'flowguard-delivery-agent', note: 'Active in Forge.' },
    },
  });

  const filteredRisks = severityFilter
    ? analysis.risks.filter((r) => r.severity === severityFilter)
    : analysis.risks;

  return {
    projectKey: project.key,
    totalMatchingRisks: filteredRisks.length,
    risks: filteredRisks.slice(0, 12).map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      severity: r.severity,
      whyDetected: r.whyDetected,
      affectedIssues: r.affectedIssues.map((i) => ({ key: i.key, summary: i.summary, status: i.statusName })),
      confluenceRefs: r.confluenceRefs.map((c) => ({ title: c.title, url: c.url })),
      suggestedAction: r.suggestedAction,
    })),
  };
}

export async function handleRovoSearchProjectContext(
  payload: Record<string, unknown>,
  deps: RovoActionDependencies = {},
) {
  const projectKey = normalizeProjectKey(payload.projectKey);
  if (!isValidProjectKey(projectKey)) {
    return { error: 'Please provide a valid Jira project key (for example, PROJ).' };
  }

  const query = typeof payload.query === 'string' ? payload.query : '';
  const confluence = deps.confluenceService ?? new ConfluenceService();
  const result = await confluence.searchProjectContext({
    projectKey,
    query,
    limit: 15,
  });

  return {
    projectKey,
    connected: result.connected,
    message: result.message,
    documents: result.docs.map((d) => ({
      title: d.title,
      url: d.url,
      category: d.category,
      decisionStatus: d.decisionStatus,
      lastUpdated: d.lastUpdated,
      excerpt: d.excerpt,
      linkedIssueKeys: d.linkedIssueKeys,
    })),
  };
}

export async function handleRovoCreateFollowupTask(
  payload: Record<string, unknown>,
  deps: RovoActionDependencies = {},
): Promise<CreateFollowUpTaskResult | { error: string; confirmationRequired: boolean }> {
  if (payload.confirmed !== true) {
    return {
      error:
        'User confirmation is required before FlowGuard can create a Jira issue. Ask the user to confirm the project key, summary, and description, then retry with confirmed=true.',
      confirmationRequired: true,
    };
  }

  const jira = deps.jiraService ?? new JiraService();
  return jira.createFollowUpTask(payload);
}
