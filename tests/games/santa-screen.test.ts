import { createScreen, SNOW, UMBER } from "../../src/games/santa/screen";

describe("Santa handheld screen", () => {
  it("paints nothing for a rectangle wholly off one side, even on the top row", () => {
    const screen = createScreen();
    screen.clear(SNOW);
    // As a yard scrolled sideways draws its stable's wall: off the left edge, from the very top. The end of such a
    // row is below zero, which a typed array's `fill` counts back from its far end: it used to paint the whole screen.
    screen.shift(-48, 0);
    screen.rect(38, 0, 3, 36, UMBER);
    screen.rect(400, 0, 3, 36, UMBER);
    expect(screen.pixels.every((shade) => shade === SNOW)).toBe(true);

    // One that straddles the edge is cut off at it.
    screen.rect(46, 0, 4, 2, UMBER);
    expect(screen.pixels.filter((shade) => shade === UMBER)).toHaveLength(4);
  });
});
