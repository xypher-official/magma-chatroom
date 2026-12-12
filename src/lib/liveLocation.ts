export type LivePoint = { uid: string; shareId?: string; lat: number; lng: number; acc?: number | null; heading?: number | null; speed?: number | null; ts: number; expires?: string | null };
export const validCoordinates = (lat: unknown, lng: unknown): boolean => typeof lat === 'number' && Number.isFinite(lat) && lat >= -90 && lat <= 90 && typeof lng === 'number' && Number.isFinite(lng) && lng >= -180 && lng <= 180;
export const shareIsActive = (s: { active: boolean; expires_at: string | null }, now = Date.now()) => s.active && (!s.expires_at || Date.parse(s.expires_at) > now);
export const locationDistanceKm = (a: LivePoint, b: LivePoint) => {
  const r = Math.PI / 180;
  const h = Math.sin((b.lat-a.lat)*r/2)**2 + Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lng-a.lng)*r/2)**2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
};
