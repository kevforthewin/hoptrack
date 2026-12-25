import { afterEach, expect, it, vi } from 'vitest';
import { loadFile } from './loadFile';

afterEach(() => vi.unstubAllGlobals());

it('lädt jede Datei nur einmal', async () => {
  const fetch = vi.fn(async () => new Response(new Uint8Array([1, 2])));
  vi.stubGlobal('fetch', fetch);
  await Promise.all([loadFile('/a'), loadFile('/a')]);
  expect((await loadFile('/a')).byteLength).toBe(2);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('nach einem Fehler (kein Netz) wird beim nächsten Mal neu geladen', async () => {
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new TypeError('offline'))
    .mockResolvedValueOnce(new Response('x', { status: 503 }))
    .mockResolvedValue(new Response('ok'));
  vi.stubGlobal('fetch', fetch);
  await expect(loadFile('/b')).rejects.toThrow('offline');
  await expect(loadFile('/b')).rejects.toThrow('503');
  expect((await loadFile('/b')).byteLength).toBe(2);
});
