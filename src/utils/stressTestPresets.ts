import defaultFilings from '../data/filings.json';

export const DEFAULT_FILINGS_JSON = JSON.stringify(defaultFilings, null, 2);

export const EMPTY_FILINGS_JSON = '';

export const EMPTY_RECORDS_JSON = JSON.stringify(
  {
    company: 'Naya Venture Private Limited',
    filings: [],
  },
  null,
  2
);

export const WRONG_MALFORMED_JSON = `{
  "company": "Broken Records Pvt Ltd",
  "filings": [
    { "id": "B01", "form": "Accounts", "filed": "not-a-date", "financial_year": "2023-24", "unit": "lakhs", "revenue": "N/A" },
    { "id": "B02", "form": "Accounts", "filed": "2024-10-30", "financial_year": "2023-24", "unit": "lakhs", "revenue": 142.5, "profit": 12.1 }
  ]`; // intentionally missing closing bracket to test syntax errors

export const WRONG_STRUCTURE_JSON = JSON.stringify(
  [
    { id: 'X1', form: 'Accounts', revenue: 100 },
    { id: 'X2', form: 'Accounts', revenue: 200 },
  ],
  null,
  2
);

export function createVeryLongStressJSON(): string {
  const longCompany =
    'Sri Venkateshwara Precision Industrial Automation & Sustainable Packaging Solutions Private Limited (Unit II — Special Economic Zone Division, Bengaluru & Pune Manufacturing Corridor)';
  const longDirectorA =
    'Dr. Balasubramanian Venkataramana Krishnamoorthy-Choudhary (Managing Director & Compliance Officer)';
  const longDirectorB =
    'Smt. Padmavathi Narayanan-Subramanian (Executive Director, Operations & Regulatory Affairs)';

  const filings: Record<string, unknown>[] = [
    {
      id: 'L1000',
      form: 'Incorporation',
      filed: '2012-05-14',
      financial_year: null,
      directors: [longDirectorA, longDirectorB],
      capital_inr: 2500000,
    },
  ];

  // Generate 13 years of accounts + annual returns + lots of filings (60+ rows) with very long notes
  for (let i = 0; i < 13; i++) {
    const startYear = 2012 + i;
    const fy = `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
    const filedYear = startYear + 1;
    const revLakhs = Math.round((45 * Math.pow(1.28, i) + i * 12) * 10) / 10;
    const profLakhs =
      i === 8
        ? -18.4
        : Math.round(revLakhs * (0.06 + (i % 4) * 0.015) * 10) / 10;

    if (i === 7) {
      // Intentional missing year in stress test too
      continue;
    }

    filings.push({
      id: `L${1010 + i * 4}`,
      form: 'Accounts',
      filed: `${filedYear}-10-28`,
      financial_year: fy,
      unit: 'lakhs',
      revenue: revLakhs,
      profit: profLakhs,
      note:
        i % 3 === 0
          ? 'Audited standalone and consolidated financial statements approved at Annual General Meeting held at registered office with statutory auditor remarks regarding inventory valuation and multi-state GST input credit reconciliation across Karnataka and Maharashtra plants.'
          : undefined,
    });

    filings.push({
      id: `L${1011 + i * 4}`,
      form: 'Annual return',
      filed: `${filedYear}-11-25`,
      financial_year: fy,
      shareholders: 2 + Math.floor(i / 2),
    });

    if (i % 2 === 1) {
      filings.push({
        id: `L${1012 + i * 4}`,
        form: 'Share allotment',
        filed: `${startYear}-09-12`,
        financial_year: null,
        shares: 5000 * (i + 1),
        raised_inr: 1500000 * (i + 1),
      });
    }
  }

  return JSON.stringify(
    {
      note: 'Generated stress-test dataset with long entity names, long director titles, long audit notes, and 40+ filings across 13 years.',
      company: longCompany,
      filings,
    },
    null,
    2
  );
}
