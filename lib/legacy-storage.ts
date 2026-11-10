/** One-time carry-over of browser settings saved before the 2026-11 rename
 *  (ClerAEO → Adein). Keys were "cleraeo:*" / "cleraeo.*"; they are now
 *  "adein:*" / "adein.*", in both localStorage and sessionStorage. Copies each old value to its new key unless the new
 *  key already exists, then removes the old one. Safe to run any number of
 *  times; storage errors (private mode, blocked storage) are ignored. */
export function migrateLegacyStorage(): void {
  if (typeof window === "undefined") return;
  // localStorage holds settings; sessionStorage holds onboarding progress.
  for (const pick of [() => window.localStorage, () => window.sessionStorage]) {
    try {
      const store = pick();
      const legacy: string[] = [];
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (key && /^cleraeo[:.]/.test(key)) legacy.push(key);
      }
      for (const oldKey of legacy) {
        const newKey = oldKey.replace(/^cleraeo/, "adein");
        const value = store.getItem(oldKey);
        if (value !== null && store.getItem(newKey) === null) store.setItem(newKey, value);
        store.removeItem(oldKey);
      }
    } catch {
      // storage unavailable: nothing to carry over
    }
  }
}
