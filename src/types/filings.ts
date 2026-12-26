export type UnitType = 'rupees' | 'lakhs' | 'crores' | string;

export interface RawFiling {
  id?: string;
  form?: string;
  filed?: string;
  financial_year?: string | null;
  unit?: UnitType;
  revenue?: number;
  profit?: number;
  directors?: string[];
  capital_inr?: number;
  shareholders?: number;
  shares?: number;
  raised_inr?: number;
  lender?: string;
  amount_inr?: number;
  name?: string;
  note?: string;
  [key: string]: unknown;
}

export interface RawCompanyPayload {
  note?: string;
  company?: string;
  filings?: RawFiling[];
}

export type IssueSeverity = 'critical' | 'warning' | 'info';

export type IssueCategory =
  | 'duplicate'
  | 'date_format'
  | 'revised_filing'
  | 'missing_year'
  | 'unit_mismatch'
  | 'mixed_units'
  | 'chronology_conflict'
  | 'unsorted_records'
  | 'compliance_gap'
  | 'invalid_record';

export interface DataIssue {
  id: string;
  severity: IssueSeverity;
  category: IssueCategory;
  title: string;
  affectedIds: string[];
  financialYear?: string;
  problem: string;
  impact: string;
  handling: string;
  rawEvidence?: string;
}

export type FilingStatus = 'active' | 'duplicate' | 'superseded' | 'flagged' | 'invalid';

export interface NormalizedFiling {
  uid: string;
  rawIndex: number;
  id: string;
  form: string;
  rawFiled: string;
  parsedDateISO: string | null;
  dateFormatUsed: 'iso' | 'dmy' | 'invalid';
  financialYear: string;
  isInferredFY: boolean;
  status: FilingStatus;
  statusReason?: string;
  hasUnitFix?: boolean;
  unit?: string;
  revenueLakhs?: number;
  profitLakhs?: number;
  normalizedRevenueLakhs?: number;
  normalizedProfitLakhs?: number;
  capitalLakhs?: number;
  raisedLakhs?: number;
  loanAmountLakhs?: number;
  directors?: string[];
  name?: string;
  shareholders?: number;
  shares?: number;
  lender?: string;
  note?: string;
  raw: RawFiling;
}

export interface YearFinancials {
  financialYear: string;
  startYear: number;
  isMissingAccounts: boolean;
  authoritativeFilingId?: string;
  supersededFilingId?: string;
  filedDateISO?: string;
  rawRevenueLakhs: number | null;
  rawProfitLakhs: number | null;
  normalizedRevenueLakhs: number | null;
  normalizedProfitLakhs: number | null;
  isRevised: boolean;
  revisionDeltaRevenueLakhs?: number;
  revisionDeltaProfitLakhs?: number;
  hasUnitAnomaly: boolean;
  unitAnomalyNote?: string;
  originalUnit?: string;
  shareholders?: number;
  hasAnnualReturn: boolean;
}

export interface StoryChapter {
  financialYear: string;
  startYear: number;
  headline: string;
  summary: string;
  tags: string[];
  events: NormalizedFiling[];
  financials?: YearFinancials;
  directorsAtEnd: string[];
  isGapYear: boolean;
  hasWarning: boolean;
}

export interface LoanSummary {
  lender: string;
  amountLakhs: number;
  registeredDateISO?: string;
  registeredId?: string;
  repaidDateISO?: string;
  repaidId?: string;
  status: 'active' | 'repaid' | 'disputed';
  note: string;
}

export interface CompanyParseResult {
  state: 'ok' | 'empty' | 'error';
  errorTitle?: string;
  errorMessage?: string;
  errorHint?: string;
  companyName: string;
  sourceNote?: string;
  rawCount: number;
  cleanCount: number;
  years: YearFinancials[];
  chapters: StoryChapter[];
  filings: NormalizedFiling[];
  issues: DataIssue[];
  loans: LoanSummary[];
  currentDirectors: string[];
  founders: string[];
  initialCapitalLakhs: number | null;
  totalEquityRaisedLakhs: number;
  latestShareholders: number | null;
  incorporationDateISO: string | null;
}
