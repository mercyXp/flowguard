import api, { route, type RequestInit as ForgeRequestInit } from '@forge/api';
import type {
  CreateFollowUpTaskInput,
  CreateFollowUpTaskResult,
  JiraIssue,
  JiraIssueLink,
  JiraProject,
  JiraVersion,
} from '../types/domain.js';
import { isValidProjectKey, normalizeProjectKey, validateCreateFollowUpInput } from '../types/validation.js';

export interface HttpResponseLike {
  ok: boolean;
  status: number;
  statusText: string;
  json(): Promise<unknown>;
  text(): Promise<string>;
}

export type RequestJiraFn = (
  path: ReturnType<typeof route>,
  init?: ForgeRequestInit,
) => Promise<HttpResponseLike>;

const BLOCKING_TYPE_PATTERN = /\bblock(s|ed|ing)?\b|\bdepend(s|ency|encies)?\b/i;

export function extractAdfText(node: unknown, maxChars = 320): string {
  if (!node) {
    return '';
  }
  if (typeof node === 'string') {
    return node.trim().slice(0, maxChars);
  }
  if (typeof node !== 'object') {
    return '';
  }

  const chunks: string[] = [];
  const walk = (current: unknown): void => {
    if (!current || typeof current !== 'object' || chunks.join(' ').length >= maxChars) {
      return;
    }
    const obj = current as Record<string, unknown>;
    if (typeof obj.text === 'string' && obj.text.trim()) {
      chunks.push(obj.text.trim());
    }
    if (Array.isArray(obj.content)) {
      for (const child of obj.content) {
        walk(child);
      }
    }
  };

  walk(node);
  return chunks.join(' ').replace(/\s+/g, ' ').trim().slice(0, maxChars);
}

function mapStatusCategory(rawKey: unknown): JiraIssue['statusCategory'] {
  if (rawKey === 'new' || rawKey === 'indeterminate' || rawKey === 'done') {
    return rawKey;
  }
  return 'unknown';
}

function mapIssueLink(rawLink: Record<string, unknown>): JiraIssueLink | null {
  const id = typeof rawLink.id === 'string' ? rawLink.id : String(rawLink.id ?? '');
  const typeObj = (rawLink.type ?? {}) as Record<string, unknown>;
  const typeName = typeof typeObj.name === 'string' ? typeObj.name : 'Relates';
  const inwardLabel = typeof typeObj.inward === 'string' ? typeObj.inward : 'relates to';
  const outwardLabel = typeof typeObj.outward === 'string' ? typeObj.outward : 'relates to';

  const inwardIssue = rawLink.inwardIssue as Record<string, unknown> | undefined;
  const outwardIssue = rawLink.outwardIssue as Record<string, unknown> | undefined;

  const direction: 'inward' | 'outward' | null = inwardIssue
    ? 'inward'
    : outwardIssue
      ? 'outward'
      : null;

  const target = inwardIssue ?? outwardIssue;
  if (!direction || !target || typeof target.key !== 'string') {
    return null;
  }

  const targetFields = (target.fields ?? {}) as Record<string, unknown>;
  const targetStatus = (targetFields.status ?? {}) as Record<string, unknown>;
  const targetStatusCat = (targetStatus.statusCategory ?? {}) as Record<string, unknown>;

  const activeLabel = direction === 'inward' ? inwardLabel : outwardLabel;
  const isBlockingRelation =
    BLOCKING_TYPE_PATTERN.test(typeName) || BLOCKING_TYPE_PATTERN.test(activeLabel);

  return {
    id: id || `${direction}-${target.key}`,
    typeName,
    inwardLabel,
    outwardLabel,
    direction,
    linkedIssueKey: target.key,
    linkedIssueSummary:
      typeof targetFields.summary === 'string' ? targetFields.summary : '(No summary available)',
    linkedIssueStatus: typeof targetStatus.name === 'string' ? targetStatus.name : undefined,
    linkedIssueStatusCategory: mapStatusCategory(targetStatusCat.key),
    isBlockingRelation,
  };
}

