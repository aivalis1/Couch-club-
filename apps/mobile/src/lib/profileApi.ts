import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Platform } from 'react-native';

import { useAuth } from './auth';
import { requireSupabase, supabase } from './supabase';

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
  /** Friends see your Loved it taps in their feed. */
  shareLoves: boolean;
}

export const profileKey = ['profile'] as const;

const DEMO: Profile = { id: 'demo', displayName: 'You', hasName: true, username: null, avatarUrl: null, country: 'US', myServices: ['netflix'], shareLoves: true };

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
        .select('id, display_name, username, avatar_url, country, my_services, share_loves')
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
