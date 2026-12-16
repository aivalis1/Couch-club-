import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '@/components/TvPressable';

import { Avatar } from '@/components/Avatar';
import { FocusButton } from '@/components/FocusButton';
import { timeAgo, type FriendLoves } from '@/lib/friendsApi';
import { lovesLead } from '@/lib/loves';
import { openTitle } from '@/lib/openTitle';
import { colors, spacing, themed } from '@/lib/theme';
import { pickPoster } from '@/lib/watch';
import { useMarks, useTitleActions } from '@/lib/watchApi';
import { bigScreen, wideWeb } from '@/lib/layout';

const isTV = bigScreen;

/**
 * A small card for friends' Loved it taps: "Alex and 2 friends loved Severance",
 * with a quick Add to my list. Kept compact so real posts stay the main thing.
 */
export function LovesCard({ loves }: { loves: FriendLoves }) {
  const { title, people } = loves;
  const marks = useMarks(title);
  const actions = useTitleActions();
  const [error, setError] = useState(false);
  const poster = pickPoster(title, 'w185');
  const names = people.map((p) => p.name.split(/\s+/)[0] || p.name);
  const lead = lovesLead(names);
  const meta = [title.year, title.kind === 'movie' ? 'Film' : 'Series'].filter(Boolean).join(' · ');

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${people.map((p) => p.name).join(', ')} loved ${title.name}. Open it.`}
        onPress={() => openTitle(title)}
        style={({ focused }) => [styles.main, focused && styles.focused]}
      >
        <View style={styles.poster}>
          {poster ? <Image source={poster} style={styles.posterImage} contentFit="cover" transition={150} /> : null}
        </View>
        <View style={styles.grow}>
          <View style={styles.faces}>
            {people.slice(0, 3).map((p, i) => (
              <View key={p.id} style={[styles.face, i > 0 && styles.faceOverlap]}>
                <Avatar name={p.name} url={p.avatarUrl} size={isTV ? 32 : 24} />
              </View>
            ))}
            <Ionicons name="heart" size={isTV ? 18 : 14} color="#FF6B5E" style={styles.heart} />
          </View>
          <Text style={styles.line} numberOfLines={2}>
            <Text style={styles.bold}>{lead}</Text> loved <Text style={styles.bold}>{title.name}</Text>
          </Text>
          <Text style={styles.muted} numberOfLines={1}>
            {[meta, timeAgo(loves.latest)].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </Pressable>
      <FocusButton
        label={marks.saved ? 'On my list' : 'Add to my list'}
        icon={<Ionicons name={marks.saved ? 'checkmark' : 'add'} size={isTV ? 20 : 16} color={marks.saved ? colors.text : colors.onAccent} />}
        variant={marks.saved ? 'ghost' : 'primary'}
        size="small"
        busy={actions.setSaved.isPending}
        accessibilityLabel={marks.saved ? `${title.name} is on your list. Remove it.` : `Add ${title.name} to my list`}
        onPress={() => {
          setError(false);
          actions.setSaved.mutate({ title, saved: !marks.saved }, { onError: () => setError(true) });
        }}
        style={styles.add}
      />
      {error ? <Text style={styles.error}>Couldn't save that. Try again.</Text> : null}
    </View>
  );
}

const POSTER_W = isTV ? 72 : 48;

const styles = themed(() => ({
  card: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: spacing.sm + 2,
    borderWidth: colors.scheme === 'dark' ? 1 : 0,
    borderColor: colors.border,
  },
  main: {
    flex: 1,
    minWidth: 200,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: 'transparent',
    padding: 2,
  },
  focused: { borderColor: colors.focus },
  grow: { flex: 1, gap: 3 },
  poster: {
    width: POSTER_W,
    height: POSTER_W * 1.5,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
  },
  posterImage: { width: '100%', height: '100%' },
  faces: { flexDirection: 'row', alignItems: 'center' },
  face: { borderRadius: 999, borderWidth: 2, borderColor: colors.surface },
  faceOverlap: { marginLeft: -8 },
  heart: { marginLeft: 6 },
  line: { color: colors.textMuted, fontSize: isTV ? 22 : wideWeb ? 16 : 14, lineHeight: isTV ? 30 : wideWeb ? 22 : 19 },
  bold: { color: colors.text, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: isTV ? 18 : 12 },
  add: { alignSelf: 'center' },
  error: { color: colors.danger, fontSize: 13, width: '100%' },
}));
