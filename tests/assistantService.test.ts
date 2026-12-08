import { describe, expect, it } from 'vitest';
import { getDemoProjectBundle } from '../src/demo/sampleData.js';
import { generateDeliveryAnswer } from '../src/services/assistantService.js';
import { evaluateProjectRisks } from '../src/services/riskEngine.js';

describe('assistantService', () => {
  const now = new Date('2026-05-15T12:00:00.000Z');
  const bundle = getDemoProjectBundle('CORE', now);
  const analysis = evaluateProjectRisks({
    ...bundle,
    dataSource: 'demo',
    integrationStatus: {
      jira: { connected: true, message: 'OK' },
      confluence: { connected: true, accessibleDocsCount: bundle.confluenceDocs.length, message: 'OK' },
      rovo: { configured: true, agentKey: 'flowguard-delivery-agent', note: 'Configured' },
    },
    now,
  });

  it('cites Jira issues and Confluence pages when asked what is putting the project at risk', () => {
    const resp = generateDeliveryAnswer('What is putting this project at risk?', analysis);
    expect(resp.verifiedFacts.length).toBeGreaterThan(0);
    expect(resp.citations.some((c) => c.type === 'jira_issue')).toBe(true);
    expect(resp.recommendedNextSteps.length).toBeGreaterThan(0);
  });

  it('answers specific Jira issue key questions accurately and flags unknown keys', () => {
    const known = generateDeliveryAnswer('Tell me about CORE-102', analysis);
    expect(known.answer).toContain('CORE-102');
    expect(known.citations.some((c) => c.label === 'CORE-102')).toBe(true);

    const unknown = generateDeliveryAnswer('Tell me about CORE-9999', analysis);
    expect(unknown.answer).toContain('could not find CORE-9999');
    expect(unknown.citations).toHaveLength(0);
  });

  it('reports insufficient data transparently on empty projects', () => {
    const emptyAnalysis = evaluateProjectRisks({
      project: { id: '1', key: 'EMPTY', name: 'Empty Project' },
      versions: [],
      issues: [],
      confluenceDocs: [],
      dataSource: 'live',
      integrationStatus: {
        jira: { connected: true, message: 'Connected' },
        confluence: { connected: false, accessibleDocsCount: 0, message: 'Confluence unavailable' },
        rovo: { configured: false, agentKey: 'flowguard-delivery-agent', note: 'Unavailable' },
      },
      now,
    });

    const resp = generateDeliveryAnswer('What is blocking delivery?', emptyAnalysis);
    expect(resp.answer).toContain('not enough Jira data');
    expect(resp.unknownsOrAssumptions.some((u) => u.includes('Confluence'))).toBe(true);
  });
});
