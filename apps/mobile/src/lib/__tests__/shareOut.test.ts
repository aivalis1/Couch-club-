import { Platform } from 'react-native';
import { APP_STORE_URL, appLink, inviteText } from '../shareOut';

function onPhone(run: () => void) {
  const os = Platform.OS;
  Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
  try {
    run();
  } finally {
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
  }
}

test('the app links to the Couch Club website, not a domain nobody serves', () => {
  onPhone(() => expect(appLink()).toBe('https://couchclubtv.com/'));
});

test('invites from the app send friends to the App Store, with the website as a fallback', () => {
  onPhone(() => {
    const text = inviteText();
    expect(text).toContain('https://apps.apple.com/app/couch-club-tv-friends/id6845072300');
    expect(text).toContain('https://couchclubtv.com/');
    expect(text).not.toContain('couchclub.app');
    expect(text.indexOf(APP_STORE_URL)).toBeLessThan(text.indexOf('couchclubtv.com'));
  });
});
