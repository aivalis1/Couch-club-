import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Text, View, useWindowDimensions } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { Pressable } from '@/components/TvPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chip } from '@/components/Chip';
import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  isDate,
  money,
  parseAmount,
  summarize,
  todayISO,
  type MoneyEntry,
  type MoneySummary,
} from '@/lib/owner';
import { useIsOwner, useLedger, useLedgerActions, useOwnerStats, type Ledger, type OwnerStats } from '@/lib/ownerApi';
import { colors, depth, spacing, themed } from '@/lib/theme';
import { PAGE_MAX } from '@/lib/layout';

/**
 * The owner's back office, like the Owner tab on Unbuilt: money in and out
 * by category and month, sign-ups and usage, a by-person table and the
 * latest activity. Only the owner's account can open it; the database
 * refuses everyone else, whatever the app shows.
 */
export default function OwnerScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const owner = useIsOwner();
  const ok = owner.data === true;
  const income = useLedger('income', ok);
  const expenses = useLedger('expenses', ok);
  const stats = useOwnerStats(ok);

  if (owner.isLoading) {
    return (
      <View style={[styles.screen, styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  if (!ok) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <ScreenHeader title="Owner" />
        <View style={styles.body}>
          <Notice text="This page is only for the owner of Couch Club." />
        </View>
      </View>
    );
  }

  const inSum = summarize(income.data ?? [], INCOME_CATEGORIES);
  const outSum = summarize(expenses.data ?? [], EXPENSE_CATEGORIES);
  const loadError = income.error ?? expenses.error ?? stats.error;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScreenHeader title="Owner" subtitle="Only you can see this page" />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + spacing.xl }]}>
        {loadError ? <Notice text={errorText(loadError)} tone="error" /> : null}

        <Section title="At a glance">
          <Glance stats={stats.data} income={inSum} expenses={outSum} />
        </Section>

        <Section title={`Sign-ups${stats.data?.signups ? ` · ${stats.data.signups.length}` : ''}`}>
          <Card title="Everyone who signed up · newest first">
            <SignUps stats={stats.data} />
            <Text style={styles.footnote}>Couch Club is free, so this is every account. Your own isn’t listed.</Text>
          </Card>
        </Section>

        <Section title="Usage">
          {stats.data?.usage.length ? (
            <View style={styles.cards}>
              {stats.data.usage.map((u) => (
                <StatCard key={u.kind} label={u.kind} value={String(u.all)} note={`${u.month} this month`} />
              ))}
            </View>
          ) : (
            <Text style={styles.muted}>{stats.isLoading ? 'Loading…' : 'Nothing yet. Your own use isn’t counted.'}</Text>
          )}
        </Section>

        <Section title="Income by category">
          <Pair wide={wide}>
            <Card title="Received">
              <MoneyTable summary={inSum} />
              <Text style={styles.footnote}>Add a row below for each payment that comes in.</Text>
            </Card>
            <Card title="Income by month · last 12">
              <MonthBars summary={inSum} />
            </Card>
          </Pair>
        </Section>

        <Section title="Expenses by category">
          <Pair wide={wide}>
            <Card title="Paid">
              <MoneyTable summary={outSum} />
            </Card>
            <Card title="Expenses by month · last 12">
              <MonthBars summary={outSum} />
            </Card>
          </Pair>
        </Section>

        <Section title="Add income or an expense">
          <Pair wide={wide}>
            <Card title="New entry">
              <EntryForm />
            </Card>
            <Card title="Recent entries">
              <RecentEntries income={income.data ?? []} expenses={expenses.data ?? []} />
            </Card>
          </Pair>
        </Section>

        <Section title="People">
          <Pair wide={wide}>
            <Card title="By person">
              <ByPerson stats={stats.data} />
              <Text style={styles.footnote}>Signed-in people only; your own use isn’t counted.</Text>
            </Card>
            <Card title="Latest activity">
              <Latest stats={stats.data} />
            </Card>
          </Pair>
        </Section>
      </ScrollView>
    </View>
  );
}

