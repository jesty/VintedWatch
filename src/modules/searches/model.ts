export interface Item { id: string; title: string; url: string; firstSeen: string; scanId?: string; imageUrl?: string; imagePath?: string; price?: string; publishedAt?: string; publicationPrecision?: 'exact'|'approximate'; publicationCheckedAt?: string; }
export interface Watch {
 id: string; url: string; name: string; seenIds: string[]; latest: Item[]; initialized: boolean; lastChecked?: string; error?: string;
}
export interface ScanSettings { pollMs: number; betweenSearchMs: number; }
export interface Database {version: 1; watches: Watch[]; settings?: ScanSettings; paused?: boolean;}
export const MAX_SEEN = 5000;
export const MAX_LATEST = 200;
export const DEFAULT_SETTINGS: ScanSettings = {pollMs: 180_000, betweenSearchMs: 5_000};
export const MIN_POLL_MS = 30_000;
export const MAX_POLL_MS = 86_400_000;
export const MIN_BETWEEN_MS = 0;
export const MAX_BETWEEN_MS = 120_000;
