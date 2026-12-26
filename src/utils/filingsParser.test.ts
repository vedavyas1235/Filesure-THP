import { describe, expect, it } from 'vitest';
import defaultFilings from '../data/filings.json';
import { parseCompanyFilings, parseFilingDate } from './filingsParser';
import {
  createVeryLongStressJSON,
  EMPTY_FILINGS_JSON,
  EMPTY_RECORDS_JSON,
  WRONG_MALFORMED_JSON,
  WRONG_STRUCTURE_JSON,
} from './stressTestPresets';

describe('parseFilingDate', () => {
  it('parses ISO and DD/MM/YYYY formats and rejects impossible calendar dates', () => {
    expect(parseFilingDate('2019-10-29')).toEqual({ iso: '2019-10-29', format: 'iso' });
    expect(parseFilingDate('29/10/2019')).toEqual({ iso: '2019-10-29', format: 'dmy' });
    expect(parseFilingDate('2020-02-30')).toEqual({ iso: null, format: 'invalid' });
    expect(parseFilingDate('not-a-date')).toEqual({ iso: null, format: 'invalid' });
  });
});

describe('parseCompanyFilings on Tarangini dataset', () => {
  const result = parseCompanyFilings(defaultFilings);

  it('parses company metadata and normalizes all 9 continuous financial years (2016-17 to 2024-25)', () => {
    expect(result.state).toBe('ok');
    expect(result.companyName).toBe('Tarangini Packaging Private Limited');
    expect(result.years.map((y) => y.financialYear)).toEqual([
      '2016-17',
      '2017-18',
      '2018-19',
      '2019-20',
      '2020-21',
      '2021-22',
      '2022-23',
      '2023-24',
      '2024-25',
    ]);
  });

  it('deduplicates S1081 (mixed DD/MM/YYYY vs ISO date) without double counting', () => {
    const s1081Rows = result.filings.filter((f) => f.id === 'S1081');
    expect(s1081Rows).toHaveLength(2);
    expect(s1081Rows.filter((f) => f.status === 'active')).toHaveLength(1);
    expect(s1081Rows.filter((f) => f.status === 'duplicate')).toHaveLength(1);

    const fy1819 = result.years.find((y) => y.financialYear === '2018-19');
    expect(fy1819?.normalizedRevenueLakhs).toBeCloseTo(214.7, 2);
  });

  it('marks FY 2020-21 as missing accounts while preserving board transition', () => {
    const fy2021 = result.years.find((y) => y.financialYear === '2020-21');
    expect(fy2021?.isMissingAccounts).toBe(true);
    expect(fy2021?.normalizedRevenueLakhs).toBeNull();

    const ch2021 = result.chapters.find((c) => c.financialYear === '2020-21');
    expect(ch2021?.directorsAtEnd).toEqual(['Meera Joshi', 'Farah Khan']);
  });

  it('selects revised accounts S1171 over S1166 for FY 2021-22 and records delta', () => {
    const fy2122 = result.years.find((y) => y.financialYear === '2021-22');
    expect(fy2122?.authoritativeFilingId).toBe('S1171');
    expect(fy2122?.supersededFilingId).toBe('S1166');
    expect(fy2122?.normalizedRevenueLakhs).toBeCloseTo(412.9, 2);
    expect(fy2122?.normalizedProfitLakhs).toBeCloseTo(29.8, 2);
    expect(fy2122?.revisionDeltaRevenueLakhs).toBeCloseTo(10.0, 2);
    expect(fy2122?.revisionDeltaProfitLakhs).toBeCloseTo(-1.7, 2);
  });

  it('detects probable unit mislabeling on FY 2023-24 (S1239) and provides both raw and normalized values', () => {
    const fy2324 = result.years.find((y) => y.financialYear === '2023-24');
    expect(fy2324?.hasUnitAnomaly).toBe(true);
    expect(fy2324?.rawRevenueLakhs).toBeCloseTo(8.91, 2);
    expect(fy2324?.normalizedRevenueLakhs).toBeCloseTo(891, 2);
    expect(fy2324?.normalizedProfitLakhs).toBeCloseTo(77, 2);
  });

  it('flags chronological contradiction on Sample Bank loan (repaid 2019-06-30 < registered 2020-01-20)', () => {
    expect(result.loans).toHaveLength(1);
    expect(result.loans[0].status).toBe('disputed');
    expect(result.issues.some((i) => i.category === 'chronology_conflict')).toBe(true);
  });

  it('normalizes rupees, lakhs, and crores consistently', () => {
    const fy1617 = result.years.find((y) => y.financialYear === '2016-17');
    const fy2223 = result.years.find((y) => y.financialYear === '2022-23');
    const fy2425 = result.years.find((y) => y.financialYear === '2024-25');
    expect(fy1617?.normalizedRevenueLakhs).toBeCloseTo(18.4, 2);
    expect(fy1617?.normalizedProfitLakhs).toBeCloseTo(-3.1, 2);
    expect(fy2223?.normalizedRevenueLakhs).toBeCloseTo(638, 2);
    expect(fy2425?.normalizedRevenueLakhs).toBeCloseTo(1124.6, 2);
  });
});