function Glance({ stats, income, expenses }: { stats?: OwnerStats; income: MoneySummary; expenses: MoneySummary }) {
  // Average monthly spend so far this year, like Unbuilt's "running ≈ $x/mo".
  const monthsSoFar = new Date().getMonth() + 1;
  const n = (v: number | undefined) => (v === undefined ? '…' : String(v));
  return (
    <View style={styles.cards}>
      <StatCard label="Accounts" value={n(stats?.people)} note={stats ? `+${stats.people_7d} this week · +${stats.people_30d} in 30 days` : ''} />
      <StatCard label="Active · 7 days" value={n(stats?.active_7d)} note={stats ? `${stats.active_30d} in 30 days` : ''} />
      <StatCard label="Friendships" value={n(stats?.friendships)} note="accepted friend requests" />
      <StatCard label="Income this month" value={money(income.total.month)} note={`${money(income.total.year)} this year`} />
      <StatCard
        label="Expenses this month"
        value={money(expenses.total.month)}
        note={`${money(expenses.total.year)} this year · running ≈${money(Math.round((expenses.total.year / monthsSoFar) * 100) / 100)}/mo`}
      />
      <StatCard
        label="Profit this month"
        value={money(income.total.month - expenses.total.month)}
        note={`${money(income.total.year - expenses.total.year)} this year`}
      />
    </View>
  );
}

function MoneyTable({ summary }: { summary: MoneySummary }) {
  const showBars = useWindowDimensions().width >= 600;
  const top = Math.max(...summary.rows.map((r) => r.allTime), 0);
  return (
    <View>
      <View style={[styles.tr, styles.thead]}>
        <Text style={[styles.th, styles.catCol]}>Category</Text>
        <Text style={[styles.th, styles.num]}>This month</Text>
        <Text style={[styles.th, styles.num]}>This year</Text>
        <Text style={[styles.th, styles.num]}>All time</Text>
        {showBars ? <View style={styles.barCol} /> : null}
      </View>
      {summary.rows.map((r) => (
        <View key={r.category} style={styles.tr}>
          <Text style={[styles.td, styles.catCol]}>{r.category}</Text>
          <Text style={[styles.td, styles.num]}>{money(r.month)}</Text>
          <Text style={[styles.td, styles.num]}>{money(r.year)}</Text>
          <Text style={[styles.td, styles.num]}>{money(r.allTime)}</Text>
          {showBars ? (
            <View style={styles.barCol}>
              <View style={[styles.hbar, { width: `${top ? Math.max(3, (r.allTime / top) * 100) : 3}%` }]} />
            </View>
          ) : null}
        </View>
      ))}
      <View style={[styles.tr, styles.totalRow]}>
        <Text style={[styles.td, styles.bold, styles.catCol]}>Total</Text>
        <Text style={[styles.td, styles.bold, styles.num]}>{money(summary.total.month)}</Text>
        <Text style={[styles.td, styles.bold, styles.num]}>{money(summary.total.year)}</Text>
        <Text style={[styles.td, styles.bold, styles.num]}>{money(summary.total.allTime)}</Text>
        {showBars ? <View style={styles.barCol} /> : null}
      </View>
    </View>
  );
}

