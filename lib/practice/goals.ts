// The daily goal is the same for everyone: 30 minutes of practice in a day,
// added up across all of that day's sessions. The same number is used for every
// group and for the solo streak, so nobody has to change how long they play to
// fit a group. Safe to import in the browser (no server code here).

export const DAILY_GOAL_MINUTES = 30;
export const DAILY_GOAL_SECONDS = DAILY_GOAL_MINUTES * 60;

// The grace window is personal: how long after midnight a practice still counts
// for the day before. It applies in every group and to the solo streak.
export const DEFAULT_GRACE_MINUTES = 180;
export const MAX_GRACE_MINUTES = 360;
