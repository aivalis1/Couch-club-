import { Platform, Share, TurboModuleRegistry } from 'react-native';

import { copyText } from '../copyText';

const os = Platform.OS;
afterEach(() => {
  Platform.OS = os;
  jest.restoreAllMocks();
});

test('a phone copies just the name, with no share sheet', async () => {
  const setString = jest.fn();
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue({ setString } as never);
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  expect(await copyText('The Gilded Age')).toBe(true);
  expect(setString).toHaveBeenCalledWith('The Gilded Age');
  expect(share).not.toHaveBeenCalled();
});

test('without the clipboard module the share sheet opens instead', async () => {
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue(null);
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  expect(await copyText('The Gilded Age')).toBe(false);
  expect(share).toHaveBeenCalledWith({ message: 'The Gilded Age' });
});

test('a browser that refuses says it was not copied', async () => {
  Platform.OS = 'web';
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: jest.fn().mockRejectedValue(new Error('no')) } } });
  await expect(copyText('The Gilded Age')).rejects.toThrow('no');
});