function MonthBars({ summary }: { summary: MoneySummary }) {
  // Start at the first month with money in it, like Unbuilt does.
  const first = summary.byMonth.findIndex((m) => m.amount > 0);
  if (first === -1) return <Text style={styles.muted}>Nothing yet.</Text>;
  const months = summary.byMonth.slice(first);
  const top = Math.max(...months.map((m) => m.amount));
  return (
    <View>
      <Text style={styles.axis}>{money(top)}</Text>
      <View style={styles.chart}>
        {months.map((m) => (
          <View key={m.key} style={styles.chartCol} accessible accessibilityLabel={`${m.label}: ${money(m.amount)}`}>
            <View style={[styles.vbar, { height: `${m.amount ? Math.max(2, (m.amount / top) * 100) : 0}%` }]} />
          </View>
        ))}
      </View>
      <View style={styles.chartLabels}>
        {months.map((m) => (
          <Text key={m.key} style={styles.chartLabel}>
            {m.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

function EntryForm() {
  const [ledger, setLedger] = useState<Ledger>('expenses');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [party, setParty] = useState('');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<{ text: string; tone: 'error' | 'success' } | null>(null);
  const actions = useLedgerActions(ledger);
  const categories = ledger === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const pick = (next: Ledger) => {
    setLedger(next);
    setCategory((next === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES)[0]);
    setMessage(null);
  };

  const save = () => {
    const value = parseAmount(amount);
    if (value === null) return setMessage({ text: 'Type an amount, like 20 or 12.99.', tone: 'error' });
    if (!isDate(date)) return setMessage({ text: 'Type the date as YYYY-MM-DD, like 2026-12-09.', tone: 'error' });
    actions.add.mutate(
      { date, category, amount: value, party, note },
      {
        onSuccess: () => {
          setMessage({ text: `Added ${money(value)} to ${category}.`, tone: 'success' });
          setAmount('');
          setParty('');
          setNote('');
        },
        onError: (err) => setMessage({ text: errorText(err), tone: 'error' }),
      },
    );
  };

  return (
    <View style={styles.form}>
      <View style={styles.chips}>
        <Chip label="Expense" on={ledger === 'expenses'} onPress={() => pick('expenses')} />
        <Chip label="Income" on={ledger === 'income'} onPress={() => pick('income')} />
      </View>
      <Text style={styles.label}>Category</Text>
      <View style={styles.chips}>
        {categories.map((c) => (
          <Chip key={c} label={c} on={category === c} onPress={() => setCategory(c)} />
        ))}
      </View>
      <View style={styles.formRow}>
        <View style={styles.grow}>
          <Text style={styles.label}>Amount ($)</Text>
          <TextField value={amount} onChangeText={setAmount} placeholder="20.00" keyboardType="decimal-pad" />
        </View>
        <View style={styles.grow}>
          <Text style={styles.label}>{ledger === 'income' ? 'Received' : 'Paid'} on</Text>
          <TextField value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" autoCapitalize="none" />
        </View>
      </View>
      <Text style={styles.label}>{ledger === 'income' ? 'From (optional)' : 'Paid to (optional)'}</Text>
      <TextField value={party} onChangeText={setParty} placeholder={ledger === 'income' ? 'Sponsor name' : 'Anthropic, Supabase…'} maxLength={120} />
      <Text style={styles.label}>Note (optional)</Text>
      <TextField value={note} onChangeText={setNote} placeholder="What it was for" maxLength={500} />
      {message ? <Notice text={message.text} tone={message.tone} /> : null}
      <FocusButton label={ledger === 'income' ? 'Add income' : 'Add expense'} variant="primary" busy={actions.add.isPending} onPress={save} style={styles.saveButton} />
    </View>
  );
}

function RecentEntries({ income, expenses }: { income: MoneyEntry[]; expenses: MoneyEntry[] }) {
  const removeIncome = useLedgerActions('income').remove;
  const removeExpense = useLedgerActions('expenses').remove;
  const [confirm, setConfirm] = useState<string | null>(null);
  const all = [
    ...income.map((e) => ({ ...e, ledger: 'income' as const })),
    ...expenses.map((e) => ({ ...e, ledger: 'expenses' as const })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
    .slice(0, 15);

  if (!all.length) return <Text style={styles.muted}>Nothing yet.</Text>;
  return (
    <View>
      {all.map((e) => {
        const key = `${e.ledger}-${e.id}`;
        const remove = e.ledger === 'income' ? removeIncome : removeExpense;
        return (
          <View key={key} style={styles.entry}>
            <View style={styles.grow}>
              <Text style={styles.td} numberOfLines={1}>
                {e.category}
                {e.party ? ` · ${e.party}` : ''}
              </Text>
              <Text style={styles.small} numberOfLines={1}>
                {shortDate(e.date)}
                {e.note ? ` · ${e.note}` : ''}
              </Text>
            </View>
            <Text style={[styles.td, styles.bold, e.ledger === 'income' ? styles.plus : null]}>
              {e.ledger === 'income' ? '+' : '−'}
              {money(e.amount)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={confirm === key ? 'Tap again to delete' : 'Delete'}
              onPress={() => {
                if (confirm !== key) return setConfirm(key);
                remove.mutate(e.id);
                setConfirm(null);
              }}
              hitSlop={8}
              style={styles.delete}
            >
              <Text style={[styles.small, confirm === key && styles.danger]}>{confirm === key ? 'Delete?' : '✕'}</Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

/** On a phone: the name and email across the card, with the numbers under them, so nothing is cut off or off to the side. */
function PersonFacts({ name, email, facts }: { name: string; email: string; facts: [label: string, value: string | number][] }) {
  return (
    <View style={styles.person}>
      <Text style={[styles.td, styles.bold]}>{name}</Text>
      <Text style={styles.small} selectable>
        {email}
      </Text>
      <View style={styles.facts}>
        {facts.map(([label, value]) => (
          <View key={label} style={styles.grow} accessible accessibilityLabel={`${label}: ${value}`}>
            <Text style={styles.td}>{value}</Text>
            <Text style={styles.small}>{label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function ByPerson({ stats }: { stats?: OwnerStats }) {
  const phone = useWindowDimensions().width < 600;
  if (!stats) return <Text style={styles.muted}>Loading…</Text>;
  if (!stats.by_user.length) return <Text style={styles.muted}>No one else yet.</Text>;
  if (phone) {
    return (
      <View>
        {stats.by_user.map((u, i) => (
          <PersonFacts
            key={`${u.email ?? u.name}-${i}`}
            name={u.name}
            email={u.email ?? 'No email'}
            facts={[
              ['Rows', u.rows],
              ['Posts', u.posts],
              ['Chats', u.chats],
              ['Friends', u.friends],
              ['Last', u.last ? shortDate(u.last) : '—'],
            ]}
          />
        ))}
      </View>
    );
  }
  return (
    <ScrollView horizontal contentContainerStyle={styles.slide}>
      <View style={styles.wideTable}>
        <View style={[styles.tr, styles.thead]}>
          <Text style={[styles.th, styles.personCol]}>Person</Text>
          <Text style={[styles.th, styles.smallNum]}>Rows</Text>
          <Text style={[styles.th, styles.smallNum]}>Posts</Text>
          <Text style={[styles.th, styles.smallNum]}>Chats</Text>
          <Text style={[styles.th, styles.smallNum]}>Friends</Text>
          <Text style={[styles.th, styles.dateCol]}>Last</Text>
        </View>
        {stats.by_user.map((u, i) => (
          <View key={`${u.email ?? u.name}-${i}`} style={styles.tr}>
            <View style={styles.personCol}>
              <Text style={styles.td}>
                {u.name}
              </Text>
              {u.email ? (
                <Text style={styles.small}>
                  {u.email}
                </Text>
              ) : null}
            </View>
            <Text style={[styles.td, styles.smallNum]}>{u.rows}</Text>
            <Text style={[styles.td, styles.smallNum]}>{u.posts}</Text>
            <Text style={[styles.td, styles.smallNum]}>{u.chats}</Text>
            <Text style={[styles.td, styles.smallNum]}>{u.friends}</Text>
            <Text style={[styles.td, styles.dateCol]}>{u.last ? shortDate(u.last) : '—'}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const VIA: Record<string, string> = { email: 'Email', apple: 'Apple', google: 'Google' };

function SignUps({ stats }: { stats?: OwnerStats }) {
  const phone = useWindowDimensions().width < 600;
  if (!stats) return <Text style={styles.muted}>Loading…</Text>;
  if (!stats.signups) return <Text style={styles.muted}>Sign-ups will show here once the database update is applied.</Text>;
  if (!stats.signups.length) return <Text style={styles.muted}>No one else yet.</Text>;
  if (phone) {
    return (
      <View>
        {stats.signups.map((u, i) => (
          <PersonFacts
            key={`${u.email ?? u.name}-${i}`}
            name={u.name}
            email={`${u.email ?? 'No email'}${u.confirmed ? '' : ' · not confirmed yet'}`}
            facts={[
              ['Signed up with', VIA[u.via] ?? u.via],
              ['Joined', shortDate(u.joined)],
              ['Last sign-in', u.last_sign_in ? shortDate(u.last_sign_in) : 'Never'],
            ]}
          />
        ))}
      </View>
    );
  }
  return (
    <ScrollView horizontal contentContainerStyle={styles.slide}>
      <View style={styles.wideTable}>
        <View style={[styles.tr, styles.thead]}>
          <Text style={[styles.th, styles.emailCol]}>Person · email</Text>
          <Text style={[styles.th, styles.viaCol]}>Signed up with</Text>
          <Text style={[styles.th, styles.dateCol]}>Joined</Text>
          <Text style={[styles.th, styles.seenCol]}>Last sign-in</Text>
        </View>
        {stats.signups.map((u, i) => (
          <View key={`${u.email ?? u.name}-${i}`} style={styles.tr}>
            <View style={styles.emailCol}>
              <Text style={styles.td}>
                {u.name}
              </Text>
              <Text style={styles.small} selectable>
                {u.email ?? 'No email'}
                {u.confirmed ? '' : ' · not confirmed yet'}
              </Text>
            </View>
            <Text style={[styles.td, styles.viaCol]}>{VIA[u.via] ?? u.via}</Text>
            <Text style={[styles.td, styles.dateCol]}>{shortDate(u.joined)}</Text>
            <Text style={[styles.td, styles.seenCol]}>{u.last_sign_in ? shortDate(u.last_sign_in) : 'Never'}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function Latest({ stats }: { stats?: OwnerStats }) {
  if (!stats) return <Text style={styles.muted}>Loading…</Text>;
  if (!stats.latest.length) return <Text style={styles.muted}>Nothing yet.</Text>;
  return (
    <View>
      {stats.latest.map((a, i) => (
        <View key={`${a.at}-${i}`} style={styles.tr}>
          <View style={styles.grow}>
            <Text style={styles.td}>{a.name}</Text>
            <Text style={styles.small}>{when(a.at)}</Text>
          </View>
          <Text style={[styles.td, styles.kindCol]}>{a.kind}</Text>
        </View>
      ))}
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title.toUpperCase()}
      </Text>
      {children}
    </View>
  );
}

function Pair({ wide, children }: { wide: boolean; children: ReactNode[] }) {
  if (!wide) return <View style={styles.pair}>{children}</View>;
  return (
    <View style={styles.pairWide}>
      {children.map((child, i) => (
        <View key={i} style={styles.half}>
          {child}
        </View>
      ))}
    </View>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      {children}
    </View>
  );
}

function StatCard({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
      {note ? <Text style={styles.small}>{note}</Text> : null}
    </View>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Dec 7" from a date or timestamp. */
function shortDate(iso: string) {
  const [, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

/** "Dec 7 at 11:43 AM", in the phone's time zone. */
function when(iso: string) {
  const d = new Date(iso);
  const h = d.getHours();
  return `${MONTHS[d.getMonth()]} ${d.getDate()} at ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { alignItems: 'center', justifyContent: 'center' },
  body: { padding: spacing.md, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  section: { marginTop: spacing.lg },
  sectionTitle: { color: colors.textMuted, fontSize: 13, fontWeight: '800', letterSpacing: 1.2, marginBottom: spacing.sm },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stat: {
    flexGrow: 1,
    flexBasis: 160,
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statLabel: { color: colors.textMuted, fontSize: 14, fontWeight: '600' },
  statValue: { color: colors.text, fontSize: 30, fontWeight: '900', marginVertical: 2 },
  pair: { gap: spacing.md },
  pairWide: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  half: { flex: 1, minWidth: 0 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...depth.card,
  },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '800', marginBottom: spacing.sm },
  tr: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  thead: { paddingTop: 0 },
  totalRow: { borderBottomWidth: 0 },
  th: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  td: { color: colors.text, fontSize: 14 },
  bold: { fontWeight: '800' },
  catCol: { flex: 1, minWidth: 0 },
  num: { width: 66, textAlign: 'right', fontVariant: ['tabular-nums'] },
  barCol: { width: 56 },
  hbar: { height: 8, borderRadius: 4, backgroundColor: colors.accent },
  axis: { color: colors.textMuted, fontSize: 12, marginBottom: 4 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 160, gap: 4 },
  chartCol: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  vbar: { backgroundColor: colors.accent, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  chartLabels: { flexDirection: 'row', gap: 4, marginTop: 4 },
  chartLabel: { flex: 1, textAlign: 'center', color: colors.textMuted, fontSize: 11 },
  form: { gap: spacing.xs },
  formRow: { flexDirection: 'row', gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '700', marginTop: spacing.sm },
  saveButton: { alignSelf: 'flex-start', marginTop: spacing.sm },
  entry: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  plus: { color: colors.teal },
  delete: { paddingHorizontal: 6, minWidth: 52, alignItems: 'flex-end' },
  danger: { color: colors.danger, fontWeight: '700' },
  person: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  facts: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  wideTable: { flexGrow: 1, minWidth: 510 },
  personCol: { flex: 1, minWidth: 200 },
  emailCol: { flex: 1, minWidth: 220 },
  viaCol: { width: 110, textAlign: 'right' },
  seenCol: { width: 90, textAlign: 'right' },
  smallNum: { width: 52, textAlign: 'right' },
  dateCol: { width: 60, textAlign: 'right' },
  kindCol: { maxWidth: 150, textAlign: 'right' },
  // Only grows. With flex: 1 the content is held to the card's width and a narrow window can't slide it.
  slide: { flexGrow: 1 },
  grow: { flex: 1 },
  muted: { color: colors.textMuted, fontSize: 14 },
  small: { color: colors.textMuted, fontSize: 12 },
  footnote: { color: colors.textMuted, fontSize: 12, marginTop: spacing.sm },
}));
