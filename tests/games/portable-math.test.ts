// @vitest-environment happy-dom
import { PortableMath } from "../../src/games/santa/reindeer-roundup/portable-math";

/** A fixed spread of numbers in a range: the same every run, so a failure can be reproduced. */
function spread(low: number, high: number, count = 20_000) {
  let seed = 0x2545f491;
  const values: number[] = [low, high, (low + high) / 2];
  for (let index = 0; index < count; index++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    values.push(low + ((seed >>> 0) / 4294967296) * (high - low));
  }
  return values;
}

function worst(values: number[], error: (value: number) => number) {
  return values.reduce((most, value) => Math.max(most, error(value)), 0);
}

describe("PortableMath", () => {
  it("gives sine and cosine to within 1e-15 near zero and 1e-12 a thousand radians out", () => {
    const near = spread(-2 * Math.PI, 2 * Math.PI);
    const far = spread(-1000, 1000);
    for (const [name, mine, theirs] of [
      ["sin", PortableMath.sin, Math.sin],
      ["cos", PortableMath.cos, Math.cos],
    ] as const) {
      expect(
        worst(near, (x) => Math.abs(mine(x) - theirs(x))),
        name,
      ).toBeLessThan(1e-15);
      expect(
        worst(far, (x) => Math.abs(mine(x) - theirs(x))),
        name,
      ).toBeLessThan(1e-12);
    }
    expect(PortableMath.sin(0)).toBe(0);
    expect(PortableMath.cos(0)).toBe(1);
    expect(PortableMath.sin(Infinity)).toBeNaN();
    expect(PortableMath.cos(NaN)).toBeNaN();
  });

  it("gives atan2 to within 1e-15 all the way round", () => {
    const xs = spread(-500, 500, 4000);
    const ys = spread(-500, 500, 4000).reverse();
    let most = 0;
    for (let index = 0; index < xs.length; index++) {
      most = Math.max(most, Math.abs(PortableMath.atan2(ys[index], xs[index]) - Math.atan2(ys[index], xs[index])));
    }
    expect(most).toBeLessThan(1e-15);
    // Tiny and huge ratios, too.
    for (const [y, x] of [
      [1e-9, 1],
      [1, 1e-9],
      [-3, -1e12],
      [1e300, 1e-300],
    ]) {
      expect(Math.abs(PortableMath.atan2(y, x) - Math.atan2(y, x))).toBeLessThan(1e-15);
    }
  });

  it("handles atan2's special cases as Math.atan2 does", () => {
    const cases = [0, -0, 1, -1, Infinity, -Infinity, NaN];
    for (const y of cases) {
      for (const x of cases) {
        const theirs = Math.atan2(y, x);
        const mine = PortableMath.atan2(y, x);
        if (Number.isNaN(theirs)) expect(mine, `${y}, ${x}`).toBeNaN();
        else {
          expect(Math.abs(mine - theirs), `${y}, ${x}`).toBeLessThan(1e-15);
          // The sign of a zero is kept.
          if (theirs === 0) expect(Object.is(mine, theirs), `${y}, ${x}`).toBe(true);
        }
      }
    }
  });

  it("gives exp to within a relative 1e-15 across the whole range of doubles", () => {
    const relative = (x: number) => Math.abs(PortableMath.exp(x) - Math.exp(x)) / Math.exp(x);
    expect(worst(spread(-20, 20), relative)).toBeLessThan(1e-15);
    expect(worst(spread(-700, 700), relative)).toBeLessThan(1e-15);
    expect(PortableMath.exp(0)).toBe(1);
    expect(PortableMath.exp(800)).toBe(Infinity);
    expect(PortableMath.exp(-800)).toBe(0);
    expect(PortableMath.exp(-Infinity)).toBe(0);
    expect(PortableMath.exp(NaN)).toBeNaN();
    // The game's own: how much of the gap a body closes in a step.
    for (const grip of [1.5, 6, 10]) {
      expect(Math.abs(PortableMath.exp(-grip / 60) - Math.exp(-grip / 60))).toBeLessThan(1e-16);
    }
  });

  it("gives hypot to within a relative 1e-15, without overflow or underflow", () => {
    const xs = spread(-1000, 1000, 4000);
    const ys = spread(-1000, 1000, 4000).reverse();
    let most = 0;
    for (let index = 0; index < xs.length; index++) {
      const theirs = Math.hypot(xs[index], ys[index]);
      most = Math.max(most, Math.abs(PortableMath.hypot(xs[index], ys[index]) - theirs) / theirs);
    }
    expect(most).toBeLessThan(1e-15);
    expect(PortableMath.hypot(3e300, 4e300)).toBeCloseTo(5e300, -285);
    expect(PortableMath.hypot(3e-300, 4e-300) / 5e-300).toBeCloseTo(1, 14);
    expect(PortableMath.hypot(0, -0)).toBe(0);
    expect(PortableMath.hypot(NaN, Infinity)).toBe(Infinity);
    expect(PortableMath.hypot(NaN, 1)).toBeNaN();
  });
});
