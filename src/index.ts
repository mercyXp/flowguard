import Resolver from '@forge/resolver';
import { getDemoProjectBundle, getDemoProjects } from './demo/sampleData.js';
import {
  handleRovoCreateFollowupTask,
  handleRovoGetDeliveryRisks,
  handleRovoGetProjectHealth,
  handleRovoSearchProjectContext,
} from './rovo/agentHandlers.js';
import { generateDeliveryAnswer } from './services/assistantService.js';
import { ConfluenceService } from './services/confluenceService.js';
import { JiraService } from './services/jiraService.js';
import { evaluateProjectRisks } from './services/riskEngine.js';
import { settingsStore } from './services/storageService.js';
import type { DataSourceMode, JiraProject, ProjectAnalysisResult } from './types/domain.js';
import {
  isValidProjectKey,
  normalizeProjectKey,
  validateCreateFollowUpInput,
} from './types/validation.js';

const resolver = new Resolver();
const jiraService = new JiraService();
const confluenceService = new ConfluenceService();

function extractProjectKeyFromContext(reqContext: unknown): string {
  if (!reqContext || typeof reqContext !== 'object') {
    return '';
  }
  const ctx = reqContext as Record<string, unknown>;
  const extension = ctx.extension as Record<string, unknown> | undefined;
  const project = extension?.project as Record<string, unknown> | undefined;
  return normalizeProjectKey(project?.key);
}

async function buildLiveProjectAnalysis(
  projectKey: string,
  confluenceQuery?: string,
): Promise<ProjectAnalysisResult> {
  const { settings } = await settingsStore.getSettings();
  const [project, versions, issues] = await Promise.all([
    jiraService.getProjectByKey(projectKey),
    jiraService.getProjectVersions(projectKey),
    jiraService.searchProjectIssues(projectKey, settings.maxIssuesToAnalyze),
  ]);

  const confResult = await confluenceService.searchProjectContext({
    projectKey: project.key,
    projectName: project.name,
    query: confluenceQuery,
    limit: 20,
  });

  const warnings: string[] = [];
  if (issues.length >= settings.maxIssuesToAnalyze) {
    warnings.push(
      `Analysis capped at the ${settings.maxIssuesToAnalyze} most recently updated issues (configurable in Settings).`,
    );
  }
  if (!confResult.connected) {
    warnings.push(confResult.message);
  }

  return evaluateProjectRisks({
    project,
    versions,
    issues,
    confluenceDocs: confResult.docs,
    settings,
    dataSource: 'live',
    integrationStatus: {
      jira: {
        connected: true,
        message: `Connected to Jira Cloud (${issues.length} issue(s) loaded under user permissions).`,
      },
      confluence: {
        connected: confResult.connected,
        accessibleDocsCount: confResult.docs.length,
        message: confResult.message,
      },
      rovo: {
        configured: true,
        agentKey: 'flowguard-delivery-agent',
        note: 'Rovo agent module declared in manifest.yml; availability in Rovo Chat depends on site Rovo licensing.',
      },
    },
    warnings,
  });
}

async function buildDemoProjectAnalysis(
  projectKey: string,
  confluenceQuery?: string,
): Promise<ProjectAnalysisResult> {
  const { settings } = await settingsStore.getSettings();
  const bundle = getDemoProjectBundle(projectKey || 'CORE');
  const q = (confluenceQuery ?? '').trim().toLowerCase();
  const filteredDocs = q
    ? bundle.confluenceDocs.filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          d.excerpt.toLowerCase().includes(q) ||
          d.linkedIssueKeys.some((k) => k.toLowerCase().includes(q)),
      )
    : bundle.confluenceDocs;

  return evaluateProjectRisks({
    project: bundle.project,
    versions: bundle.versions,
    issues: bundle.issues,
    confluenceDocs: filteredDocs,
    settings,
    dataSource: 'demo',
    integrationStatus: {
      jira: {
        connected: false,
        message: 'Running in Demonstration Mode with synthetic Jira project data.',
      },
      confluence: {
        connected: true,
        accessibleDocsCount: filteredDocs.length,
        message: 'Demonstration Confluence pages loaded for preview.',
      },
      rovo: {
        configured: true,
        agentKey: 'flowguard-delivery-agent',
        note: 'Rovo agent runs inside deployed Atlassian Cloud sites with Rovo enabled.',
      },
    },
    warnings: [
      'Demonstration Mode active: displaying synthetic sample data for CORE/WEB. Switch to Live Jira Data when running inside Jira Cloud.',
    ],
  });
}

