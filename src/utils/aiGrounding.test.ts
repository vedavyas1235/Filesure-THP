import { describe, expect, it } from 'vitest';
import defaultFilings from '../data/filings.json';
import { parseCompanyFilings } from './filingsParser';
import { buildCompanySystemPrompt } from './aiGrounding';

describe('buildCompanySystemPrompt', () => {
  it('grounds the AI prompt with all key company facts and audit anomalies', () => {
    const parsed = parseCompanyFilings(defaultFilings);
    const prompt = buildCompanySystemPrompt(parsed, {
      fixUnitAnomaly: true,
      displayUnit: 'auto',
      voiceOptimized: false,
    });

    expect(prompt).toContain('Tarangini Packaging Private Limited');
    expect(prompt).toContain('S1081');
    expect(prompt).toContain('S1166');
    expect(prompt).toContain('S1171');
    expect(prompt).toContain('S1190');
    expect(prompt).toContain('S1239');
    expect(prompt).toContain('2020-21: MISSING ACCOUNTS');
    expect(prompt).toContain('Meera Joshi');
    expect(prompt).toContain('Farah Khan');
  });

  it('adds voice conciseness instructions when voiceOptimized is true', () => {
    const parsed = parseCompanyFilings(defaultFilings);
    const prompt = buildCompanySystemPrompt(parsed, {
      fixUnitAnomaly: true,
      displayUnit: 'auto',
      voiceOptimized: true,
    });

    expect(prompt).toContain('VOICE MODE ACTIVE');
  });
});
