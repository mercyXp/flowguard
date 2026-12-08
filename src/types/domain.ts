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

export interface JiraIssueLink {
  id: string;
  typeName: string;
  inwardLabel: string;
  outwardLabel: string;
  direction: 'inward' | 'outward';
  linkedIssueKey: string;
  linkedIssueSummary: string;
  linkedIssueStatus?: string;
  linkedIssueStatusCategory?: 'new' | 'indeterminate' | 'done' | 'unknown';
  isBlockingRelation: boolean;
}

export interface JiraIssue {
  id: string;
  key: string;
  summary: string;
  descriptionExcerpt?: string;
  statusName: string;
  statusCategory: 'new' | 'indeterminate' | 'done' | 'unknown';
  priorityName: string | null;
  issueTypeName: string;
  assigneeAccountId: string | null;
  assigneeName: string | null;
  reporterName: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  labels: string[];
  fixVersions: string[];
  links: JiraIssueLink[];
  browseUrl: string;
}

export type ConfluenceDocCategory =
  | 'requirement'
  | 'technical_decision'
  | 'release_plan'
  | 'risk_note'
  | 'general';

export type DecisionStatus = 'unresolved' | 'resolved' | 'mentioned_only' | 'none';

export interface ConfluenceDocument {
  id: string;
  title: string;
  url: string;
  spaceKey: string;
  spaceName?: string;
  lastUpdated: string | null;
  excerpt: string;
  category: ConfluenceDocCategory;
  decisionStatus: DecisionStatus;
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
  category: ConfluenceDocCategory;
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
  issues: JiraIssue[];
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

export interface CreateFollowUpTaskInput {
  projectKey: string;
  summary: string;
  description: string;
  issueTypeName?: string;
  sourceRiskId?: string;
  confirmed: boolean;
}

export interface CreateFollowUpTaskResult {
  created: boolean;
  issueId?: string;
  issueKey?: string;
  browseUrl?: string;
  dataSource: DataSourceMode;
  message: string;
}
