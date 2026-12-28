import { upDownOf } from '../tvRemote';

describe('the remote on TV reels', () => {
  it('moves on with down or a swipe up, and back with up or a swipe down', () => {
    expect(upDownOf({ eventType: 'down' }, 'ios')).toBe(1);
    expect(upDownOf({ eventType: 'swipeUp' }, 'ios')).toBe(1);
    expect(upDownOf({ eventType: 'up' }, 'ios')).toBe(-1);
    expect(upDownOf({ eventType: 'swipeDown' }, 'ios')).toBe(-1);
    expect(upDownOf({ eventType: 'left' }, 'ios')).toBeUndefined();
  });
  it('counts an Android press once', () => {
    expect(upDownOf({ eventType: 'down', eventKeyAction: 0 }, 'android')).toBe(1);
    expect(upDownOf({ eventType: 'down', eventKeyAction: 1 }, 'android')).toBeUndefined();
  });
});
