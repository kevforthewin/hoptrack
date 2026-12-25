const files = new Map<string, Promise<ArrayBuffer>>();

/** Datei einmal laden und behalten; scheitert das Laden (kein Netz), darf der nächste Aufruf es neu versuchen */
export function loadFile(url: string): Promise<ArrayBuffer> {
  const known = files.get(url);
  if (known) return known;
  const p = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${url}: ${r.status}`))));
  files.set(url, p);
  p.catch(() => files.delete(url));
  return p;
}
