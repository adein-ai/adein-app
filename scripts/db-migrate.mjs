import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT, "supabase", "migrations");
const SUPABASE_MANAGEMENT_API = "https://api.supabase.com/v1";

/** Parse `.env` and `.env.local` into a plain map without logging any values. */
export function loadEnvFiles(root = ROOT) {
  const merged = { ...process.env };
  for (const file of [".env", ".env.local"]) {
    const full = path.join(root, file);
    if (!fs.existsSync(full)) continue;
    const lines = fs.readFileSync(full, "utf8").split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env) || !merged[key]) {
        merged[key] = val;
      }
    }
  }
  return merged;
}

export function extractProjectRef(supabaseUrl) {
  const raw = String(supabaseUrl ?? "").trim();
  if (!raw) return null;
  try {
    const host = new URL(raw).hostname;
    const ref = host.split(".")[0];
    return /^[a-z0-9]{15,30}$/i.test(ref) ? ref : null;
  } catch {
    return null;
  }
}

export function parseMigrationFilename(filename) {
  const match = /^(\d{8,14})_([a-zA-Z0-9_-]+)\.sql$/.exec(filename);
  if (!match) return null;
  return {
    filename,
    version: match[1],
    name: match[2],
  };
}

export function listMigrationFiles(dir = MIGRATIONS_DIR) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .sort()
    .map((file) => parseMigrationFilename(file))
    .filter(Boolean)
    .map((entry) => ({
      ...entry,
      fullPath: path.join(dir, entry.filename),
    }));
}

export function findPendingMigrations(files, appliedRows) {
  const appliedVersions = new Set();
  const appliedNames = new Set();
  for (const row of appliedRows ?? []) {
    if (row?.version) appliedVersions.add(String(row.version).trim());
    if (row?.name) appliedNames.add(String(row.name).trim());
  }
  return files.filter(
    (file) => !appliedVersions.has(file.version) && !appliedNames.has(file.name)
  );
}

function sqlLiteral(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

async function querySupabaseManagement(projectRef, accessToken, query) {
  const res = await fetch(
    `${SUPABASE_MANAGEMENT_API}/projects/${encodeURIComponent(projectRef)}/database/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query }),
    }
  );
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  if (!res.ok) {
    const detail = json?.message || json?.error || text || `HTTP ${res.status}`;
    throw new Error(`Supabase Management API error (${res.status}): ${detail}`);
  }
  return json;
}

async function fetchAppliedMigrations(projectRef, accessToken) {
  await querySupabaseManagement(
    projectRef,
    accessToken,
    `create schema if not exists supabase_migrations;
     create table if not exists supabase_migrations.schema_migrations (
       version text primary key,
       statements text[],
       name text
     );`
  );
  const rows = await querySupabaseManagement(
    projectRef,
    accessToken,
    `select version, name from supabase_migrations.schema_migrations order by version asc;`
  );
  return Array.isArray(rows) ? rows : [];
}

function runWithSupabaseCli(dbUrl, apply) {
  const args = apply
    ? ["--yes", "supabase", "db", "push", "--db-url", dbUrl]
    : ["--yes", "supabase", "db", "push", "--dry-run", "--db-url", dbUrl];
  const result = spawnSync(
    process.platform === "win32" ? "npx.cmd" : "npx",
    args,
    { stdio: "inherit" }
  );
  if (result.error) throw result.error;
  process.exit(result.status ?? 0);
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const apply = args.has("--apply");
  const statusOnly = args.has("--status");
  const targetFile = process.argv.find((arg) => arg.startsWith("--file="))?.slice(7) ?? null;

  const env = loadEnvFiles();
  const dbUrl = env.SUPABASE_DB_URL?.trim();
  const accessToken = env.SUPABASE_ACCESS_TOKEN?.trim();
  const projectRef = extractProjectRef(
    env.SUPABASE_URL?.trim() || env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  );

  let files = listMigrationFiles();
  if (targetFile) {
    files = files.filter((f) => f.filename === targetFile || f.version === targetFile);
    if (files.length === 0) {
      console.error(`No migration found matching "${targetFile}".`);
      process.exit(1);
    }
  }

  if (dbUrl && !targetFile && !statusOnly) {
    console.log(
      apply
        ? "Running Supabase CLI migration push via SUPABASE_DB_URL..."
        : "Running Supabase CLI dry-run via SUPABASE_DB_URL..."
    );
    runWithSupabaseCli(dbUrl, apply);
    return;
  }

  if (!accessToken || !projectRef) {
    console.log(`Found ${files.length} migration file(s) in supabase/migrations/.`);
    console.error(
      "Missing configuration to connect to Supabase:\n" +
        "  Option A (Management API): set SUPABASE_ACCESS_TOKEN and SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL)\n" +
        "  Option B (Direct Postgres):  set SUPABASE_DB_URL"
    );
    process.exit(1);
  }

  const applied = await fetchAppliedMigrations(projectRef, accessToken);
  const pending = findPendingMigrations(files, applied);

  console.log(
    `Supabase project ${projectRef}: ${applied.length} applied, ${pending.length} pending (of ${files.length} local file(s)).`
  );

  if (pending.length === 0) {
    console.log("Database is up to date.");
    return;
  }

  for (const file of pending) {
    console.log(`  - [PENDING] ${file.filename}`);
  }

  if (statusOnly || !apply) {
    console.log("\nDry-run only. Re-run with `npm run db:migrate -- --apply` to execute pending migrations.");
    return;
  }

  for (const file of pending) {
    const sql = fs.readFileSync(file.fullPath, "utf8");
    const wrapped = [
      "begin;",
      sql,
      `insert into supabase_migrations.schema_migrations (version, name)`,
      `values (${sqlLiteral(file.version)}, ${sqlLiteral(file.name)})`,
      `on conflict (version) do update set name = excluded.name;`,
      "commit;",
    ].join("\n");

    console.log(`Applying ${file.filename}...`);
    await querySupabaseManagement(projectRef, accessToken, wrapped);
    console.log(`Applied ${file.filename}.`);
  }

  console.log("All pending migrations applied successfully.");
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

if (isDirectRun) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
