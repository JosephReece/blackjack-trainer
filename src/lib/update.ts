import { getVersion } from "@tauri-apps/api/app";
import { isTauri } from "@tauri-apps/api/core";

const REPO = "JosephReece/blackjack-trainer";
/** What tauri.conf.json says. The release workflow puts the real version in, so this is a build made by hand. */
const UNRELEASED = "0.1.0";

export const RELEASE_PAGE = `https://github.com/${REPO}/releases/latest`;

/** Whether version a comes after version b, both x.y.z. */
function newer(a: string, b: string) {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
}

/**
 * Asks GitHub for the latest release. Null on the website (always up to date), when there's nothing new, and when
 * GitHub can't be reached: the app works offline, so that's nothing to report.
 */
export async function findUpdate(): Promise<string | null> {
  if (!isTauri()) return null;
  try {
    const current = await getVersion();
    if (current === UNRELEASED) return null;
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const latest = String((await res.json()).tag_name).replace(/^v/, "");
    return /^\d+\.\d+\.\d+$/.test(latest) && newer(latest, current) ? latest : null;
  } catch {
    return null;
  }
}