resolver.define('getBootstrapData', async (req) => {
  const payload = (req.payload ?? {}) as { mode?: DataSourceMode; projectKey?: string };
  const requestedMode: DataSourceMode = payload.mode === 'demo' ? 'demo' : 'live';
  const contextProjectKey = extractProjectKeyFromContext(req.context);
  const { settings, storageMode } = await settingsStore.getSettings();

  if (requestedMode === 'demo') {
    const projects = getDemoProjects();
    const selectedKey =
      normalizeProjectKey(payload.projectKey) ||
      contextProjectKey ||
      (projects.some((p) => p.key === settings.defaultProjectKey)
        ? settings.defaultProjectKey
        : projects[0]?.key ?? 'CORE');

    const analysis = await buildDemoProjectAnalysis(selectedKey);
    return {
      ok: true,
      mode: 'demo' as const,
      contextProjectKey,
      projects,
      analysis,
      settings,
      storageMode,
    };
  }

  try {
    const projects: JiraProject[] = await jiraService.listAccessibleProjects(100);
    if (projects.length === 0) {
      return {
        ok: true,
        mode: 'live' as const,
        contextProjectKey,
        projects: [],
        analysis: null,
        settings,
        storageMode,
        emptyReason: 'No accessible Jira projects were found for your Atlassian account.',
      };
    }

    const requestedKey = normalizeProjectKey(payload.projectKey);
    const preferredKey =
      (requestedKey && projects.some((p) => p.key === requestedKey) ? requestedKey : '') ||
      (contextProjectKey && projects.some((p) => p.key === contextProjectKey)
        ? contextProjectKey
        : '') ||
      (settings.defaultProjectKey && projects.some((p) => p.key === settings.defaultProjectKey)
        ? settings.defaultProjectKey
        : '') ||
      projects[0]!.key;

    const analysis = await buildLiveProjectAnalysis(preferredKey);
    return {
      ok: true,
      mode: 'live' as const,
      contextProjectKey,
      projects,
      analysis,
      settings,
      storageMode,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to reach Jira Cloud APIs.';
    return {
      ok: false,
      mode: 'live' as const,
      contextProjectKey,
      projects: [],
      analysis: null,
      settings,
      storageMode,
      error: message,
    };
  }
});

resolver.define('analyzeProject', async (req) => {
  const payload = (req.payload ?? {}) as {
    projectKey?: string;
    mode?: DataSourceMode;
    confluenceQuery?: string;
  };
  const mode: DataSourceMode = payload.mode === 'demo' ? 'demo' : 'live';
  const projectKey =
    normalizeProjectKey(payload.projectKey) || extractProjectKeyFromContext(req.context);

  if (mode === 'demo') {
    const analysis = await buildDemoProjectAnalysis(projectKey || 'CORE', payload.confluenceQuery);
    return { ok: true, analysis };
  }

  if (!isValidProjectKey(projectKey)) {
    return { ok: false, error: 'A valid Jira project key is required.' };
  }

  try {
    const analysis = await buildLiveProjectAnalysis(projectKey, payload.confluenceQuery);
    return { ok: true, analysis };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to analyze Jira project.',
    };
  }
});

resolver.define('searchProjectContext', async (req) => {
  const payload = (req.payload ?? {}) as {
    projectKey?: string;
    projectName?: string;
    query?: string;
    mode?: DataSourceMode;
  };
  const mode: DataSourceMode = payload.mode === 'demo' ? 'demo' : 'live';
  const projectKey = normalizeProjectKey(payload.projectKey) || 'CORE';

  if (mode === 'demo') {
    const analysis = await buildDemoProjectAnalysis(projectKey, payload.query);
    return {
      ok: true,
      connected: true,
      docs: analysis.confluenceDocs,
      message: `Found ${analysis.confluenceDocs.length} demonstration Confluence document(s).`,
    };
  }

  const result = await confluenceService.searchProjectContext({
    projectKey,
    projectName: payload.projectName,
    query: payload.query,
    limit: 25,
  });

  return {
    ok: true,
    connected: result.connected,
    docs: result.docs,
    message: result.message,
  };
});

resolver.define('askDeliveryAssistant', async (req) => {
  const payload = (req.payload ?? {}) as {
    projectKey?: string;
    question?: string;
    mode?: DataSourceMode;
  };
  const mode: DataSourceMode = payload.mode === 'demo' ? 'demo' : 'live';
  const projectKey =
    normalizeProjectKey(payload.projectKey) || extractProjectKeyFromContext(req.context);

  try {
    const analysis =
      mode === 'demo'
        ? await buildDemoProjectAnalysis(projectKey || 'CORE')
        : await buildLiveProjectAnalysis(projectKey);

    const response = generateDeliveryAnswer(payload.question ?? '', analysis);
    return { ok: true, response };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : 'Unable to synthesize assistant answer for this project.',
    };
  }
});

resolver.define('createFollowUpTask', async (req) => {
  const payload = (req.payload ?? {}) as Record<string, unknown> & { mode?: DataSourceMode };
  if (payload.mode === 'demo') {
    const validated = validateCreateFollowUpInput(payload);
    if (!validated.valid || !validated.payload) {
      return { ok: false, error: validated.errors.join(' ') };
    }
    const simulatedKey = `${validated.payload.projectKey}-DEMO-${Math.floor(100 + Math.random() * 899)}`;
    return {
      ok: true,
      result: {
        created: true,
        issueKey: simulatedKey,
        browseUrl: `/browse/${simulatedKey}`,
        dataSource: 'demo' as const,
        message: `Simulated follow-up task ${simulatedKey} in Demonstration Mode (no live Jira issue was created).`,
      },
    };
  }

  try {
    const result = await jiraService.createFollowUpTask(payload);
    return { ok: true, result };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to create Jira follow-up task.',
    };
  }
});

resolver.define('getSettings', async () => {
  const result = await settingsStore.getSettings();
  return { ok: true, ...result };
});

resolver.define('saveSettings', async (req) => {
  const result = await settingsStore.saveSettings(req.payload);
  return { ok: result.saved, ...result };
});

export const handler = resolver.getDefinitions();

// Native Forge Rovo agent action exports
export const rovoGetProjectHealth = (payload: Record<string, unknown>) =>
  handleRovoGetProjectHealth(payload, { jiraService, confluenceService });

export const rovoGetDeliveryRisks = (payload: Record<string, unknown>) =>
  handleRovoGetDeliveryRisks(payload, { jiraService, confluenceService });

export const rovoSearchProjectContext = (payload: Record<string, unknown>) =>
  handleRovoSearchProjectContext(payload, { jiraService, confluenceService });

export const rovoCreateFollowupTask = (payload: Record<string, unknown>) =>
  handleRovoCreateFollowupTask(payload, { jiraService, confluenceService });
