// Money sums for the Owner page. Pure functions, so they are easy to test.

export interface MoneyEntry {
  id: number;
  /** YYYY-MM-DD: when it was received or paid. */
  date: string;
  category: string;
  amount: number;
  /** Who paid us, or who we paid. */
  party: string | null;
  note: string | null;
}

export const INCOME_CATEGORIES = ['Sponsorships', 'Advertising', 'Affiliate links', 'Donations & tips', 'Other'];

export const EXPENSE_CATEGORIES = [
  'AI tools (Claude)',
  'Hosting & data (Supabase, web hosting)',
  'Data feeds (TMDB, TheSportsDB)',
  'App stores (Apple, Google Play)',
  'Domains & email',
  'LLC & state filings',
  'Insurance',
  'Attorney & accountant',
  'Marketing',
  'Other',
];

export interface CategoryTotals {
  category: string;
  month: number;
  year: number;
  allTime: number;
}

export interface MoneySummary {
  rows: CategoryTotals[];
  total: { month: number; year: number; allTime: number };
  /** The last 12 months, oldest first, with a short label like "Nov". */
  byMonth: { key: string; label: string; amount: number }[];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const cents = (n: number) => Math.round(n * 100);

/**
 * Totals per category for this month, this year and all time, plus the last
 * 12 months. The usual categories always show (at $0), and any other
 * category in the data is added before "Other".
 */
export function summarize(entries: MoneyEntry[], categories: string[], today = new Date()): MoneySummary {
  const yyyy = String(today.getFullYear());
  const yyyymm = `${yyyy}-${String(today.getMonth() + 1).padStart(2, '0')}`;

  const names = [...categories];
  for (const e of entries) {
    if (!names.includes(e.category)) {
      const other = names.indexOf('Other');
      names.splice(other === -1 ? names.length : other, 0, e.category);
    }
  }

  // Sum in cents so $0.10 + $0.20 stays $0.30.
  const sums = new Map(names.map((c) => [c, { month: 0, year: 0, allTime: 0 }]));
  const months = new Map<string, number>();
  for (const e of entries) {
    const s = sums.get(e.category)!;
    const c = cents(e.amount);
    s.allTime += c;
    if (e.date.startsWith(yyyy)) s.year += c;
    if (e.date.startsWith(yyyymm)) s.month += c;
    const key = e.date.slice(0, 7);
    months.set(key, (months.get(key) ?? 0) + c);
  }

  const rows = names.map((category) => {
    const s = sums.get(category)!;
    return { category, month: s.month / 100, year: s.year / 100, allTime: s.allTime / 100 };
  });
  const total = rows.reduce(
    (t, r) => ({ month: t.month + cents(r.month), year: t.year + cents(r.year), allTime: t.allTime + cents(r.allTime) }),
    { month: 0, year: 0, allTime: 0 },
  );

  const byMonth = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    byMonth.push({ key, label: MONTHS[d.getMonth()], amount: (months.get(key) ?? 0) / 100 });
  }

  return { rows, total: { month: total.month / 100, year: total.year / 100, allTime: total.allTime / 100 }, byMonth };
}

/** $1,234.50, or $20 for whole dollars, like the Unbuilt owner page. */
export function money(n: number): string {
  const whole = Math.round(n * 100) % 100 === 0;
  return (
    (n < 0 ? '-$' : '$') +
    Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })
  );
}

/** Reads "$12.34", "12,34" or "1,200" as a number of dollars, or null. */
export function parseAmount(text: string): number | null {
  let t = text.replace(/[$\s]/g, '');
  // A comma with exactly two digits after it is a decimal comma.
  if (/^\d+,\d{2}$/.test(t)) t = t.replace(',', '.');
  t = t.replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n > 0 && n < 1e10 ? n : null;
}

/** Checks a YYYY-MM-DD date typed on the form. */
export function isDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(text);
}

export function todayISO(today = new Date()): string {
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}
