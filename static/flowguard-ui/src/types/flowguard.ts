export type DataSourceMode = 'live' | 'demo';

export type RiskSeverity = 'critical' | 'high' | 'medium' | 'low';

export type RiskCategory =
  | 'overdue_work'
  | 'blocked_work'
  | 'aging_work'
  | 'high_priority_unresolved'
  | 'dependency_risk'
  | 'unassigned_critical'
  | 'release_deadline_risk'
  | 'unresolved_decision';

export type HealthStatus = 'healthy' | 'at_risk' | 'critical' | 'unknown';

export type ScreenId = 'overview' | 'risks' | 'context' | 'assistant' | 'settings';

export interface JiraProject {
  id: string;
  key: string;
  name: string;
  projectTypeKey?: string;
  avatarUrl?: string;
  leadName?: string;
}

export interface JiraVersion {
  id: string;
  name: string;
  released: boolean;
  archived: boolean;
  releaseDate?: string | null;
  description?: string;
}

export interface ConfluenceDocument {
  id: string;
  title: string;
  url: string;
  spaceKey: string;
  spaceName?: string;
  lastUpdated: string | null;
  excerpt: string;
  category: 'requirement' | 'technical_decision' | 'release_plan' | 'risk_note' | 'general';
  decisionStatus: 'unresolved' | 'resolved' | 'mentioned_only' | 'none';
  decisionEvidence?: string;
  linkedIssueKeys: string[];
}

export interface RiskIssueRef {
  key: string;
  summary: string;
  statusName: string;
  priorityName: string | null;
  assigneeName: string | null;
  dueDate: string | null;
  browseUrl: string;
}

export interface ConfluenceRef {
  id: string;
  title: string;
  url: string;
  category: ConfluenceDocument['category'];
  lastUpdated: string | null;
}

export interface FollowUpTaskDraft {
  projectKey: string;
  summary: string;
  description: string;
  issueTypeName: string;
  sourceRiskId: string;
}

export interface DeliveryRisk {
  id: string;
  title: string;
  category: RiskCategory;
  severity: RiskSeverity;
  projectKey: string;
  status: 'open';
  description: string;
  whyDetected: string;
  evidence: string[];
  affectedIssues: RiskIssueRef[];
  confluenceRefs: ConfluenceRef[];
  suggestedAction: string;
  followUpDraft: FollowUpTaskDraft;
  detectedAt: string;
  scoreDeduction: number;
  scoreRule: string;
}

export interface StatusDistributionItem {
  name: string;
  category: 'new' | 'indeterminate' | 'done' | 'unknown';
  count: number;
}

export interface OverdueBucketItem {
  label: string;
  count: number;
}

export interface ProjectHealthSummary {
  overallStatus: HealthStatus;
  healthScore: number | null;
  scoreExplanation: string;
  totalIssues: number;
  openIssues: number;
  completedIssues: number;
  overdueIssues: number;
  blockedIssues: number;
  highPriorityUnresolvedIssues: number;
  unassignedCriticalIssues: number;
  completionRatePercent: number | null;
  riskCounts: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    total: number;
  };
  statusDistribution: StatusDistributionItem[];
  overdueBuckets: OverdueBucketItem[];
  historicalTrendAvailable: boolean;
  historicalTrendNote: string;
}

export interface RecommendedAction {
  id: string;
  title: string;
  rationale: string;
  severity: RiskSeverity;
  category: RiskCategory;
  evidenceSummary: string;
  affectedIssueKeys: string[];
  followUpDraft: FollowUpTaskDraft;
}

export interface RecentActivityItem {
  id: string;
  source: 'jira' | 'confluence';
  title: string;
  subtitle: string;
  timestamp: string;
  url: string;
}

export interface IntegrationStatus {
  jira: {
    connected: boolean;
    siteUrl?: string;
    message: string;
  };
  confluence: {
    connected: boolean;
    accessibleDocsCount: number;
    message: string;
  };
  rovo: {
    configured: boolean;
    agentKey: string;
    note: string;
  };
}

export interface FlowGuardSettings {
  agingThresholdDays: number;
  releaseWarningDays: number;
  highPriorityNames: string[];
  blockedStatusNames: string[];
  autoRefreshMinutes: number;
  defaultProjectKey: string;
  maxIssuesToAnalyze: number;
}

export interface ProjectAnalysisResult {
  dataSource: DataSourceMode;
  dataSourceNotice: string;
  generatedAt: string;
  project: JiraProject;
  versions: JiraVersion[];
  issues: Array<{
    id: string;
    key: string;
    summary: string;
    statusName: string;
    statusCategory: 'new' | 'indeterminate' | 'done' | 'unknown';
    priorityName: string | null;
    assigneeName: string | null;
    dueDate: string | null;
    updatedAt: string;
    browseUrl: string;
  }>;
  confluenceDocs: ConfluenceDocument[];
  health: ProjectHealthSummary;
  risks: DeliveryRisk[];
  recommendedActions: RecommendedAction[];
  recentActivity: RecentActivityItem[];
  integrationStatus: IntegrationStatus;
  warnings: string[];
}

export interface AssistantCitation {
  type: 'jira_issue' | 'confluence_page' | 'risk';
  label: string;
  title: string;
  url?: string;
}

export interface AssistantResponse {
  question: string;
  answer: string;
  verifiedFacts: string[];
  unknownsOrAssumptions: string[];
  recommendedNextSteps: string[];
  citations: AssistantCitation[];
  dataSource: DataSourceMode;
  generatedAt: string;
}

export interface CreateFollowUpTaskResult {
  created: boolean;
  issueId?: string;
  issueKey?: string;
  browseUrl?: string;
  dataSource: DataSourceMode;
  message: string;
}

export interface BootstrapResponse {
  ok: boolean;
  mode: DataSourceMode;
  contextProjectKey: string;
  projects: JiraProject[];
  analysis: ProjectAnalysisResult | null;
  settings: FlowGuardSettings;
  storageMode: 'forge-kvs' | 'memory-fallback';
  emptyReason?: string;
  error?: string;
}
