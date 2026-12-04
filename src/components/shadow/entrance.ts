/** When the first card on a page grows its shadow in, and how much later each card after it starts. */
const FIRST_CARD_MS = 125;
const CARD_STEP_MS = 125;
/** Cards past this many steps all start together, so a long page never keeps its lower cards waiting. */
const MAX_CARD_STEPS = 4;

/** How long after its shadow starts a card's content fades in, on every page. */
export const CARD_CONTENT_DELAY_MS = 450;

/**
 * When the card at `order` (0 for the first card on the page, in reading order) grows its shadow in. Every page
 * staggers its cards the same way, top to bottom.
 */
export function cardEntranceDelay(order: number) {
  return FIRST_CARD_MS + Math.min(order, MAX_CARD_STEPS) * CARD_STEP_MS;
}
