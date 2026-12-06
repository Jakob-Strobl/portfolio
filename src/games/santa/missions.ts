/**
 * Santa's Mission: five small games on one handheld, one of them out so far. This file is only the list, so the
 * calendar and its routes can name a mission without loading any game.
 */
export type SantaMissionId = "reindeer-roundup";

/** What a button is called on the page around the game, and what it does, for its label and for screen readers. */
export type SantaButton = { label: string; hint: string };

export type SantaMission = {
  id: SantaMissionId;
  /** Its place among the five, from 1. */
  number: number;
  title: string;
  /** What the player is asked to do, in a sentence. */
  goal: string;
  /** A few lines on how to play, for the page around the game. Short of spoiling what is funnier found out. */
  howTo: readonly string[];
  /** The big button. */
  action: SantaButton;
  /** The small one, if the mission has a use for it. */
  second?: SantaButton;
  /** What the big button becomes while Santa has something else in hand, by the name the game gives it. */
  hands?: Record<string, SantaButton>;
};

export const SANTA_MISSION_COUNT = 5;
/** The day of the calendar each mission opens on, first to last. */
export const SANTA_MISSION_DAYS = [5, 10, 15, 20, 25] as const;

/** The missions that can be played, in order. A new mission is added here and to `MISSION_GAMES`. */
export const SANTA_MISSIONS: readonly SantaMission[] = [
  {
    id: "reindeer-roundup",
    number: 1,
    title: "Reindeer Roundup",
    goal: "Herd the reindeer through the stable gate, yard after yard.",
    howTo: [
      "Reindeer back away from Santa. Circle round behind a straggler and walk it toward the gate.",
      "The bell hurries every deer in earshot, and scatters them a little. Ring it out in the open yard; think twice at the gate.",
      "Mind the cookies. Walk too close to one and Santa helps himself, and the reindeer do not care for what follows. A glass of milk in hand changes that.",
      "Carrots draw the herd as soon as they land. Pick one up before the deer finish it, then swap to it and put it down where you want the herd to go.",
      "Now and then a present comes over as well. One tree in every yard has nothing on it, should there be a string of lights inside.",
      "The yards grow, and run on past the edge of the screen. An arrow at the edge points to a deer out of sight, or to an open gate.",
      "Reindeer can leap onto and off ledges. Use a ramp to climb up as Santa, or ring the bell from below to hurry the deer down.",
      "Santa has three hearts, and a deer at a dash will run him down. Streams have to be crossed by a bridge, and the weather does not help.",
      "Progress is kept on this device. Pause for the menu and the records; restarting a level is instant.",
      "The music and the effects each have a level, under Sound in the menu. The speaker button goes round all of it, no music, and none.",
    ],
    action: { label: "Bell", hint: "Ring the bell" },
    second: { label: "Swap", hint: "Swap between the bell, a carrot and the lights" },
    hands: {
      carrot: { label: "Carrot", hint: "Put a carrot down" },
      lights: { label: "Lights", hint: "String the lights on a bare tree" },
    },
  },
];

export function findSantaMission(id: string | undefined) {
  return SANTA_MISSIONS.find((mission) => mission.id === id);
}

/** The handheld's screen in CSS pixels at 1x, for sizing whatever frames the game. */
export const SANTA_SCREEN = { width: 160, height: 144 } as const;
