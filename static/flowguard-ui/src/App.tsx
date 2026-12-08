import React, { useCallback, useEffect, useState } from 'react';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { FollowUpModal } from './components/FollowUpModal';
import { EmptyState, ErrorBanner, LoadingState } from './components/StatusStates';
import { AssistantScreen } from './screens/AssistantScreen';
import { ContextScreen } from './screens/ContextScreen';
import { OverviewScreen } from './screens/OverviewScreen';
import { RisksScreen } from './screens/RisksScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { fetchBootstrapData, fetchProjectAnalysis } from './services/bridgeClient';
import { DEFAULT_UI_SETTINGS } from './services/demoPreview';
import type {
  DataSourceMode,
  FlowGuardSettings,
  FollowUpTaskDraft,
  JiraProject,
  ProjectAnalysisResult,
  RiskSeverity,
  ScreenId,
} from './types/flowguard';

export function App() {
  const [screen, setScreen] = useState<ScreenId>('overview');
  const [riskSeverityFilter, setRiskSeverityFilter] = useState<RiskSeverity | 'all'>('all');
  const [mode, setMode] = useState<DataSourceMode>('live');
  const [projects, setProjects] = useState<JiraProject[]>([]);
  const [selectedProjectKey, setSelectedProjectKey] = useState<string>('');
  const [analysis, setAnalysis] = useState<ProjectAnalysisResult | null>(null);
  const [settings, setSettings] = useState<FlowGuardSettings>(DEFAULT_UI_SETTINGS);
  const [storageMode, setStorageMode] = useState<'forge-kvs' | 'memory-fallback'>('memory-fallback');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [emptyReason, setEmptyReason] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [followUpDraft, setFollowUpDraft] = useState<FollowUpTaskDraft | null>(null);

  const loadBootstrap = useCallback(async (targetMode: DataSourceMode, targetProjectKey?: string) => {
    setLoading(true);
    setError(null);
    setEmptyReason(null);
    try {
      const boot = await fetchBootstrapData(targetMode, targetProjectKey);
      setSettings(boot.settings);
      setStorageMode(boot.storageMode);
      setProjects(boot.projects);

      if (!boot.ok) {
        setAnalysis(null);
        setSelectedProjectKey('');
        setError(boot.error ?? 'Failed to load FlowGuard data.');
      } else if (!boot.analysis) {
        setAnalysis(null);
        setSelectedProjectKey('');
        setEmptyReason(boot.emptyReason ?? 'No Jira projects available.');
      } else {
        setAnalysis(boot.analysis);
        setSelectedProjectKey(boot.analysis.project.key);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unexpected error loading FlowGuard.');
      setAnalysis(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBootstrap('live');
  }, [loadBootstrap]);

  const handleSelectProject = async (projectKey: string) => {
    if (!projectKey) return;
    setSelectedProjectKey(projectKey);
    setLoading(true);
    setError(null);
    const res = await fetchProjectAnalysis(projectKey, mode);
    setLoading(false);
    if (!res.ok || !res.analysis) {
      setError(res.error ?? `Could not analyze project ${projectKey}.`);
      return;
    }
    setAnalysis(res.analysis);
  };

  const handleRefresh = () => {
    if (selectedProjectKey) {
      void handleSelectProject(selectedProjectKey);
    } else {
      void loadBootstrap(mode);
    }
  };

  useEffect(() => {
    if (!settings.autoRefreshMinutes || settings.autoRefreshMinutes <= 0) {
      return;
    }
    const interval = setInterval(() => {
      if (selectedProjectKey) {
        void handleSelectProject(selectedProjectKey);
      }
    }, settings.autoRefreshMinutes * 60_000);
    return () => clearInterval(interval);
  }, [settings.autoRefreshMinutes, selectedProjectKey, mode]);

  const handleToggleMode = (nextMode: DataSourceMode) => {
    setMode(nextMode);
    void loadBootstrap(nextMode);
  };

  const navigateTo = (nextScreen: ScreenId, severity?: RiskSeverity) => {
    setRiskSeverityFilter(severity ?? 'all');
    setScreen(nextScreen);
  };

  return (
    <div className="fg-shell">
      <Sidebar
        activeScreen={screen}
        onSelectScreen={(s) => navigateTo(s)}
        riskCount={analysis?.health.riskCounts.total ?? 0}
        docsCount={analysis?.confluenceDocs.length ?? 0}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="fg-main">
        <Header
          projects={projects}
          selectedProjectKey={selectedProjectKey}
          onSelectProject={(key) => void handleSelectProject(key)}
          dataSourceMode={mode}
          onToggleMode={handleToggleMode}
          lastUpdated={analysis?.generatedAt ?? null}
          loading={loading}
          onRefresh={handleRefresh}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="fg-content">
          {analysis && (
            <div className={`fg-banner ${analysis.dataSource === 'demo' ? 'is-demo' : 'is-live'}`}>
              <div>
                <strong>
                  {analysis.dataSource === 'demo' ? 'DEMONSTRATION MODE' : 'LIVE JIRA DATA'}
                </strong>
                {' — '}
                <span>{analysis.dataSourceNotice}</span>
              </div>
              {analysis.dataSource === 'demo' && (
                <button
                  type="button"
                  className="fg-btn fg-btn-sm"
                  onClick={() => handleToggleMode('live')}
                >
                  Try Live Jira
                </button>
              )}
            </div>
          )}

          {error && (
            <ErrorBanner
              message={error}
              action={
                mode === 'live' ? (
                  <button
                    type="button"
                    className="fg-btn fg-btn-primary fg-btn-sm"
                    onClick={() => handleToggleMode('demo')}
                  >
                    Switch to Demo Preview
                  </button>
                ) : undefined
              }
            />
          )}

          {loading ? (
            <LoadingState />
          ) : emptyReason ? (
            <EmptyState
              title="No Jira projects accessible"
              description={emptyReason}
              action={
                <button
                  type="button"
                  className="fg-btn fg-btn-primary"
                  onClick={() => handleToggleMode('demo')}
                >
                  Preview with Demo Data
                </button>
              }
            />
          ) : screen === 'settings' ? (
            <SettingsScreen
              settings={settings}
              storageMode={storageMode}
              projects={projects}
              integrationStatus={analysis?.integrationStatus}
              onSettingsSaved={(updated) => {
                setSettings(updated);
                handleRefresh();
              }}
            />
          ) : !analysis ? (
            <EmptyState
              title="Select a Jira project to begin"
              description="Choose a Jira project above or switch to Demonstration Mode to inspect FlowGuard."
              action={
                <button
                  type="button"
                  className="fg-btn fg-btn-primary"
                  onClick={() => handleToggleMode('demo')}
                >
                  Load Demonstration Project
                </button>
              }
            />
          ) : (
            <>
              {screen === 'overview' && (
                <OverviewScreen
                  analysis={analysis}
                  onNavigate={navigateTo}
                  onCreateFollowUp={(draft) => setFollowUpDraft(draft)}
                />
              )}
              {screen === 'risks' && (
                <RisksScreen
                  analysis={analysis}
                  initialSeverityFilter={riskSeverityFilter}
                  onCreateFollowUp={(draft) => setFollowUpDraft(draft)}
                />
              )}
              {screen === 'context' && <ContextScreen analysis={analysis} />}
              {screen === 'assistant' && <AssistantScreen analysis={analysis} />}
            </>
          )}
        </main>
      </div>

      {followUpDraft && (
        <FollowUpModal
          draft={followUpDraft}
          mode={mode}
          onClose={() => setFollowUpDraft(null)}
        />
      )}
    </div>
  );
}

export default App;
