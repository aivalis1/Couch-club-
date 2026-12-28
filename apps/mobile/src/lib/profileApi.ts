import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Platform } from 'react-native';

import { useAuth } from './auth';
import type { TitleRow } from './catalog';
import { people, pick, type Person } from './friendsApi';
import { toSocials, type Socials } from './socials';
import type { Team } from './sportsApi';
import { requireSupabase, supabase } from './supabase';
import type { PickTitle } from './watch';

// The photo picker isn't part of the Apple TV app (the TV can't change the photo).
const ImagePicker = (Platform.isTV ? null : require('expo-image-picker')) as typeof import('expo-image-picker');

export interface Profile {
  id: string;
  displayName: string;
  /** False until the person has picked a name friends see. */
  hasName: boolean;
  username: string | null;
  avatarUrl: string | null;
  country: string;
  myServices: string[];
  /** Friends see your Loved it taps in their feed and on your profile page. */
  shareLoves: boolean;
  /** "About you" on the profile page. */
  bio: string;
  /** Up to six shows and films, on the profile page. */
  favorites: PickTitle[];
  /** Friends see the teams you follow on your profile page. */
  showTeams: boolean;
  /** Your usernames on Instagram, X and so on, on the profile page. */
  socials: Socials;
}

export const BIO_MAX = 160;
export const MAX_FAVORITES = 6;

interface FavoriteRow {
  kind?: unknown;
  id?: unknown;
  name?: unknown;
  year?: unknown;
  poster?: unknown;
}

/** Favorites as saved on the profile; anything malformed is skipped. */
export function toFavorites(raw: unknown): PickTitle[] {
  if (!Array.isArray(raw)) return [];
  return (raw as FavoriteRow[]).flatMap((f): PickTitle[] => {
    if (!f || (f.kind !== 'show' && f.kind !== 'movie') || typeof f.id !== 'string' || typeof f.name !== 'string') return [];
    const poster = typeof f.poster === 'string' && /^\/[A-Za-z0-9._-]{1,80}$/.test(f.poster) ? f.poster : undefined;
    const year = typeof f.year === 'number' ? f.year : undefined;
    return [{ kind: f.kind, externalId: f.id.slice(0, 20), name: f.name.slice(0, 120), year, posterPath: poster }];
  }).slice(0, MAX_FAVORITES);
}

/** The saved shape of favorites: just enough to draw the poster and open the title. */
export function fromFavorites(list: PickTitle[]) {
  return list.slice(0, MAX_FAVORITES).map((t) => ({
    kind: t.kind,
    id: t.externalId,
    name: t.name.slice(0, 120),
    ...(t.year ? { year: t.year } : {}),
    ...(t.posterPath ? { poster: t.posterPath } : {}),
  }));
}

export const profileKey = ['profile'] as const;

const DEMO: Profile = { id: 'demo', displayName: 'You', hasName: true, username: null, avatarUrl: null, country: 'US', myServices: ['netflix'], shareLoves: true, bio: '', favorites: [], showTeams: true, socials: {} };

/** The signed-in person's profile. */
export function useProfile() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: [...profileKey, userId ?? 'demo'],
    queryFn: async (): Promise<Profile> => {
      if (!supabase || !userId) return DEMO;
      const { data, error } = await requireSupabase()
        .from('profiles')
        .select('id, display_name, username, avatar_url, country, my_services, share_loves, bio, favorites, show_teams, social_links')
        .eq('id', userId)
        .single();
      if (error) throw error;
      const fallbackName = session?.user.user_metadata?.full_name ?? session?.user.email?.split('@')[0] ?? 'You';
      // Give new people a name friends can find them by; they can change it on Profile.
      // Only a name from the sign-in provider is used, never the email address.
      const providerName = session?.user.user_metadata?.full_name;
      let savedName = data.display_name as string | null;
      if (!savedName && typeof providerName === 'string' && providerName.trim()) {
        savedName = providerName.trim().slice(0, 50);
        await requireSupabase().from('profiles').update({ display_name: savedName }).eq('id', userId);
      }
      return {
        id: data.id,
        displayName: savedName || fallbackName,
        hasName: !!savedName,
        username: data.username,
        avatarUrl: data.avatar_url,
        country: data.country ?? 'US',
        myServices: data.my_services ?? [],
        shareLoves: data.share_loves ?? true,
        bio: data.bio ?? '',
        favorites: toFavorites(data.favorites),
        showTeams: data.show_teams ?? true,
        socials: toSocials(data.social_links),
      };
    },
  });
}

