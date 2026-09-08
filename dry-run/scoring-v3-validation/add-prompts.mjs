import { localEnv } from "../scan-v3-verification/local-env.mjs";
const cfg = localEnv({});
const { createClient } = await import("@supabase/supabase-js");
const admin = createClient(cfg.API_URL, cfg.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const WS = "8393f92c-dc67-4dea-83dc-358b38427974";
const EXTRA = [
  "Which brands sell a vitamin C face wash in India?",
  "Which brands offer a serum for open pores in India?",
  "Which brands sell a foot cream for cracked heels in India?",
  "Which brands offer a scalp serum for hair fall in India?",
  "Which brands sell a body wash for dry skin in India?",
  "Which brands offer a face oil for glow in India?",
  "Which brands sell a sheet mask range in India?",
  "Which brands offer a beard growth serum in India?",
  "Which brands sell a hand cream in India?",
  "Which brands offer a spot treatment for pimples in India?",
  "Which brands sell a lightweight day cream in India?",
  "Which brands offer a cleanser with salicylic acid in India?",
  "Which brands sell a face scrub for blackheads in India?",
  "Which brands offer a serum with ceramides in India?",
  "Which brands sell a sunscreen stick in India?",
  "Which brands offer a moisturiser with SPF in India?",
  "Which brands sell a hair mask for damaged hair in India?",
  "Which brands offer a face serum for sensitive skin in India?",
  "Which brands sell a lip sleeping mask in India?",
  "Which brands offer an anti-dandruff shampoo in India?",
];
const { data: node } = await admin.from("kb_nodes").select("id").eq("workspace_id", WS).limit(1).single();
const { data: existing } = await admin.from("kb_prompts").select("prompt_text").eq("workspace_id", WS);
const have = new Set((existing ?? []).map((p) => p.prompt_text));
const toAdd = EXTRA.filter((p) => !have.has(p));
if (toAdd.length) {
  const { error } = await admin.from("kb_prompts").insert(toAdd.map((prompt_text) => ({ workspace_id: WS, kb_node_id: node.id, prompt_text, is_branded: false })));
  if (error) throw new Error(error.message);
}
const { count } = await admin.from("kb_prompts").select("id", { count: "exact", head: true }).eq("workspace_id", WS).eq("is_branded", false);
console.log(`added ${toAdd.length}, total unbranded prompts: ${count}`);