describe('Edge cases: empty, wrong, and very long inputs', () => {
  it('handles empty string and empty filings array gracefully', () => {
    const emptyStr = parseCompanyFilings(EMPTY_FILINGS_JSON);
    expect(emptyStr.state).toBe('empty');

    const emptyArr = parseCompanyFilings(EMPTY_RECORDS_JSON);
    expect(emptyArr.state).toBe('empty');
    expect(emptyArr.companyName).toBe('Naya Venture Private Limited');
  });

  it('handles malformed JSON and wrong JSON root types with clear errors', () => {
    const badJson = parseCompanyFilings(WRONG_MALFORMED_JSON);
    expect(badJson.state).toBe('error');
    expect(badJson.errorTitle).toContain('Invalid JSON');

    const wrongRoot = parseCompanyFilings(WRONG_STRUCTURE_JSON);
    expect(wrongRoot.state).toBe('error');
    expect(wrongRoot.errorTitle).toContain('Unexpected JSON root');
  });

  it('handles partially corrupted records inside valid filings array without crashing', () => {
    const partial = parseCompanyFilings(
      JSON.stringify({
        company: 'Mixed Quality Ltd',
        filings: [
          { id: 'A1', form: 'Accounts', filed: 'bad-date', financial_year: '2023-24', unit: 'lakhs', revenue: 'oops' },
          { id: 'A2', form: 'Accounts', filed: '2024-10-30', financial_year: '2023-24', unit: 'lakhs', revenue: 120, profit: 14 },
        ],
      })
    );
    expect(partial.state).toBe('ok');
    expect(partial.years[0].normalizedRevenueLakhs).toBe(120);
    expect(partial.issues.some((i) => i.category === 'invalid_record')).toBe(true);
  });

  it('handles very long company names, director titles, notes, and 40+ filings', () => {
    const longRes = parseCompanyFilings(createVeryLongStressJSON());
    expect(longRes.state).toBe('ok');
    expect(longRes.companyName.length).toBeGreaterThan(100);
    expect(longRes.years.length).toBe(13);
    expect(longRes.issues.some((i) => i.category === 'missing_year')).toBe(true);
  });

  it('produces zero hardcoded Tarangini dates/IDs and formats float evidence cleanly on other companies', () => {
    const other = parseCompanyFilings(
      JSON.stringify({
        company: 'Kaveri Test Engineering Pvt Ltd',
        filings: [
          { id: 'K1', form: 'Incorporation', filed: '2010-05-01', directors: ['A', 'B'], capital_inr: 500000 },
          { id: 'K2', form: 'Accounts', filed: '2011-10-20', financial_year: '2010-11', unit: 'lakhs', revenue: 100, profit: -5 },
          { id: 'K3', form: 'Accounts', filed: '2012-10-20', financial_year: '2011-12', unit: 'lakhs', revenue: 148, profit: 12 },
          // Skip 2012-13 intentionally
          { id: 'K4', form: 'Accounts', filed: '2014-10-20', financial_year: '2013-14', unit: 'crores', revenue: 4.5, profit: 5.1 },
          { id: 'K5', form: 'Accounts', filed: '2014-12-20', financial_year: '2013-14', unit: 'crores', revenue: 4.8, profit: 5.3, note: 'Revised' },
          { id: 'K6', form: 'Loan registered', filed: '2015-02-01', lender: 'HDFC Bank', amount_inr: 5000000 },
          { id: 'K7', form: 'Loan repaid', filed: '2014-08-01', lender: 'HDFC Bank', amount_inr: 5000000 },
        ],
      })
    );

    expect(other.state).toBe('ok');
    const serialized = JSON.stringify({ chapters: other.chapters, issues: other.issues });
    expect(serialized).not.toContain('S1171');
    expect(serialized).not.toContain('2020-21');
    expect(serialized).not.toContain('509.9999');
    expect(serialized).not.toContain('5×');
    expect(serialized).toContain('510L');
  });

  it('handles missing/null filings, stringified numbers, zero revenue, unknown forms, and Oxford comma founders', () => {
    expect(parseCompanyFilings('{}').state).toBe('error');
    expect(parseCompanyFilings('{"company":"Test Co"}').state).toBe('error');
    expect(parseCompanyFilings('{"filings":null}').state).toBe('error');

    const edge = parseCompanyFilings(
      JSON.stringify({
        company: 'Zero & Stringified Co',
        filings: [
          {
            id: 'Z1',
            form: 'Incorporation',
            filed: '2024-04-10',
            directors: ['Rajeshwar Kulkarni', 'Sunita Kulkarni', 'Mohanlal Deshpande'],
            capital_inr: '100000',
          },
          {
            id: 'Z2',
            form: 'Accounts',
            filed: '2025-10-30',
            financial_year: '2024-25',
            unit: null,
            revenue: '0',
            profit: null,
          },
          {
            id: 'Z3',
            form: 'Custom Board Resolution',
            filed: '2025-01-15',
            note: 'Approved factory lease',
          },
          {
            id: 'Z4',
            form: 'Accounts',
            filed: '',
            financial_year: '2024-25',
            revenue: 50,
            profit: 5,
          },
        ],
      })
    );

    expect(edge.state).toBe('ok');
    expect(edge.initialCapitalLakhs).toBe(1);
    expect(edge.years[0].rawRevenueLakhs).toBe(0);
    expect(edge.chapters[0].summary).toContain(
      'Rajeshwar Kulkarni, Sunita Kulkarni, and Mohanlal Deshpande'
    );
    expect(edge.filings.some((f) => f.form === 'Custom Board Resolution' && f.status === 'active')).toBe(true);
    expect(edge.filings.some((f) => f.id === 'Z4' && f.status === 'invalid')).toBe(true);
  });
});
