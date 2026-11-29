// `npm run demo:reset` (#510): puts the demo phone, on USB, back at its seeded mid-game start (#398). Types in
// demo-reset.d.mts.

export const APP_PACKAGE = "com.locals.mobile";
export const WAIT_MS = 60_000;

export function chooseNewPlayer(players, since) {
  throw new Error(`not implemented: chooseNewPlayer(${players.length} players, ${since})`);
}

export async function resetDemoPhone({ adb, db, clock, log }) {
  throw new Error(`not implemented: resetDemoPhone(${typeof adb}, ${typeof db}, ${typeof clock}, ${typeof log})`);
}
