/* What every ops action answers when the browser's session is no longer
   the Noni account (another account signed in here from another tab). The
   screen is stale, so it reloads and the ops layout says who is signed in. */
export const NOT_OPS = "Platform ops only.";

/** Reloads a stale ops screen. True when it did. */
export function reloadIfNotOps(error: string): boolean {
  if (error !== NOT_OPS) return false;
  window.location.reload();
  return true;
}
