import { useLiveQuery } from 'dexie-react-hooks';
import { getMeta, setMeta, db } from './db';

/** Profilbild: bleibt nur auf diesem Gerät (meta, keine Synchronisierung) – quadratisch zugeschnitten, klein gespeichert */
const KEY = 'avatar';
const SIZE = 256;

export const useAvatar = () => useLiveQuery(() => getMeta<string>(KEY), []);

export async function setAvatarFromFile(file: File): Promise<void> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  canvas.getContext('2d')!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bmp.close();
  await setMeta(KEY, canvas.toDataURL('image/jpeg', 0.85));
}

export const removeAvatar = () => db.meta.delete(KEY);
