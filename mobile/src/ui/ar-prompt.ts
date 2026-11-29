export type ArPrompt = { title: string; detail: string; interact: string };

export function arPrompt(_state: { markers: number; interactEnabled: boolean }): ArPrompt {
  throw new Error("not implemented");
}
