import { isDate, money, parseAmount, summarize, type MoneyEntry } from '../owner';

const entry = (date: string, category: string, amount: number): MoneyEntry => ({ id: 1, date, category, amount, party: null, note: null });

describe('summarize', () => {
  const today = new Date(2026, 11, 9); // Dec 9, 2026
  const entries = [
    entry('2026-12-02', 'AI tools (Claude)', 20),
    entry('2026-10-15', 'AI tools (Claude)', 87.11),
    entry('2026-11-01', 'Domains & email', 0.1),
    entry('2026-11-20', 'Domains & email', 0.2),
    entry('2025-06-01', 'Other', 5),
    entry('2026-12-01', 'Coffee', 4),
  ];
  const s = summarize(entries, ['AI tools (Claude)', 'Domains & email', 'Insurance', 'Other'], today);

  it('totals this month, this year and all time per category', () => {
    expect(s.rows.find((r) => r.category === 'AI tools (Claude)')).toEqual({ category: 'AI tools (Claude)', month: 20, year: 107.11, allTime: 107.11 });
    expect(s.rows.find((r) => r.category === 'Domains & email')?.year).toBe(0.3);
    expect(s.total).toEqual({ month: 24, year: 111.41, allTime: 116.41 });
  });

  it('keeps empty usual categories and adds new ones before Other', () => {
    expect(s.rows.map((r) => r.category)).toEqual(['AI tools (Claude)', 'Domains & email', 'Insurance', 'Coffee', 'Other']);
    expect(s.rows.find((r) => r.category === 'Insurance')?.allTime).toBe(0);
  });

  it('gives the last 12 months, oldest first', () => {
    expect(s.byMonth).toHaveLength(12);
    expect(s.byMonth[0].key).toBe('2026-01');
    expect(s.byMonth[11]).toEqual({ key: '2026-12', label: 'Dec', amount: 24 });
    expect(s.byMonth[10].amount).toBe(0.3);
  });
});

describe('money and amounts', () => {
  it('formats like the Unbuilt owner page', () => {
    expect(money(0)).toBe('$0');
    expect(money(20)).toBe('$20');
    expect(money(276.21)).toBe('$276.21');
    expect(money(1234.5)).toBe('$1,234.50');
    expect(money(-276.21)).toBe('-$276.21');
  });

  it('reads typed amounts', () => {
    expect(parseAmount('$12.99')).toBe(12.99);
    expect(parseAmount('1,200')).toBe(1200);
    expect(parseAmount('12,99')).toBe(12.99);
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('0')).toBeNull();
    expect(parseAmount('1.234')).toBeNull();
  });

  it('checks dates', () => {
    expect(isDate('2026-12-09')).toBe(true);
    expect(isDate('2026-02-30')).toBe(false);
    expect(isDate('12/09/2026')).toBe(false);
  });
});
