/**
 * Visibility = mentioned answers / analysed answers x 100 (founder ruling 2026-09-08).
 *
 * This is the only visibility formula. The old 0.5/0.3/0.2 composite (mention rate, harmonic
 * position quality, engine coverage) was removed from every surface on 2026-09-14. Position is
 * reported on its own (prominence, average rank) and is never blended into this number.
 */
export function computeMentionRate(
  mentionedCount: number,
  eligibleCount: number
): number {
  if (eligibleCount <= 0) return 0;
  return (mentionedCount / eligibleCount) * 100;
}
