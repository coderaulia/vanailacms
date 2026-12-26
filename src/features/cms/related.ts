type Tagged = { id: string; tags: string[]; updatedAt: string };

/** Up to three others: the ones that share a tag first, then the newest. */
export function relatedByTags<T extends Tagged>(item: T, all: T[]): T[] {
  const shares = (other: T) => Number(other.tags.some((tag) => item.tags.includes(tag)));
  return all
    .filter((other) => other.id !== item.id)
    .sort((a, b) => shares(b) - shares(a) || b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 3);
}
