import { describe, expect, it } from 'vitest';
import { handleRovoCreateFollowupTask } from '../src/rovo/agentHandlers.js';
import {
  assessDecisionStatus,
  classifyConfluenceDoc,
  ConfluenceService,
} from '../src/services/confluenceService.js';
import { extractAdfText, JiraService } from '../src/services/jiraService.js';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('JiraService & ConfluenceService integration behavior', () => {
  it('paginates Jira /rest/api/3/search/jql with nextPageToken and parses ADF + issue links', async () => {
    let callCount = 0;
    const jira = new JiraService(async (_path, init) => {
      callCount += 1;
      const body = JSON.parse(String(init?.body ?? '{}')) as { nextPageToken?: string };
      if (!body.nextPageToken) {
        return jsonResponse({
          issues: [
            {
              id: '1',
              key: 'FG-1',
              fields: {
                summary: 'First issue',
                description: {
                  type: 'doc',
                  version: 1,
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Details here' }] }],
                },
                status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
                priority: { name: 'High' },
                issuetype: { name: 'Story' },
                assignee: null,
                created: '2026-05-01T00:00:00.000Z',
                updated: '2026-05-10T00:00:00.000Z',
                issuelinks: [
                  {
                    id: '10',
                    type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
                    inwardIssue: {
                      key: 'FG-2',
                      fields: {
                        summary: 'Blocker',
                        status: { name: 'To Do', statusCategory: { key: 'new' } },
                      },
                    },
                  },
                ],
              },
            },
          ],
          nextPageToken: 'page-2',
          isLast: false,
        });
      }

      return jsonResponse({
        issues: [
          {
            id: '2',
            key: 'FG-2',
            fields: {
              summary: 'Blocker',
              status: { name: 'To Do', statusCategory: { key: 'new' } },
              created: '2026-05-02T00:00:00.000Z',
              updated: '2026-05-11T00:00:00.000Z',
            },
          },
        ],
        isLast: true,
      });
    });

    const issues = await jira.searchProjectIssues('FG', 50);
    expect(callCount).toBe(2);
    expect(issues).toHaveLength(2);
    expect(issues[0]?.descriptionExcerpt).toBe('Details here');
    expect(issues[0]?.links[0]?.isBlockingRelation).toBe(true);
    expect(issues[1]?.priorityName).toBeNull();
  });

  it('surfaces Jira permission errors cleanly without faking data', async () => {
    const jira = new JiraService(async () =>
      jsonResponse({ errorMessages: ['You do not have permission to view this project.'] }, 403),
    );

    await expect(jira.searchProjectIssues('SECRET')).rejects.toThrow('403');
  });

  it('creates Jira issue only with explicit confirmation and ADF payload', async () => {
    let capturedBody: { fields?: { description?: unknown } } | null = null;
    const jira = new JiraService(async (_path, init) => {
      capturedBody = JSON.parse(String(init?.body ?? '{}')) as {
        fields?: { description?: unknown };
      };
      return jsonResponse({ id: '999', key: 'FG-42' }, 201);
    });

    const unconfirmedRovo = await handleRovoCreateFollowupTask(
      {
        projectKey: 'FG',
        summary: 'Confirm milestone scope',
        description: 'Review open blockers ahead of milestone freeze.',
        confirmed: false,
      },
      { jiraService: jira },
    );
    expect('confirmationRequired' in unconfirmedRovo && unconfirmedRovo.confirmationRequired).toBe(
      true,
    );
    expect(capturedBody).toBeNull();

    const created = await jira.createFollowUpTask({
      projectKey: 'FG',
      summary: 'Confirm milestone scope',
      description: 'Review open blockers ahead of milestone freeze.',
      confirmed: true,
    });
    expect(created.created).toBe(true);
    expect(created.issueKey).toBe('FG-42');
    const finalBody = capturedBody as unknown as { fields?: { description?: unknown } } | null;
    expect(extractAdfText(finalBody?.fields?.description)).toContain(
      'Review open blockers',
    );
  });

  it('handles Confluence permission restriction gracefully and classifies decisions accurately', async () => {
    const deniedConfluence = new ConfluenceService(async () => new Response('', { status: 403 }));
    const deniedResult = await deniedConfluence.searchProjectContext({ projectKey: 'FG' });
    expect(deniedResult.connected).toBe(false);
    expect(deniedResult.docs).toHaveLength(0);

    const okConfluence = new ConfluenceService(async () =>
      jsonResponse({
        results: [
          {
            title: '<mark>ADR-09</mark>: Database Partitioning',
            excerpt: 'Decision status: PENDING APPROVAL for FG-12 migration.',
            lastModified: '2026-05-12T00:00:00.000Z',
            content: {
              id: '555',
              _links: { webui: '/spaces/ENG/pages/555' },
              space: { key: 'ENG', name: 'Engineering' },
            },
          },
        ],
      }),
    );

    const okResult = await okConfluence.searchProjectContext({ projectKey: 'FG' });
    expect(okResult.connected).toBe(true);
    expect(okResult.docs[0]?.category).toBe('technical_decision');
    expect(okResult.docs[0]?.decisionStatus).toBe('unresolved');
    expect(okResult.docs[0]?.linkedIssueKeys).toContain('FG-12');
    expect(okResult.docs[0]?.url).toBe('/wiki/spaces/ENG/pages/555');

    expect(classifyConfluenceDoc('Q3 Release Cutover Plan', 'Milestone dates')).toBe('release_plan');
    expect(assessDecisionStatus('Notes', 'Mentions an earlier decision').status).toBe(
      'mentioned_only',
    );
  });
});
