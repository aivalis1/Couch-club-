import { DRAW_PICTURE_JS, type Picture } from './sharePicture';

/** Draws the tall picture on a canvas. Only on the website: the iPhone app gets it from our server (storyPicture.ts). */
export async function makePicture(picture: Picture, note?: string): Promise<string> {
  const draw = new Function(`${DRAW_PICTURE_JS}\nreturn drawPicture;`)() as (p: Picture, note: string, images: object) => Promise<string>;
  return draw(picture, note?.trim() ?? '', {});
}
