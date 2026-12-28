import type { ReactNode } from 'react';

import { DRAW_PICTURE_JS, type Picture } from './sharePicture';

/** The website draws straight onto a canvas. (The iPhone app uses makePicture.ios.tsx.) */
export function useMakePicture(): { make: (picture: Picture, note?: string) => Promise<string>; element: ReactNode } {
  return { make, element: null };
}

async function make(picture: Picture, note?: string): Promise<string> {
  const draw = new Function(`${DRAW_PICTURE_JS}\nreturn drawPicture;`)() as (p: Picture, note: string, images: object) => Promise<string>;
  return draw(picture, note?.trim() ?? '', {});
}

/** Never used here: only the iPhone app writes the picture to a file. */
export async function pictureFile(dataUri: string): Promise<string> {
  return dataUri;
}

/** Never used here: only the iPhone app falls back to the link's preview picture. */
export async function cardFile(link: string): Promise<string> {
  return link;
}
