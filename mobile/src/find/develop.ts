import type { FindInput, FindScreen } from "../api/finds";

/** What the find flow shows once a find stops developing: #43's screens, or "Can't reach the server". */
export type DevelopedScreen = Exclude<FindScreen, { screen: "developing" } | { screen: "error" }> | { screen: "unreachable"; text: string };

export type DevelopDeps = {
  /** `submitFind`, bound to the API client. */
  submit: (input: FindInput) => Promise<FindScreen>;
  /** Resolves after `ms`; injected so tests don't wait. */
  wait: (ms: number) => Promise<void>;
  /** Called on each `developing` answer, so the screen can say "Still developing…". */
  onDeveloping?: () => void;
};

/** Submits a find, then resubmits the same input every 3 s while it is still developing, at most 5 times. */
export async function developFind(input: FindInput, deps: DevelopDeps): Promise<DevelopedScreen> {
  void input;
  void deps;
  throw new Error("not implemented");
}
