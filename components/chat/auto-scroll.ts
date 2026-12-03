/**
 * Chat auto-scroll policy. Called on every user scroll in the message area:
 * `true` = the view should keep following the answer as it streams in;
 * `false` = the user scrolled up to reread something and the view should stay where it is.
 *
 * Element measurements (in px):
 * - scrollHeight: total content height
 * - scrollTop:    how far it has scrolled from the top
 * - clientHeight: visible height of the area
 * So the distance to the end is `scrollHeight - scrollTop - clientHeight` (0 = at the end).
 */

/**
 * How many px from the end still count as "at the end". About two lines: absorbs fractional
 * leftovers and momentum scrolling on phones, but a short thumb drag already releases the view.
 * Fixed in px (not % of the height) so "releasing" feels the same on any screen.
 */
export const FOLLOW_THRESHOLD_PX = 64;

export function shouldFollowScroll(el: Pick<HTMLElement, "scrollTop" | "scrollHeight" | "clientHeight">): boolean {
  // Negative during the iOS bounce past the end; also ≤ 0 when the content fits the screen.
  const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
  return distanceToBottom <= FOLLOW_THRESHOLD_PX;
}
