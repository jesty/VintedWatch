import type {Database, Item} from './model.js';

export type FeedEntry = {item: Item; watchId: string; watchName: string};
/** Combine categories, deduplicate listings, then order by first detection time. */
export function mergedFeed(db: Database, selectedIds: Set<string>|null = null): FeedEntry[] {
  const found = new Map<string, FeedEntry>();
  for (const watch of db.watches) {
    if (selectedIds && !selectedIds.has(watch.id)) continue;
    for (const item of watch.latest) {
      const key = item.id;
      const previous = found.get(key);
      if (!previous || Date.parse(item.firstSeen) > Date.parse(previous.item.firstSeen)) {
        found.set(key, {item, watchId: watch.id, watchName: watch.name});
      }
    }
  }
  return [...found.values()].sort((a,b) =>
    (Date.parse(b.item.firstSeen)||0) - (Date.parse(a.item.firstSeen)||0) ||
    b.item.id.localeCompare(a.item.id));
}
