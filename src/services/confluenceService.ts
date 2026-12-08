import api, { route, type RequestInit as ForgeRequestInit } from '@forge/api';
import type {
  ConfluenceDocCategory,
  ConfluenceDocument,
  DecisionStatus,
} from '../types/domain.js';
import { sanitizeSearchQuery } from '../types/validation.js';
import type { HttpResponseLike } from './jiraService.js';

export type RequestConfluenceFn = (
  path: ReturnType<typeof route>,
  init?: ForgeRequestInit,
) => Promise<HttpResponseLike>;

export interface ConfluenceSearchResult {
  connected: boolean;
  docs: ConfluenceDocument[];
  message: string;
}

const ISSUE_KEY_REGEX = /\b([A-Z][A-Z0-9_]{1,19}-\d+)\b/g;

const UNRESOLVED_DECISION_PATTERN =
  /\b(decision\s*status\s*:\s*(open|pending|tbd|unresolved)|pending\s+(approval|decision|sign-off)|open\s+decision|unresolved\s+decision|status\s*:\s*(pending\s+decision|needs\s+decision|open\s+for\s+review)|tbd\s*:\s*decision)\b/i;

const RESOLVED_DECISION_PATTERN =
  /\b(decision\s*status\s*:\s*(approved|decided|accepted|finalized|closed)|status\s*:\s*(approved|accepted|finalized))\b/i;

const MENTIONED_DECISION_PATTERN = /\b(decision|decided|adr|rfc|trade-?off)\b/i;

export function escapeCqlLiteral(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').trim();
}

export function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

export function classifyConfluenceDoc(title: string, excerpt: string): ConfluenceDocCategory {
  const combined = `${title} ${excerpt}`.toLowerCase();
  if (/\b(release|cutover|rollout|launch\s+plan|readiness|milestone|roadmap)\b/.test(combined)) {
    return 'release_plan';
  }
  if (/\b(adr|technical\s+decision|architecture|design\s+doc|rfc|decision\s+record)\b/.test(combined)) {
    return 'technical_decision';
  }
  if (/\b(prd|requirement|specification|spec\b|acceptance\s+criteria)\b/.test(combined)) {
    return 'requirement';
  }
  if (/\b(risk|blocker|incident|postmortem|mitigation)\b/.test(combined)) {
    return 'risk_note';
  }
  return 'general';
}

export function assessDecisionStatus(
  title: string,
  excerpt: string,
): { status: DecisionStatus; evidence?: string } {
  const combined = `${title} ${excerpt}`;
  const unresolvedMatch = combined.match(UNRESOLVED_DECISION_PATTERN);
  if (unresolvedMatch) {
    return {
      status: 'unresolved',
      evidence: `Matched explicit open-decision indicator: "${unresolvedMatch[0]}".`,
    };
  }
  const resolvedMatch = combined.match(RESOLVED_DECISION_PATTERN);
  if (resolvedMatch) {
    return {
      status: 'resolved',
      evidence: `Matched resolved decision marker: "${resolvedMatch[0]}".`,
    };
  }
  if (MENTIONED_DECISION_PATTERN.test(combined)) {
    return {
      status: 'mentioned_only',
      evidence: 'Document mentions decisions or ADRs without an explicit unresolved marker.',
    };
  }
  return { status: 'none' };
}

export function extractReferencedIssueKeys(text: string): string[] {
  const matches = text.match(ISSUE_KEY_REGEX);
  if (!matches) {
    return [];
  }
  return Array.from(new Set(matches));
}

function defaultRequestConfluence(): RequestConfluenceFn {
  return (path, init) => api.asUser().requestConfluence(path, init);
}

export class ConfluenceService {
  private readonly requestConfluence: RequestConfluenceFn;

  constructor(requestConfluence?: RequestConfluenceFn) {
    this.requestConfluence = requestConfluence ?? defaultRequestConfluence();
  }

  async searchProjectContext(params: {
    projectKey: string;
    projectName?: string;
    query?: string;
    limit?: number;
  }): Promise<ConfluenceSearchResult> {
    const projectKey = params.projectKey.trim().toUpperCase();
    const projectName = sanitizeSearchQuery(params.projectName ?? '', 80);
    const extraQuery = sanitizeSearchQuery(params.query ?? '', 80);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 30);