export function mapRawJiraIssue(raw: Record<string, unknown>): JiraIssue {
  const fields = (raw.fields ?? {}) as Record<string, unknown>;
  const status = (fields.status ?? {}) as Record<string, unknown>;
  const statusCategory = (status.statusCategory ?? {}) as Record<string, unknown>;
  const priority = fields.priority as Record<string, unknown> | null | undefined;
  const issueType = (fields.issuetype ?? {}) as Record<string, unknown>;
  const assignee = fields.assignee as Record<string, unknown> | null | undefined;
  const reporter = fields.reporter as Record<string, unknown> | null | undefined;

  const fixVersionsRaw = Array.isArray(fields.fixVersions) ? fields.fixVersions : [];
  const fixVersions = fixVersionsRaw
    .map((v) => (v && typeof v === 'object' ? (v as Record<string, unknown>).name : null))
    .filter((name): name is string => typeof name === 'string' && name.length > 0);

  const labels = Array.isArray(fields.labels)
    ? fields.labels.filter((l): l is string => typeof l === 'string')
    : [];

  const linksRaw = Array.isArray(fields.issuelinks) ? fields.issuelinks : [];
  const links = linksRaw
    .map((item) =>
      item && typeof item === 'object' ? mapIssueLink(item as Record<string, unknown>) : null,
    )
    .filter((link): link is JiraIssueLink => link !== null);

  const key = typeof raw.key === 'string' ? raw.key : String(raw.id ?? 'UNKNOWN');

  return {
    id: typeof raw.id === 'string' ? raw.id : String(raw.id ?? key),
    key,
    summary: typeof fields.summary === 'string' ? fields.summary : '(Untitled issue)',
    descriptionExcerpt: extractAdfText(fields.description),
    statusName: typeof status.name === 'string' ? status.name : 'Unknown',
    statusCategory: mapStatusCategory(statusCategory.key),
    priorityName: priority && typeof priority.name === 'string' ? priority.name : null,
    issueTypeName: typeof issueType.name === 'string' ? issueType.name : 'Task',
    assigneeAccountId:
      assignee && typeof assignee.accountId === 'string' ? assignee.accountId : null,
    assigneeName:
      assignee && typeof assignee.displayName === 'string' ? assignee.displayName : null,
    reporterName:
      reporter && typeof reporter.displayName === 'string' ? reporter.displayName : null,
    dueDate: typeof fields.duedate === 'string' ? fields.duedate : null,
    createdAt: typeof fields.created === 'string' ? fields.created : new Date().toISOString(),
    updatedAt: typeof fields.updated === 'string' ? fields.updated : new Date().toISOString(),
    resolvedAt: typeof fields.resolutiondate === 'string' ? fields.resolutiondate : null,
    labels,
    fixVersions,
    links,
    browseUrl: `/browse/${encodeURIComponent(key)}`,
  };
}

function defaultRequestJira(): RequestJiraFn {
  return (path, init) => api.asUser().requestJira(path, init);
}

async function readErrorDetails(response: HttpResponseLike): Promise<string> {
  try {
    const text = await response.text();
    if (!text) {
      return `HTTP ${response.status} ${response.statusText}`.trim();
    }
    try {
      const parsed = JSON.parse(text) as {
        errorMessages?: string[];
        errors?: Record<string, string>;
        message?: string;
      };
      const msgs = [
        ...(Array.isArray(parsed.errorMessages) ? parsed.errorMessages : []),
        ...(parsed.errors ? Object.values(parsed.errors) : []),
        ...(parsed.message ? [parsed.message] : []),
      ].filter(Boolean);
      if (msgs.length > 0) {
        return msgs.join('; ');
      }
    } catch {
      return text.slice(0, 220);
    }
    return `HTTP ${response.status}`;
  } catch {
    return `HTTP ${response.status}`;
  }
}

