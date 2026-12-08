import type {
  AssistantResponse,
  BootstrapResponse,
  ConfluenceDocument,
  CreateFollowUpTaskResult,
  DataSourceMode,
  FlowGuardSettings,
  ProjectAnalysisResult,
} from '../types/flowguard';
import {
  answerLocalDemoQuestion,
  buildLocalDemoAnalysis,
  DEFAULT_UI_SETTINGS,
  getLocalDemoBootstrap,
  simulateLocalDemoTask,
} from './demoPreview';

let localSettingsCache: FlowGuardSettings = { ...DEFAULT_UI_SETTINGS };

function hasInjectedForgeBridge(): boolean {
  if (typeof globalThis === 'undefined') {
    return false;
  }
  const candidate = (globalThis as { __bridge?: { callBridge?: unknown } }).__bridge;
  return Boolean(candidate && candidate.callBridge);
}

async function getForgeBridge() {
  return import('@forge/bridge');
}

async function invokeResolver<T>(
  functionKey: string,
  payload?: Record<string, unknown>,
): Promise<T> {
  const { invoke } = await getForgeBridge();
  const res = await invoke<T>(functionKey, payload);
  if (res && typeof res === 'object' && 'body' in res && 'metadata' in res) {
    return (res as { body: T }).body;
  }
  return res as T;
}

export async function isForgeBridgeAvailable(): Promise<boolean> {
  if (!hasInjectedForgeBridge()) {
    return false;
  }
  try {
    const { view } = await getForgeBridge();
    await view.getContext();
    return true;
  } catch {
    return false;
  }
}

export async function fetchBootstrapData(
  mode: DataSourceMode,
  projectKey?: string,
): Promise<BootstrapResponse> {
  const inForge = await isForgeBridgeAvailable();
  if (!inForge) {
    if (mode === 'demo') {
      return getLocalDemoBootstrap(projectKey);
    }
    return {
      ok: false,
      mode: 'live',
      contextProjectKey: '',
      projects: [],
      analysis: null,
      settings: localSettingsCache,
      storageMode: 'memory-fallback',
      error:
        'Not running inside Atlassian Jira Forge. Deploy or tunnel into Jira for live project data, or switch to Demonstration Mode to preview all FlowGuard screens.',
    };
  }

  return invokeResolver<BootstrapResponse>('getBootstrapData', { mode, projectKey });
}

export async function fetchProjectAnalysis(
  projectKey: string,
  mode: DataSourceMode,
  confluenceQuery?: string,
): Promise<{ ok: boolean; analysis?: ProjectAnalysisResult; error?: string }> {
  const inForge = await isForgeBridgeAvailable();
  if (!inForge) {
    if (mode === 'demo') {
      return { ok: true, analysis: buildLocalDemoAnalysis(projectKey) };
    }
    return { ok: false, error: 'Live Jira connection requires Atlassian Forge runtime.' };
  }

  return invokeResolver('analyzeProject', { projectKey, mode, confluenceQuery });
}

export async function searchConfluenceContext(
  projectKey: string,
  projectName: string,
  query: string,
  mode: DataSourceMode,
): Promise<{ ok: boolean; connected: boolean; docs: ConfluenceDocument[]; message: string }> {
  const inForge = await isForgeBridgeAvailable();
  if (!inForge) {
    const demo = buildLocalDemoAnalysis(projectKey);
    const q = query.trim().toLowerCase();
    const docs = q
      ? demo.confluenceDocs.filter(
          (d) => d.title.toLowerCase().includes(q) || d.excerpt.toLowerCase().includes(q),
        )
      : demo.confluenceDocs;
    return { ok: true, connected: true, docs, message: 'Demonstration Confluence search.' };
  }

  return invokeResolver('searchProjectContext', { projectKey, projectName, query, mode });
}

export async function askAssistant(
  projectKey: string,
  question: string,
  mode: DataSourceMode,
  fallbackAnalysis?: ProjectAnalysisResult | null,
): Promise<{ ok: boolean; response?: AssistantResponse; error?: string }> {
  const inForge = await isForgeBridgeAvailable();
  if (!inForge) {
    if (mode === 'demo' && fallbackAnalysis) {
      return { ok: true, response: answerLocalDemoQuestion(question, fallbackAnalysis) };
    }
    return { ok: false, error: 'Delivery Assistant requires Forge runtime or Demo Mode.' };
  }

  return invokeResolver('askDeliveryAssistant', { projectKey, question, mode });
}

export async function submitFollowUpTask(payload: {
  projectKey: string;
  summary: string;
  description: string;
  issueTypeName: string;
  sourceRiskId: string;
  confirmed: boolean;
  mode: DataSourceMode;
}): Promise<{ ok: boolean; result?: CreateFollowUpTaskResult; error?: string }> {
  const inForge = await isForgeBridgeAvailable();
  if (!inForge) {
    if (payload.mode === 'demo' && payload.confirmed) {
      return { ok: true, result: simulateLocalDemoTask(payload.projectKey) };
    }
    return { ok: false, error: 'Creating live Jira issues requires Atlassian Forge runtime.' };
  }

  return invokeResolver('createFollowUpTask', payload);
}

export async function persistSettings(
  settings: FlowGuardSettings,
): Promise<{
  ok: boolean;
  saved: boolean;
  settings: FlowGuardSettings;
  errors: string[];
  storageMode: 'forge-kvs' | 'memory-fallback';
}> {
  const inForge = await isForgeBridgeAvailable();
  if (!inForge) {
    localSettingsCache = { ...settings };
    return {
      ok: true,
      saved: true,
      settings: localSettingsCache,
      errors: [],
      storageMode: 'memory-fallback',
    };
  }

  return invokeResolver('saveSettings', settings as unknown as Record<string, unknown>);
}

export async function openAtlassianUrl(url: string): Promise<void> {
  if (!url || url.startsWith('#demo-')) {
    return;
  }
  if (hasInjectedForgeBridge()) {
    const { router } = await getForgeBridge();
    await router.open(url);
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
