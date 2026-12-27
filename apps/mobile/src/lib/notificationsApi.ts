import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from './auth';
import { requireSupabase, supabase } from './supabase';

/** Which emails and phone notifications someone gets. Everything is on until they turn it off. */
export interface NotificationSettings {
  pushMessages: boolean;
  pushFriendRequests: boolean;
  pushComments: boolean;
  emailMessages: boolean;
  emailFriendRequests: boolean;
  emailGroups: boolean;
  emailComments: boolean;
}

export type NotificationSetting = keyof NotificationSettings;

export const DEFAULT_NOTIFICATIONS: NotificationSettings = { pushMessages: true, pushFriendRequests: true, pushComments: true, emailMessages: true, emailFriendRequests: true, emailGroups: true, emailComments: true };

const COLUMNS: Record<NotificationSetting, string> = {
  pushMessages: 'push_messages',
  pushFriendRequests: 'push_friend_requests',
  pushComments: 'push_comments',
  emailMessages: 'email_messages',
  emailFriendRequests: 'email_friend_requests',
  emailGroups: 'email_groups',
  emailComments: 'email_comments',
};

const key = ['notification-settings'] as const;

export function useNotificationSettings() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: [...key, userId ?? 'demo'],
    queryFn: async (): Promise<NotificationSettings> => {
      if (!supabase || !userId) return DEFAULT_NOTIFICATIONS;
      const { data, error } = await requireSupabase()
        .from('notification_settings')
        .select('*, email_friend_requests, email_groups')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return DEFAULT_NOTIFICATIONS;
      const row = data as Record<string, boolean | undefined>;
      return {
        pushMessages: row.push_messages ?? true,
        // Read with select('*') so the screen still works before this column exists.
        pushFriendRequests: row.push_friend_requests ?? true,
        pushComments: row.push_comments ?? true,
        emailMessages: row.email_messages ?? true,
        emailFriendRequests: row.email_friend_requests ?? true,
        emailGroups: row.email_groups ?? true,
        emailComments: row.email_comments ?? true,
      };
    },
  });
}

/** Turns one email on or off, and saves it straight away. */
export function useSetNotification() {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const userId = session?.user.id;
  return useMutation({
    mutationFn: async ({ setting, on }: { setting: NotificationSetting; on: boolean }) => {
      if (!userId) throw new Error('Sign in first');
      const { error } = await requireSupabase()
        .from('notification_settings')
        .upsert({ user_id: userId, [COLUMNS[setting]]: on, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) throw error;
    },
    // Flip the switch at once; put it back if saving fails.
    onMutate: async ({ setting, on }) => {
      const k = [...key, userId ?? 'demo'];
      await queryClient.cancelQueries({ queryKey: k });
      const before = queryClient.getQueryData<NotificationSettings>(k);
      queryClient.setQueryData<NotificationSettings>(k, { ...(before ?? DEFAULT_NOTIFICATIONS), [setting]: on });
      return { before };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.before) queryClient.setQueryData([...key, userId ?? 'demo'], ctx.before);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
