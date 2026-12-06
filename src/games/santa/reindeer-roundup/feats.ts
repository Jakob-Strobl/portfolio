/**
 * The achievements of Reindeer Roundup: things worth a line of news the first time they happen on a device. The rules
 * decide when one is earned; this is only what each is called, and what the records page says about how to get it.
 */
export type Feat = {
  id: string;
  /** In capitals, for the screen. */
  name: string;
  how: string;
  /** Not told how until it has been earned: something to stumble on. */
  secret?: boolean;
};

export const FEATS: readonly Feat[] = [
  { id: "roundup", name: "FIRST ROUNDUP", how: "FILL THE STABLE" },
  { id: "gold-medal", name: "GOLD STANDARD", how: "EARN A GOLD MEDAL" },
  { id: "quiet", name: "SILENT NIGHT", how: "CLEAR A YARD WITH NO BELL" },
  { id: "carrot", name: "CARROT AND STICK", how: "FEED A REINDEER A CARROT" },
  { id: "milk", name: "GOOD MANNERS", how: "MILK IN HAND, EAT A COOKIE" },
  { id: "eight", name: "ALL EIGHT", how: "PEN ALL EIGHT WITH NAMES" },
  { id: "red-nose", name: "LEAD THE WAY", how: "PEN THE RED-NOSED REINDEER" },
  { id: "gold", name: "GOLD RUSH", how: "PEN A GOLDEN REINDEER" },
  { id: "book", name: "FULL HERD BOOK", how: "PEN EVERY KIND THERE IS" },
  { id: "ten", name: "TEN YARDS ON", how: "REACH LEVEL 10" },
  { id: "present", name: "EARLY PRESENT", how: "OPEN A PRESENT" },
  { id: "lights", name: "LIGHT IT UP", how: "LIGHTS ON A BARE TREE" },
  { id: "snowman", name: "BOWLED OVER", how: "A SNOWMAN, A DASHING DEER", secret: true },
  { id: "hat", name: "HAT TRICK", how: "PEN THREE UNDER ONE HAT", secret: true },
  // Three threes: played on three days, the first three yards cleared, and a hat trick in each of them.
  { id: "holiday", name: "HOLIDAY HAT TRICK", how: "3 DAYS, YARDS 1-3, 3 HAT TRICKS", secret: true },
  { id: "flat", name: "SNOW ANGEL", how: "GET RUN DOWN BY A REINDEER", secret: true },
  { id: "stuffed", name: "ONE TOO MANY", how: "LAST HEART LOST TO A COOKIE", secret: true },
];

const BY_ID = new Map(FEATS.map((feat) => [feat.id, feat]));

export function featById(id: string) {
  return BY_ID.get(id);
}
