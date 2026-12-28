import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { usePathname } from 'expo-router';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Attribution } from '@/components/Attribution';
import { Chip } from '@/components/Chip';
import { FocusButton } from '@/components/FocusButton';
import { FocusRow } from '@/components/FocusRow';
import { Notice, errorText } from '@/components/Notice';
import { PickPoster } from '@/components/PickPoster';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Pressable } from '@/components/TvPressable';
import { FlatList, ScrollView } from '@/components/TvScroll';
import {
  ANYTHING,
  ROUNDS,
  buildPool,
  nextPair,
  questionsFor,
  rank,
  relaxedNote,
  whyPick,
  type Answers,
  type DecideTitle,
  type Pair,
  type Relaxed,
  type Round,
} from '@/lib/decide';
import { useDecideShown } from '@/lib/decideShown';
import { bigScreen, pageColumn, realTV, useScreen } from '@/lib/layout';
import { openTitle } from '@/lib/openTitle';
import { openFirst } from '@/lib/openWatch';
import { useProfile } from '@/lib/profileApi';
import { colors, depth, spacing, themed } from '@/lib/theme';
import { backdropUrl, bestWatchOption, pickPoster, refKey, watchUrls } from '@/lib/watch';
import { useDecide, useLibrary, useMarks, useTitleActions, useTitleInfo, useTrendingFilter } from '@/lib/watchApi';

const isTV = bigScreen;

/** Lets the TV remote's Back button go back a step instead of leaving the screen. */
function useStepBack(back: (() => void) | undefined) {
  // With a title's page open on top, Back closes that page instead.
  const onTop = usePathname() === '/decide';
  useEffect(() => {
    if (!back || !onTop) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, [back, onTop]);
}

/**
 * What to watch? Four quick questions, three "this or that" rounds between
 * real titles, then one pick.
 */
export default function Decide() {
  const [answers, setAnswers] = useState<Partial<Answers>>({});
  const [everywhere, setEverywhere] = useState(false);
  const hasServices = useTrendingFilter().services.length > 0;
  const questions = questionsFor(answers.kind);
  const step = questions.findIndex((q) => answers[q.key] === undefined);
  const question = questions[step];
  const startOver = () => setAnswers({});

  if (!question) {
    const done = answers as Answers;
    return (
      <Finder
        answers={done}
        everywhere={everywhere}
        onStartOver={startOver}
        // Back from the rounds returns to the last question, or the start after "Just pick for me".
        onBack={done === ANYTHING ? startOver : () => setAnswers(({ era: _era, ...rest }) => rest)}
      />
    );
  }

  const previous = questions[step - 1];
  const back = previous ? () => setAnswers((a) => ({ ...a, [previous.key]: undefined })) : undefined;
  return (
    <Step title="What to watch?" subtitle={`Question ${step + 1} of ${questions.length}`} onBack={back}>
      <Text style={styles.question} accessibilityRole="header">
        {question.title}
      </Text>
      <FocusRow key={question.key} style={styles.options}>
        {question.options.map((o, i) => (
          <OptionTile
            key={o.value}
            label={o.label}
            icon={o.icon as ComponentProps<typeof Ionicons>['name']}
            small={question.options.length > 4}
            preferFocus={i === 0}
            onPress={() => setAnswers((a) => ({ ...a, [question.key]: o.value }))}
          />
        ))}
      </FocusRow>
      {step === 0 ? (
        <>
          {hasServices ? (
            <FocusRow style={styles.scope}>
              <Chip label="On your apps" on={!everywhere} onPress={() => setEverywhere(false)} />
              <Chip label="Everywhere" on={everywhere} onPress={() => setEverywhere(true)} />
            </FocusRow>
          ) : null}
          <FocusRow style={styles.centre}>
            <FocusButton label="Just pick for me" variant="ghost" onPress={() => setAnswers(ANYTHING)} />
          </FocusRow>
        </>
      ) : null}
    </Step>
  );
}

function Step({ title, subtitle, onBack, children }: { title: string; subtitle?: string; onBack?: () => void; children: ReactNode }) {
  useStepBack(onBack);
  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title={title} subtitle={subtitle} onBack={onBack} />
      <ScrollView contentContainerStyle={[styles.body, pageColumn]}>{children}</ScrollView>
    </SafeAreaView>
  );
}

