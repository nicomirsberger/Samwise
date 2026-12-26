/** The parts of a Firestore query snapshot the decision needs. */
type ListSnapshot = {
  metadata: { fromCache: boolean };
  docs: { metadata: { hasPendingWrites: boolean } }[];
};

/**
 * Whether a list is complete enough to be backed up. There is no persistent cache: an answer
 * from the cache is either empty or may hold nothing but this device's unconfirmed writes,
 * and neither says what the server has. One confirmed document shows the list did arrive.
 */
export function isListLoaded(
  snapshot: ListSnapshot,
  ownerId: string,
  currentUserId: string | undefined
): boolean {
  if (ownerId !== currentUserId) return false;
  if (!snapshot.metadata.fromCache) return true;
  return snapshot.docs.some((d) => !d.metadata.hasPendingWrites);
}