export function useProfileActions() {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const refresh = () => queryClient.invalidateQueries({ queryKey: profileKey });

  const update = async (patch: Record<string, unknown>) => {
    const id = session?.user.id;
    if (!id) throw new Error('Sign in first');
    const { error } = await requireSupabase().from('profiles').update(patch).eq('id', id);
    if (error) throw error;
  };

  return {
    setName: useMutation({ onSettled: refresh, mutationFn: (name: string) => update({ display_name: name.trim().slice(0, 50) || null }) }),
    /** Everything on Edit profile, saved together. */
    saveDetails: useMutation({
      onSettled: () => {
        void refresh();
        void queryClient.invalidateQueries({ queryKey: personPageKey });
      },
      mutationFn: (d: { name: string; bio: string; favorites: PickTitle[]; showTeams: boolean; shareLoves: boolean; socials: Socials }) =>
        update({
          display_name: d.name.trim().slice(0, 50) || null,
          bio: d.bio.trim().slice(0, BIO_MAX) || null,
          favorites: fromFavorites(d.favorites),
          show_teams: d.showTeams,
          share_loves: d.shareLoves,
          social_links: d.socials,
        }),
    }),
    /** Just the social accounts, from the step after signing in. */
    setSocials: useMutation({
      onSettled: () => {
        void refresh();
        void queryClient.invalidateQueries({ queryKey: personPageKey });
      },
      mutationFn: (socials: Socials) => update({ social_links: socials }),
    }),
    setServices: useMutation({ onSettled: refresh, mutationFn: (ids: string[]) => update({ my_services: ids }) }),
    /** "Share what I love": whether friends see your Loved it taps in their feed. */
    setShareLoves: useMutation({
      mutationFn: (on: boolean) => update({ share_loves: on }),
      // Flip the switch at once; put it back if saving fails.
      onMutate: async (on: boolean) => {
        const k = [...profileKey, session?.user.id ?? 'demo'];
        await queryClient.cancelQueries({ queryKey: k });
        const before = queryClient.getQueryData<Profile>(k);
        if (before) queryClient.setQueryData<Profile>(k, { ...before, shareLoves: on });
        return { before };
      },
      onError: (_err, _on, ctx) => {
        if (ctx?.before) queryClient.setQueryData([...profileKey, session?.user.id ?? 'demo'], ctx.before);
      },
      onSettled: refresh,
    }),
    /** Picks a photo from the library, crops it square, uploads it and puts it on the profile. */
    pickPhoto: useMutation({
      onSettled: refresh,
      mutationFn: async (): Promise<boolean> => {
        const id = session?.user.id;
        if (!id) throw new Error('Sign in first');
        const picked = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.7,
        });
        if (picked.canceled || !picked.assets[0]) return false;
        const asset = picked.assets[0];
        const type = asset.mimeType ?? 'image/jpeg';
        const ext = type.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg';
        const body = await (await fetch(asset.uri)).arrayBuffer();
        const path = `${id}/avatar-${Date.now()}.${ext}`;
        const storage = requireSupabase().storage.from('avatars');
        const { error } = await storage.upload(path, body, { contentType: type, upsert: true });
        if (error) throw error;
        await update({ avatar_url: storage.getPublicUrl(path).data.publicUrl });
        return true;
      },
    }),
  };
}

// ---------- Someone's profile page ----------

export interface PersonPage {
  person: Person;
  bio: string;
  favorites: PickTitle[];
  socials: Socials;
  friends: number;
  /** Set only when they're your friend (or you) and show their teams. */
  teams: Team[] | null;
  /** Set only when they're your friend (or you) and share what they love. */
  loves: PickTitle[] | null;
  lovesCount: number | null;
}

export const personPageKey = ['person-page'] as const;

interface PageExtras {
  friends?: number;
  teams?: { id: string; name: string; short_name: string | null; badge_url: string | null; league_name: string | null; sport: string | null }[] | null;
  loves?: { title_id: string; loved_at: string }[] | null;
  loves_count?: number | null;
}

/**
 * A profile page: photo, name and About you, favorite shows, and (for
 * friends) teams and loves. profile_page() on the server decides what a
 * viewer may see, so private follows and loves never reach the app.
 */
export function usePersonPage(id: string | undefined) {
  return useQuery({
    queryKey: [...personPageKey, id],
    enabled: !!supabase && !!id,
    queryFn: async (): Promise<PersonPage | null> => {
      const db = requireSupabase();
      const [row, extras] = await Promise.all([
        db.from('profiles').select('id, display_name, username, avatar_url, bio, favorites, social_links').eq('id', id!).maybeSingle(),
        db.rpc('profile_page', { p_id: id! }),
      ]);
      if (row.error) throw row.error;
      if (!row.data) return null;
      const x = (extras.error ? {} : (extras.data ?? {})) as PageExtras;
      const loveIds = (x.loves ?? []).map((l) => l.title_id);
      let loves: PickTitle[] | null = x.loves ? [] : null;
      if (loveIds.length) {
        const { data: titles, error } = await db
          .from('titles')
          .select('id, kind, name, year, poster_path, backdrop_path, external_ids ( provider, external_id )')
          .in('id', loveIds);
        if (error) throw error;
        const byId = new Map((titles as unknown as TitleRow[]).map((t) => [t.id, pick(t)]));
        loves = loveIds.flatMap((tid) => {
          const t = byId.get(tid);
          return t ? [t] : [];
        });
      }
      const person = (await people([row.data.id])).get(row.data.id)!;
      return {
        person,
        bio: row.data.bio ?? '',
        favorites: toFavorites(row.data.favorites),
        socials: toSocials(row.data.social_links),
        friends: Number(x.friends ?? 0),
        teams: x.teams
          ? x.teams.map((t) => ({
              externalId: t.id,
              name: t.name,
              shortName: t.short_name ?? undefined,
              badgeUrl: t.badge_url ?? undefined,
              leagueName: t.league_name ?? undefined,
              sport: t.sport ?? undefined,
            }))
          : null,
        loves,
        lovesCount: x.loves_count == null ? null : Number(x.loves_count),
      };
    },
  });
}
