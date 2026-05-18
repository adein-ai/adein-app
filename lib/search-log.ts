import { getSupabaseAdmin } from "./supabase/server";

export interface SearchLogPayload {
  ip: string;
  brandInput: string;
  brandName: string;
  category: string;
}

export async function logSearchRequest(payload: SearchLogPayload): Promise<void> {
  console.info(
    JSON.stringify({
      event: "scan_search",
      at: new Date().toISOString(),
      ip: payload.ip,
      brandInput: payload.brandInput,
      brandName: payload.brandName,
      category: payload.category,
    })
  );

  const supabase = getSupabaseAdmin();
  if (!supabase) return;

  const { error } = await supabase.from("search_logs").insert({
    ip: payload.ip,
    brand_input: payload.brandInput,
    brand_name: payload.brandName,
    category: payload.category,
  });

  if (error) {
    console.error(
      JSON.stringify({
        event: "scan_search_supabase_error",
        message: error.message,
        code: error.code,
      })
    );
  }
}
