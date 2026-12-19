/** Skills an instructor rates 1-5 after each lesson. Keys are stored in lesson_notes.skills. */
export const SKILLS = {
  steering: "Steering",
  clutch_control: "Clutch control",
  braking: "Braking",
  gear_change: "Gear change",
  hill_start: "Hill start",
  reverse_parking: "Reverse parking",
  parallel_parking: "Parallel parking",
  traffic_signals: "Traffic signals",
  lane_discipline: "Lane discipline",
  highway: "Highway driving",
  balance: "Balance (two-wheeler)",
} as const;

export type SkillKey = keyof typeof SKILLS;

/** A practice test at or above this percentage counts as a pass. */
export const PRACTICE_PASS_PCT = 60;
/** Ready for the real LL test: the last 3 practice tests all pass. */
export const READY_STREAK = 3;
