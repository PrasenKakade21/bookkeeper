/**
 * First-run onboarding flag (localStorage — the choice itself is device-local).
 *
 * Set once the user picks "just this device" on /get-started or completes
 * sign-in/up on /login. Existing libraries (imported backup keys or rows
 * already in SQLite) are treated as onboarded without ever showing the flow.
 */

const KEY = "bookkeeper:onboarding:v1";

export function isOnboardingDone(): boolean {
  try {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(KEY) === "done";
  } catch {
    return false;
  }
}

export function markOnboardingDone(): void {
  try {
    window.localStorage.setItem(KEY, "done");
  } catch {
    // Private mode etc. — the gate will simply ask again next launch.
  }
}
