// Account-list checks for the dry-run capture (review 2026-09-27). Kept separate so they unit-test
// without launching a browser. No function here ever includes a password in its output.

export const EXPECTED_ACCOUNTS = 7;

export function folderFor(brand) {
  return String(brand ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** JSON.parse errors quote the input, which here holds passwords, so the message is replaced. */
export function parseAccountsJson(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("DRYRUN_ACCOUNTS is not valid JSON (contents not shown)");
  }
}

/** Every problem with the list; empty means it is safe to capture. */
export function validateAccounts(accounts) {
  if (!Array.isArray(accounts)) return ["account list is not a JSON array"];
  const errors = [];
  if (accounts.length !== EXPECTED_ACCOUNTS) errors.push(`expected ${EXPECTED_ACCOUNTS} accounts, got ${accounts.length}`);
  const emails = new Set();
  const folders = new Set();
  accounts.forEach((a, i) => {
    const n = i + 1;
    for (const field of ["brand", "email", "password"]) {
      if (typeof a?.[field] !== "string" || !a[field].trim()) errors.push(`account ${n}: ${field} missing`);
    }
    const email = typeof a?.email === "string" ? a.email.trim().toLowerCase() : "";
    const folder = folderFor(a?.brand);
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.push(`account ${n}: email is not an address`);
    if (email && emails.has(email)) errors.push(`account ${n}: duplicate email ${email}`);
    if (typeof a?.brand === "string" && a.brand.trim() && !folder) errors.push(`account ${n}: brand name has no letters or digits`);
    if (folder && folders.has(folder)) errors.push(`account ${n}: duplicate brand folder ${folder}`);
    if (email) emails.add(email);
    if (folder) folders.add(folder);
  });
  return errors;
}