    const searchClauses: string[] = [];
    if (projectKey) {
      searchClauses.push(`text ~ "${escapeCqlLiteral(projectKey)}"`);
    }
    if (projectName && projectName.toUpperCase() !== projectKey) {
      searchClauses.push(`text ~ "${escapeCqlLiteral(projectName)}"`);
    }

    if (searchClauses.length === 0 && !extraQuery) {
      return {
        connected: true,
        docs: [],
        message: 'No project key or search query supplied for Confluence search.',
      };
    }

    let cql = `type = page`;
    if (searchClauses.length > 0 && extraQuery) {
      cql += ` AND (${searchClauses.join(' OR ')}) AND text ~ "${escapeCqlLiteral(extraQuery)}"`;
    } else if (searchClauses.length > 0) {
      cql += ` AND (${searchClauses.join(' OR ')})`;
    } else if (extraQuery) {
      cql += ` AND text ~ "${escapeCqlLiteral(extraQuery)}"`;
    }
    cql += ` ORDER BY lastmodified DESC`;

    try {
      const response = await this.requestConfluence(
        route`/wiki/rest/api/search?cql=${cql}&limit=${limit}&excerpt=highlight`,
        { headers: { Accept: 'application/json' } },
      );

      if (response.status === 401 || response.status === 403) {
        return {
          connected: false,
          docs: [],
          message:
            'Confluence access is not authorized for this account or app scope. Jira risk analysis continues normally.',
        };
      }

      if (response.status === 404) {
        return {
          connected: false,
          docs: [],
          message:
            'Confluence Cloud was not found on this site. Project Context will remain empty until Confluence is available.',
        };
      }

      if (!response.ok) {
        return {
          connected: false,
          docs: [],
          message: `Confluence search returned HTTP ${response.status}. Jira delivery analysis remains active.`,
        };
      }

      const payload = (await response.json()) as {
        results?: Array<Record<string, unknown>>;
      };

      const rawResults = Array.isArray(payload.results) ? payload.results : [];
      const docs: ConfluenceDocument[] = rawResults.map((item) => {
        const content = (item.content ?? item) as Record<string, unknown>;
        const links = (content._links ?? {}) as Record<string, unknown>;
        const space = (content.space ?? item.resultGlobalContainer ?? {}) as Record<string, unknown>;
        const version = (content.version ?? {}) as Record<string, unknown>;

        const rawTitle =
          typeof item.title === 'string'
            ? item.title
            : typeof content.title === 'string'
              ? content.title
              : 'Untitled Confluence Page';
        const title = stripHtmlTags(rawTitle);

        const rawExcerpt =
          typeof item.excerpt === 'string' ? item.excerpt : '';
        const excerpt = stripHtmlTags(rawExcerpt);

        const webui =
          typeof links.webui === 'string'
            ? links.webui
            : typeof item.url === 'string'
              ? item.url
              : '';
        const url = webui
          ? webui.startsWith('/wiki') || webui.startsWith('http')
            ? webui
            : `/wiki${webui.startsWith('/') ? '' : '/'}${webui}`
          : '';

        const lastUpdated =
          typeof item.lastModified === 'string'
            ? item.lastModified
            : typeof version.when === 'string'
              ? version.when
              : null;

        const spaceKey =
          typeof space.key === 'string'
            ? space.key
            : typeof space.displayUrl === 'string'
              ? space.displayUrl.replace(/^\/spaces\//, '').split('/')[0] ?? ''
              : '';

        const spaceName =
          typeof space.name === 'string'
            ? space.name
            : typeof space.title === 'string'
              ? space.title
              : undefined;

        const decision = assessDecisionStatus(title, excerpt);

        return {
          id: typeof content.id === 'string' ? content.id : String(content.id ?? title),
          title,
          url,
          spaceKey,
          spaceName,
          lastUpdated,
          excerpt: excerpt || 'No excerpt returned by Confluence search.',
          category: classifyConfluenceDoc(title, excerpt),
          decisionStatus: decision.status,
          decisionEvidence: decision.evidence,
          linkedIssueKeys: extractReferencedIssueKeys(`${title} ${excerpt}`),
        };
      });

      return {
        connected: true,
        docs,
        message:
          docs.length > 0
            ? `Found ${docs.length} accessible Confluence page(s) matching project context.`
            : 'Connected to Confluence, but no accessible pages matched this project.',
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown Confluence error';
      return {
        connected: false,
        docs: [],
        message: `Confluence could not be reached (${msg}). Jira analysis continues normally.`,
      };
    }
  }
}
