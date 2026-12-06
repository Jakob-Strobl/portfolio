/**
 * Sine, cosine, arctangent, the exponential and the hypotenuse, giving the same bits in every JavaScript engine.
 *
 * `Math.sin` and the rest are only promised to be close: V8, JavaScriptCore and SpiderMonkey each have their own, and
 * they can differ in the last bit. A run recorded in one browser has to replay exactly in another, so the rules of the
 * game use these instead. They are built only from `+ - * /` and `Math.sqrt`, `abs`, `floor`, `trunc`, `round`, `min`
 * and `max`, which IEEE 754 makes exact everywhere. They are good to about 1e-15 over the ranges the game uses, not
 * correctly rounded; what matters is that they are the same everywhere.
 */

/** π/2 in two parts: the nearest double, and what it leaves over. */
const HALF_PI_HI = Math.PI / 2;
const HALF_PI_LO = 6.123233995736766e-17;

/** ln 2 in two parts (fdlibm's), the first with enough trailing zero bits that a multiple of it is exact. */
const LN2_HI = 6.9314718036912381649e-1;
const LN2_LO = 1.90821492927058770002e-10;

/** 1/n! for n from 0, worked out once with exact operations. */
const INVERSE_FACTORIAL: number[] = [1];
for (let n = 1; n <= 20; n++) INVERSE_FACTORIAL.push(INVERSE_FACTORIAL[n - 1] / n);

/** Sine near zero, |t| up to π/4: its series to t^15. */
function sineNear(t: number) {
  const t2 = t * t;
  let sum = INVERSE_FACTORIAL[15];
  for (let n = 13; n >= 1; n -= 2) sum = INVERSE_FACTORIAL[n] - t2 * sum;
  return t * sum;
}

/** Cosine near zero, |t| up to π/4: its series to t^16. */
function cosineNear(t: number) {
  const t2 = t * t;
  let sum = INVERSE_FACTORIAL[16];
  for (let n = 14; n >= 0; n -= 2) sum = INVERSE_FACTORIAL[n] - t2 * sum;
  return sum;
}

/** An angle as a whole number of quarter turns and what is left, within π/4 of zero. */
function quarterTurns(x: number) {
  const turns = Math.round(x / HALF_PI_HI);
  const rest = x - turns * HALF_PI_HI - turns * HALF_PI_LO;
  // Which quarter, from 0 to 3, even for a negative count.
  const quarter = turns - Math.floor(turns / 4) * 4;
  return { quarter, rest };
}

function sin(x: number) {
  if (!Number.isFinite(x)) return NaN;
  const { quarter, rest } = quarterTurns(x);
  if (quarter === 0) return sineNear(rest);
  if (quarter === 1) return cosineNear(rest);
  if (quarter === 2) return -sineNear(rest);
  return -cosineNear(rest);
}

function cos(x: number) {
  if (!Number.isFinite(x)) return NaN;
  const { quarter, rest } = quarterTurns(x);
  if (quarter === 0) return cosineNear(rest);
  if (quarter === 1) return -sineNear(rest);
  if (quarter === 2) return -cosineNear(rest);
  return sineNear(rest);
}

/** Arctangent near zero, |t| up to about 0.2: its series to t^25. */
function arctangentNear(t: number) {
  const t2 = t * t;
  let sum = 1 / 25;
  for (let n = 23; n >= 1; n -= 2) sum = 1 / n - t2 * sum;
  return t * sum;
}

/** Arctangent of a ratio from 0 to 1. Halving the angle twice brings it within reach of the series. */
function arctangentUnit(z: number) {
  const once = z / (1 + Math.sqrt(1 + z * z));
  const twice = once / (1 + Math.sqrt(1 + once * once));
  return 4 * arctangentNear(twice);
}

/** The angle of the point (x, y), as `Math.atan2` gives it, special cases included. */
function atan2(y: number, x: number) {
  if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
  const negative = y < 0 || Object.is(y, -0);
  const sign = negative ? -1 : 1;
  const left = x < 0 || Object.is(x, -0);
  if (y === 0) return left ? sign * Math.PI : y;
  if (x === 0) return sign * HALF_PI_HI;
  const ay = Math.abs(y);
  const ax = Math.abs(x);
  if (ay === Infinity) {
    if (ax === Infinity) return sign * (x > 0 ? HALF_PI_HI / 2 : (3 * HALF_PI_HI) / 2);
    return sign * HALF_PI_HI;
  }
  if (ax === Infinity) return x > 0 ? sign * 0 : sign * Math.PI;
  let angle = ay <= ax ? arctangentUnit(ay / ax) : HALF_PI_HI - arctangentUnit(ax / ay) + HALF_PI_LO;
  if (x < 0) angle = Math.PI - angle;
  return sign * angle;
}

/** 2 to a whole power, exactly, for powers that stay normal: from -1022 to 1023. */
function twoTo(power: number) {
  let result = 1;
  let base = power < 0 ? 0.5 : 2;
  for (let left = Math.abs(power); left > 0; left = Math.floor(left / 2)) {
    if (left % 2 === 1) result *= base;
    base *= base;
  }
  return result;
}

function exp(x: number) {
  if (Number.isNaN(x)) return NaN;
  if (x > 709.8) return Infinity;
  if (x < -745.2) return 0;
  const k = Math.round(x / LN2_HI);
  const r = x - k * LN2_HI - k * LN2_LO;
  let sum = INVERSE_FACTORIAL[14];
  for (let n = 13; n >= 0; n--) sum = INVERSE_FACTORIAL[n] + r * sum;
  // Scaled in two halves, so neither power of two leaves the normal range on its own.
  const half = Math.trunc(k / 2);
  return sum * twoTo(half) * twoTo(k - half);
}

/** The length of (x, y), without the overflow of squaring a very large number or the underflow of a very small one. */
function hypot(x: number, y: number) {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  if (ax === Infinity || ay === Infinity) return Infinity;
  if (Number.isNaN(ax) || Number.isNaN(ay)) return NaN;
  const big = Math.max(ax, ay);
  if (big === 0) return 0;
  if (big < 1e150 && big > 1e-150) return Math.sqrt(ax * ax + ay * ay);
  const ratio = Math.min(ax, ay) / big;
  return big * Math.sqrt(1 + ratio * ratio);
}

/** Drop-in replacements for the `Math` functions the game's rules need, the same in every engine. */
export const PortableMath = { sin, cos, atan2, exp, hypot } as const;
