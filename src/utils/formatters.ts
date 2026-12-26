export type DisplayUnit = 'auto' | 'crores' | 'lakhs';

/**
 * Formats a value stored in INR Lakhs using Indian numbering conventions.
 */
export function formatIndianLakhs(
  lakhs: number | null | undefined,
  mode: DisplayUnit = 'auto',
  options?: { signed?: boolean; compact?: boolean }
): string {
  if (lakhs === null || lakhs === undefined || !Number.isFinite(lakhs)) {
    return '—';
  }

  const abs = Math.abs(lakhs);
  const sign = lakhs < 0 ? '-' : options?.signed && lakhs > 0 ? '+' : '';

  const useCrores =
    mode === 'crores' || (mode === 'auto' && abs >= 100);

  if (useCrores) {
    const crores = abs / 100;
    const formatted = crores.toLocaleString('en-IN', {
      minimumFractionDigits: crores >= 10 ? 2 : 2,
      maximumFractionDigits: 2,
    });
    return `${sign}₹${formatted} ${options?.compact ? 'Cr' : 'Cr'}`;
  }

  if (mode === 'auto' && abs > 0 && abs < 1) {
    const rupees = abs * 100_000;
    const formatted = Math.round(rupees).toLocaleString('en-IN');
    return `${sign}₹${formatted}`;
  }

  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}₹${formatted} L`;
}

/**
 * Formats an exact INR rupee amount with Indian comma grouping (e.g. ₹1,20,00,000).
 */
export function formatExactRupees(rupees: number | null | undefined): string {
  if (rupees === null || rupees === undefined || !Number.isFinite(rupees)) {
    return '—';
  }
  const sign = rupees < 0 ? '-' : '';
  return `${sign}₹${Math.abs(Math.round(rupees)).toLocaleString('en-IN')}`;
}

export function formatPercent(value: number | null | undefined, signed = false): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const sign = value > 0 && signed ? '+' : '';
  return `${sign}${value.toFixed(1)}%`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDisplayDate(isoDate: string | null | undefined): string {
  if (!isoDate) return 'Invalid date';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11) return isoDate;
  return `${day} ${MONTHS[monthIdx]} ${year}`;
}

export function formatListWithAnd(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}