export class JiraService {
  private readonly requestJira: RequestJiraFn;

  constructor(requestJira?: RequestJiraFn) {
    this.requestJira = requestJira ?? defaultRequestJira();
  }

  async listAccessibleProjects(maxProjects = 100): Promise<JiraProject[]> {
    const projects: JiraProject[] = [];
    let startAt = 0;
    const pageSize = 50;

    while (projects.length < maxProjects) {
      const response = await this.requestJira(
        route`/rest/api/3/project/search?startAt=${startAt}&maxResults=${pageSize}&orderBy=name&expand=lead`,
        { headers: { Accept: 'application/json' } },
      );

      if (!response.ok) {
        const detail = await readErrorDetails(response);
        throw new Error(`Unable to fetch Jira projects (${response.status}): ${detail}`);
      }

      const data = (await response.json()) as {
        values?: Array<Record<string, unknown>>;
        isLast?: boolean;
      };

      const values = Array.isArray(data.values) ? data.values : [];
      for (const item of values) {
        const key = typeof item.key === 'string' ? item.key : '';
        if (!key) continue;
        const avatarUrls = (item.avatarUrls ?? {}) as Record<string, unknown>;
        const lead = (item.lead ?? {}) as Record<string, unknown>;
        projects.push({
          id: typeof item.id === 'string' ? item.id : String(item.id ?? key),
          key,
          name: typeof item.name === 'string' ? item.name : key,
          projectTypeKey:
            typeof item.projectTypeKey === 'string' ? item.projectTypeKey : undefined,
          avatarUrl: typeof avatarUrls['24x24'] === 'string' ? avatarUrls['24x24'] : undefined,
          leadName: typeof lead.displayName === 'string' ? lead.displayName : undefined,
        });
      }

      if (data.isLast !== false || values.length === 0) {
        break;
      }
      startAt += values.length;
    }

    return projects.slice(0, maxProjects);
  }

  async getProjectByKey(projectKey: string): Promise<JiraProject> {
    const normalized = normalizeProjectKey(projectKey);
    if (!isValidProjectKey(normalized)) {
      throw new Error(`Invalid Jira project key: "${projectKey}".`);
    }

    const response = await this.requestJira(
      route`/rest/api/3/project/${normalized}`,
      { headers: { Accept: 'application/json' } },
    );

    if (!response.ok) {
      const detail = await readErrorDetails(response);
      throw new Error(
        `Unable to load Jira project "${normalized}" (${response.status}): ${detail}`,
      );
    }

    const item = (await response.json()) as Record<string, unknown>;
    const avatarUrls = (item.avatarUrls ?? {}) as Record<string, unknown>;
    const lead = (item.lead ?? {}) as Record<string, unknown>;

    return {
      id: typeof item.id === 'string' ? item.id : String(item.id ?? normalized),
      key: typeof item.key === 'string' ? item.key : normalized,
      name: typeof item.name === 'string' ? item.name : normalized,
      projectTypeKey:
        typeof item.projectTypeKey === 'string' ? item.projectTypeKey : undefined,
      avatarUrl: typeof avatarUrls['24x24'] === 'string' ? avatarUrls['24x24'] : undefined,
      leadName: typeof lead.displayName === 'string' ? lead.displayName : undefined,
    };
  }

  async getProjectVersions(projectKey: string): Promise<JiraVersion[]> {
    const normalized = normalizeProjectKey(projectKey);
    if (!isValidProjectKey(normalized)) {
      return [];
    }

    const response = await this.requestJira(
      route`/rest/api/3/project/${normalized}/versions`,
      { headers: { Accept: 'application/json' } },
    );

    if (!response.ok) {
      return [];
    }

    const data = (await response.json()) as Array<Record<string, unknown>>;
    if (!Array.isArray(data)) {
      return [];
    }

    return data.map((v) => ({
      id: typeof v.id === 'string' ? v.id : String(v.id ?? ''),
      name: typeof v.name === 'string' ? v.name : 'Unnamed version',
      released: v.released === true,
      archived: v.archived === true,
      releaseDate: typeof v.releaseDate === 'string' ? v.releaseDate : null,
      description: typeof v.description === 'string' ? v.description : undefined,
    }));
  }

