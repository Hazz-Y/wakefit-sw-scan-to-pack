/** The way to the server. The online version (vite build --mode online) uses online/link.ts instead. */
export const ONLINE = false;
export const call = (path: string, init: { method: string; headers: Record<string, string>; body?: BodyInit }): Promise<Response> => fetch(`/api${path}`, init);
export const qrUrl = (text: string) => `/api/qr?text=${encodeURIComponent(text)}`;