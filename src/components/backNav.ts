// The Back (and Forward) button, for the main page's scroll return (app/page.tsx). A Back press inside the app
// (between pages linked with next/link) loads no new document, so the page can not read it from the navigation
// timing; this listener notes the time of the last history move instead. It is imported by the Header, which is on
// every page, so it runs before the main page mounts again.
let lastPop = -1e9;
if (typeof window !== "undefined") window.addEventListener("popstate", () => { lastPop = performance.now(); });

let used = false;
/** True when the main page mounts because of a Back / Forward move (a full page load or an in-app one). It has no
 *  side effect (React runs a mount twice in development); call markBackUsed() when the page has acted on it. */
export function cameBack() {
  if (performance.now() - lastPop < 3000) return true;
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  return !used && nav?.type === "back_forward";
}
export function markBackUsed() { used = true; lastPop = -1e9; }