  async searchProjectIssues(projectKey: string, maxIssues = 200): Promise<JiraIssue[]> {
    const normalized = normalizeProjectKey(projectKey);
    if (!isValidProjectKey(normalized)) {
      throw new Error(`Invalid Jira project key: "${projectKey}".`);
    }

    const issues: JiraIssue[] = [];
    let nextPageToken: string | undefined;
    const jql = `project = "${normalized}" ORDER BY updated DESC`;
    const fields = [
      'summary',
      'description',
      'status',
      'priority',
      'issuetype',
      'assignee',
      'reporter',
      'duedate',
      'created',
      'updated',
      'resolutiondate',
      'labels',
      'fixVersions',
      'issuelinks',
    ];

    while (issues.length < maxIssues) {
      const remaining = maxIssues - issues.length;
      const pageSize = Math.min(100, remaining);

      const body: Record<string, unknown> = {
        jql,
        maxResults: pageSize,
        fields,
      };
      if (nextPageToken) {
        body.nextPageToken = nextPageToken;
      }

      const response = await this.requestJira(route`/rest/api/3/search/jql`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const detail = await readErrorDetails(response);
        throw new Error(
          `Failed to query issues for project "${normalized}" (${response.status}): ${detail}`,
        );
      }

      const data = (await response.json()) as {
        issues?: Array<Record<string, unknown>>;
        nextPageToken?: string;
        isLast?: boolean;
      };

      const rawIssues = Array.isArray(data.issues) ? data.issues : [];
      for (const raw of rawIssues) {
        issues.push(mapRawJiraIssue(raw));
      }

      if (!data.nextPageToken || data.isLast === true || rawIssues.length === 0) {
        break;
      }
      nextPageToken = data.nextPageToken;
    }

    return issues.slice(0, maxIssues);
  }

  async createFollowUpTask(rawInput: unknown): Promise<CreateFollowUpTaskResult> {
    const validated = validateCreateFollowUpInput(rawInput);
    if (!validated.valid || !validated.payload) {
      throw new Error(validated.errors.join(' '));
    }

    const payload: CreateFollowUpTaskInput = validated.payload;
    const paragraphs = payload.description
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((text) => ({
        type: 'paragraph',
        content: [{ type: 'text', text }],
      }));

    const bodyData = {
      fields: {
        project: { key: payload.projectKey },
        summary: payload.summary,
        issuetype: { name: payload.issueTypeName ?? 'Task' },
        description: {
          type: 'doc',
          version: 1,
          content:
            paragraphs.length > 0
              ? paragraphs
              : [{ type: 'paragraph', content: [{ type: 'text', text: payload.description }] }],
        },
        labels: ['flowguard-followup'],
      },
    };

    const response = await this.requestJira(route`/rest/api/3/issue`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(bodyData),
    });

    if (!response.ok) {
      const detail = await readErrorDetails(response);
      throw new Error(`Could not create Jira follow-up task (${response.status}): ${detail}`);
    }

    const created = (await response.json()) as { id?: string; key?: string };
    const issueKey = created.key ?? '';
    return {
      created: true,
      issueId: created.id,
      issueKey,
      browseUrl: issueKey ? `/browse/${encodeURIComponent(issueKey)}` : undefined,
      dataSource: 'live',
      message: issueKey
        ? `Created follow-up Jira issue ${issueKey}.`
        : 'Follow-up Jira issue created.',
    };
  }
}
