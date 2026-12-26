/**
 * Subject a new grade belongs to: the user's pick, else the requested one,
 * else the first active one. Preview ids also match their signed-in subject.
 */
export function resolveSubjectId(
  pickedId: string | null,
  requestedId: string,
  activeIds: string[]
): string {
  for (const id of [pickedId, requestedId]) {
    if (!id) continue;
    if (activeIds.includes(id)) return id;
    if (id.startsWith('preview_')) {
      const suffix = id.slice('preview'.length);
      const remapped = activeIds.find((activeId) => activeId.endsWith(suffix));
      if (remapped) return remapped;
    }
  }
  return activeIds[0] ?? '';
}