function OptionTile({ label, icon, small, preferFocus, onPress }: { label: string; icon: ComponentProps<typeof Ionicons>['name']; small: boolean; preferFocus: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hasTVPreferredFocus={preferFocus}
      {...({ dataSet: preferFocus ? { tvPreferred: 'true' } : undefined } as object)}
      style={[styles.option, small ? styles.optionSmall : styles.optionWide, depth.card]}
    >
      <Ionicons name={icon} size={isTV ? 44 : 28} color={colors.accent} />
      <Text style={styles.optionLabel} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Fetches the titles for the answers, then hands them to the rounds. */
function Finder({ answers, everywhere, onBack, onStartOver }: { answers: Answers; everywhere: boolean; onBack: () => void; onStartOver: () => void }) {
  const found = useDecide(answers, everywhere);
  const library = useLibrary();
  const { shown, note } = useDecideShown();
  // Without their marks it could suggest something they've seen, but that beats no answer at all.
  if (found.data && !library.isPending && shown) {
    const entries = library.data ?? [];
    const skip = new Set(entries.filter((e) => e.watched || e.loved || e.watching || e.notForMe).map((e) => refKey(e.title)));
    const saved = new Set(entries.filter((e) => e.saved).map((e) => refKey(e.title)));
    return (
      <Rounds
        answers={answers}
        makePool={() => buildPool(found.data.results, skip, saved, shown)}
        onShown={note}
        relaxed={found.data.relaxed}
        onBack={onBack}
        onStartOver={onStartOver}
      />
    );
  }
  return (
    <Step title="What to watch?" onBack={onBack}>
      {found.error ? (
        <>
          <Notice text={errorText(found.error, 'Could not find anything right now.')} tone="error" />
          <FocusButton label="Try again" busy={found.isFetching} preferFocus onPress={() => found.refetch()} />
        </>
      ) : (
        <View style={styles.finding}>
          <ActivityIndicator color={colors.accent} size="large" />
          <Text style={styles.note}>Finding a few to choose from…</Text>
        </View>
      )}
    </Step>
  );
}

function Rounds({ answers, makePool, onShown, relaxed, onBack, onStartOver }: { answers: Answers; makePool: () => DecideTitle[]; onShown: (keys: string[]) => void; relaxed: Relaxed[]; onBack: () => void; onStartOver: () => void }) {
  // Drawn once: marking something "Seen it" mustn't reshuffle the titles mid-way.
  const [pool] = useState(makePool);
  const [rounds, setRounds] = useState<Round[]>([]);
  const pair = answers === ANYTHING ? undefined : nextPair(pool, rounds);
  const note = relaxedNote(relaxed);
  const undo = rounds.length ? () => setRounds((r) => r.slice(0, -1)) : onBack;

  if (pair) {
    return (
      <Step title="This or that?" subtitle={`Round ${rounds.length + 1} of ${ROUNDS}`} onBack={undo}>
        <Duel key={rounds.length} pair={pair} onShown={onShown} onPick={(winner) => setRounds((r) => [...r, { pair, winner }])} />
        {note && pair.some((t) => !t.fits) ? <Text style={[styles.note, styles.noteCentre]}>{note}</Text> : null}
      </Step>
    );
  }
  return <Result ranked={rank(pool, rounds)} onShown={onShown} answers={answers} rounds={rounds} relaxed={relaxed} onBack={undo} onStartOver={onStartOver} />;
}

function Duel({ pair, onShown, onPick }: { pair: Pair; onShown: (keys: string[]) => void; onPick: (winner?: DecideTitle) => void }) {
  const { width } = useScreen();
  const [a, b] = pair.map(refKey);
  useEffect(() => onShown([a, b]), [onShown, a, b]);
  const posterWidth = isTV ? 190 : Math.min(200, (width - spacing.md * 2 - spacing.lg) / 2);
  return (
    <>
      <Text style={styles.question} accessibilityRole="header">
        Which are you more in the mood for?
      </Text>
      <Text style={[styles.note, styles.noteCentre]}>Open a title to see more, or choose More like this to narrow it down.</Text>
      <FocusRow style={styles.duel}>
        {pair.map((t, i) => (
          <View key={refKey(t)} style={{ width: isTV ? 320 : posterWidth, alignItems: 'center' }}>
            <PickPoster title={t} width={posterWidth} preferFocus={i === 0} onPress={() => openTitle(t)} />
            <Text style={styles.duelName} numberOfLines={2}>
              {t.name}
            </Text>
            <Text style={styles.duelMeta}>{[t.year, t.kind === 'movie' ? 'Film' : 'Series'].filter(Boolean).join(' · ')}</Text>
            {t.overview ? (
              <Text style={styles.duelPlot} numberOfLines={3}>
                {t.overview}
              </Text>
            ) : null}
            <View style={styles.duelPick}>
              <FocusButton label="More like this" accessibilityLabel={`More like ${t.name}`} variant="primary" size="small" onPress={() => onPick(t)} />
            </View>
          </View>
        ))}
      </FocusRow>
      <FocusRow style={[styles.centre, styles.neither]}>
        <FocusButton label="Neither" onPress={() => onPick()} />
      </FocusRow>
    </>
  );
}

function Result({ ranked, onShown, answers, rounds, relaxed, onBack, onStartOver }: { ranked: DecideTitle[]; onShown: (keys: string[]) => void; answers: Answers; rounds: Round[]; relaxed: Relaxed[]; onBack: () => void; onStartOver: () => void }) {
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const title: DecideTitle | undefined = ranked[index];
  const key = title && refKey(title);
  useEffect(() => {
    if (key) onShown([key]);
  }, [onShown, key]);
  const profile = useProfile();
  const country = profile.data?.country ?? 'US';
  const info = useTitleInfo(title, country);
  const marks = useMarks(title);
  const actions = useTitleActions();
  const back = index ? () => setIndex(index - 1) : onBack;
  const next = () => {
    setError(null);
    setIndex(index + 1);
  };

  if (!title) {
    return (
      <Step title="What to watch?" onBack={back}>
        <Text style={styles.question}>{ranked.length ? "That's everything that fits" : 'Nothing fits that tonight'}</Text>
        <Text style={[styles.note, styles.noteCentre]}>Change an answer or two and there will be more to choose from.</Text>
        <View style={styles.centre}>
          <FocusButton label="Start over" variant="primary" preferFocus onPress={onStartOver} />
        </View>
      </Step>
    );
  }

  const report = { onError: (err: unknown) => setError(errorText(err)) };
  const watch = info.data ? bestWatchOption(info.data.offers, profile.data?.myServices ?? [], country) : undefined;
  const links = watchUrls(watch, title.name, info.data?.watchLink);
  const art = backdropUrl(title.backdropPath) ?? pickPoster(title, 'w500');
  const meta = [title.year, title.kind === 'movie' ? 'Film' : 'Series', info.data?.runtimeMinutes ? `${info.data.runtimeMinutes} min` : null, info.data?.genres?.slice(0, 2).join(', ')]
    .filter(Boolean)
    .join(' · ');
  // On a TV the title's page knows how to open each app, so Watch goes there.
  const play = async () => {
    if (!realTV && watch && (await openFirst(links))) actions.startWatching.mutate({ title }, report);
    else openTitle(title);
  };
  const others = ranked.slice(index + 1, index + 21);

  return (
    <Step title="What to watch?" subtitle={index ? 'How about this instead?' : "Tonight's pick"} onBack={back}>
      <View style={styles.resultTop}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Open ${title.name}`} focusable={!isTV} onPress={() => openTitle(title)} style={[styles.result, depth.poster]}>
          {art ? <Image source={art} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} /> : null}
        </Pressable>
        <View style={styles.resultText}>
          <Text style={styles.resultName} accessibilityRole="header">
            {title.name}
          </Text>
          <Text style={styles.resultMeta}>{meta}</Text>
          <Text style={styles.resultWhy}>{whyPick(title, answers, rounds)}</Text>
          {title.overview ? (
            <Text style={styles.resultPlot} numberOfLines={isTV ? 3 : 5}>
              {title.overview}
            </Text>
          ) : null}
          {error ? <Notice text={error} tone="error" /> : null}
          <FocusRow key={refKey(title)} style={styles.actions}>
            <FocusButton label={watch?.label ?? 'See details'} variant="primary" preferFocus onPress={play} />
            <FocusButton label="Another one" onPress={next} />
            <FocusButton
              label={marks.saved ? 'Saved ✓' : 'Save'}
              busy={actions.setSaved.isPending}
              onPress={() => actions.setSaved.mutate({ title, saved: !marks.saved }, report)}
            />
            <FocusButton
              label="Seen it"
              accessibilityLabel={`I've already seen ${title.name}`}
              onPress={() => {
                actions.finishWatching.mutate({ title }, report);
                next();
              }}
            />
            {watch ? <FocusButton label="More" variant="ghost" accessibilityLabel={`More about ${title.name}`} onPress={() => openTitle(title)} /> : null}
          </FocusRow>
        </View>
      </View>
      {[title, ...others].some((t) => !t.fits) && relaxedNote(relaxed) ? <Text style={styles.note}>{relaxedNote(relaxed)}</Text> : null}
      {others.length ? (
        <>
          <Text style={styles.section}>Also in the running</Text>
          <FocusRow>
            <FlatList<DecideTitle>
              horizontal
              data={others}
              keyExtractor={refKey}
              showsHorizontalScrollIndicator={false}
              ItemSeparatorComponent={() => <View style={{ width: spacing.sm }} />}
              renderItem={({ item }) => <PickPoster title={item} onPress={() => openTitle(item)} />}
            />
          </FocusRow>
        </>
      ) : null}
      <View style={styles.centre}>
        <FocusButton label="Start over" variant="ghost" onPress={onStartOver} />
      </View>
      <Attribution />
    </Step>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { paddingHorizontal: isTV ? spacing.xl : spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.xl, gap: spacing.md },
  question: { color: colors.text, fontSize: isTV ? 38 : 24, fontWeight: '800', textAlign: 'center', marginVertical: isTV ? spacing.md : spacing.sm },
  options: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: isTV ? spacing.lg : 12 },
  option: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border, gap: 10 },
  // Three or four answers: full-width lines on a phone, big tiles on a TV.
  optionWide: isTV
    ? { width: 300, height: 200, alignItems: 'center', justifyContent: 'center', padding: spacing.md }
    : { width: '100%', minHeight: 76, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, gap: spacing.md },
  optionSmall: isTV
    ? { width: 226, height: 160, alignItems: 'center', justifyContent: 'center', padding: spacing.md }
    : { width: '47%', minHeight: 96, justifyContent: 'center', padding: spacing.md },
  optionLabel: { color: colors.text, fontSize: isTV ? 24 : 16, fontWeight: '700', textAlign: isTV ? 'center' : 'left' },
  scope: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', marginTop: spacing.sm },
  centre: { flexDirection: 'row', justifyContent: 'center' },
  finding: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl * 2 },
  note: { color: colors.textMuted, fontSize: isTV ? 20 : 14 },
  noteCentre: { textAlign: 'center' },
  // Clear of the buttons above, so left and right on a TV remote go between those two.
  neither: { marginTop: isTV ? spacing.lg : 0 },
  duel: { marginTop: isTV ? spacing.md : 0, flexDirection: 'row', justifyContent: 'center', gap: isTV ? spacing.xl * 2 : spacing.lg },
  duelName: { color: colors.text, fontSize: isTV ? 24 : 16, fontWeight: '700', textAlign: 'center', marginTop: isTV ? 22 : spacing.sm },
  duelMeta: { color: colors.textMuted, fontSize: isTV ? 18 : 13, marginTop: 2 },
  duelPlot: { color: colors.textMuted, fontSize: isTV ? 18 : 13, textAlign: 'center', marginTop: 6 },
  // At the bottom of both, so the two buttons line up.
  duelPick: { marginTop: 'auto', paddingTop: spacing.md },
  // The picture beside the words on a big screen, above them on a phone.
  resultTop: { flexDirection: isTV ? 'row' : 'column', gap: isTV ? spacing.xl : spacing.md },
  resultText: { ...(isTV ? { flex: 1, justifyContent: 'center' } : {}), gap: spacing.md },
  result: { width: isTV ? 600 : '100%', aspectRatio: 16 / 9, alignSelf: 'center', borderRadius: 18, overflow: 'hidden', backgroundColor: colors.surface },
  resultName: { color: colors.text, fontSize: isTV ? 44 : 28, fontWeight: '800' },
  resultMeta: { color: colors.textMuted, fontSize: isTV ? 22 : 14, marginTop: -spacing.sm },
  resultWhy: { color: colors.teal, fontSize: isTV ? 22 : 15, fontWeight: '600' },
  resultPlot: { color: colors.text, fontSize: isTV ? 22 : 15, lineHeight: isTV ? 31 : 22 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: isTV ? spacing.md : spacing.sm },
  section: { color: colors.text, fontSize: isTV ? 24 : 16, fontWeight: '600' },
}));
