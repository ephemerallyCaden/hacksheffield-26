/** One accelerometer reading in g, as expo-sensors' `Accelerometer` reports it (about 1 g at rest, from gravity). */
export type Reading = { x: number; y: number; z: number };

/** The develop's state: how far shaking has brought the print (0 to 1), the last counted shake and the server's answer, in ms. */
export type Develop = { shaken: number; lastShakeAt?: number; answeredAt?: number };

export const DEVELOP_START: Develop = { shaken: 0 };

export function sense(d: Develop, reading: Reading, now: number): Develop {
  void [d, reading, now];
  throw new Error("not implemented");
}

export function answer(d: Develop, now: number): Develop {
  void [d, now];
  throw new Error("not implemented");
}

export function progress(d: Develop, now: number): number {
  void [d, now];
  throw new Error("not implemented");
}

export function isDeveloped(d: Develop, now: number): boolean {
  void [d, now];
  throw new Error("not implemented");
}
