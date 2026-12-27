import Constants from 'expo-constants';
import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { useUnreadGroups } from './friendsApi';
import { useUnreadMessages } from './messagesApi';
import { supabase } from './supabase';

/**
 * Phone notifications for messages, friend requests and game reminders, and the red number on
 * the app icon.
 *
 * Only the iPhone app has them: the TV apps leave expo-notifications out of
 * their builds, and the website has no app icon. The server sends the banner
 * and sets the number when a message arrives (see the push-notifications
 * migration); the app keeps the number right while it's open.
 */
export const pushSupported = Platform.OS === 'ios' && !Platform.isTV;

type NotificationsModule = typeof import('expo-notifications');
let module: NotificationsModule | null | undefined;

/** Loaded only where it's built in, so the TV and the website never touch it. */
function notifications(): NotificationsModule | null {
  if (module !== undefined) return module;
  module = null;
  if (!pushSupported) return null;
  try {
    module = require('expo-notifications') as NotificationsModule;
  } catch {
    // An older build without notifications, running newer code.
  }
  return module;
}

/** The screen open right now, so a banner for the chat you're reading isn't shown. */
let currentPath = '';

const urlOf = (data: unknown): string | null => {
  const url = (data as { url?: unknown } | null)?.url;
  if (typeof url !== 'string') return null;
  // A chat, a group, a friend request, a comment on your post, or a game someone asked to be reminded about.
  return url === '/find' || /^\/post\?id=[0-9a-f-]{36}$/i.test(url) || /^\/(chat|group)\/[0-9a-f-]{36}$/i.test(url) || /^\/game\?g=[^#]{1,6000}$/.test(url) ? url : null;
};

let handlerSet = false;
function setHandler(n: NotificationsModule) {
  if (handlerSet) return;
  handlerSet = true;
  n.setNotificationHandler({
    handleNotification: async (notification) => {
      const here = urlOf(notification.request.content.data) === currentPath;
      return { shouldShowBanner: !here, shouldShowList: !here, shouldPlaySound: false, shouldSetBadge: false };
    },
  });
}

let token: string | null = null;

const projectId = (): string | undefined => Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

/** Asks once to allow notifications, then saves this phone's push token for the signed-in person. */
async function register(n: NotificationsModule) {
  let { status } = await n.getPermissionsAsync();
  if (status !== 'granted') status = (await n.requestPermissionsAsync()).status;
  if (status !== 'granted' || !supabase) return;
  token = (await n.getExpoPushTokenAsync({ projectId: projectId() })).data;
  await supabase.rpc('register_push_token', { p_token: token, p_platform: 'ios' });
}

/** Call before signing out, while still signed in, so this phone stops getting their messages. */
export async function forgetPushToken() {
  const n = notifications();
  if (!n || !supabase) return;
  if (!token) token = await n.getExpoPushTokenAsync({ projectId: projectId() }).then((t) => t.data).catch(() => null);
  if (token) await supabase.rpc('unregister_push_token', { p_token: token }).then(undefined, () => undefined);
  await n.setBadgeCountAsync(0).catch(() => undefined);
}

/**
 * Signed in on the iPhone: asks for notifications, opens the right chat when a
 * notification is tapped, and keeps the icon's number equal to what's unread.
 */
export function usePushNotifications(userId: string | null | undefined) {
  const n = notifications();
  const pathname = usePathname();
  currentPath = pathname;

  useEffect(() => {
    if (!n || !userId) return;
    setHandler(n);
    void register(n).catch(() => undefined);
    // Register again when the app comes back, in case they allowed it in Settings.
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void register(n).catch(() => undefined);
    });
    return () => sub.remove();
  }, [n, userId]);

  // Tapping a notification opens that chat, also when it started the app.
  const last = n?.useLastNotificationResponse();
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!last || !userId) return;
    const id = last.notification.request.identifier;
    if (opened.current === id) return;
    opened.current = id;
    const url = urlOf(last.notification.request.content.data);
    if (url) router.push(url as never);
    n?.clearLastNotificationResponse();
  }, [last, n, userId]);

  const unreadMessages = useUnreadMessages();
  const unreadGroups = useUnreadGroups().total;
  const total = userId ? unreadMessages + unreadGroups : 0;
  useEffect(() => {
    if (!n) return;
    void n.setBadgeCountAsync(total).catch(() => undefined);
  }, [n, total]);
}
