import { createClient } from "@supabase/supabase-js";
import "dotenv/config";

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.warn(
    "[Supabase Warning] Missing SUPABASE_URL or SUPABASE_ANON_KEY in environment variables."
  );
}

export const supabase = createClient(supabaseUrl || "", supabaseKey || "", {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

let isConnected = false;
let lastPingTime = 0;

/**
 * Health probe for Supabase without leaking secrets or credentials
 */
export async function getSupabaseHealth() {
  if (!supabaseUrl || !supabaseKey) {
    return { ok: false, status: "unconfigured", error: "Missing database credentials" };
  }

  const start = Date.now();
  try {
    const { error } = await supabase.from("departments").select("id").limit(1);
    const latencyMs = Date.now() - start;
    if (error && error.code !== "PGRST116" && !error.message?.includes("relation")) {
      return { ok: false, status: "degraded", latencyMs, error: error.message };
    }
    isConnected = true;
    lastPingTime = Date.now();
    return { ok: true, status: "connected", latencyMs };
  } catch (err) {
    isConnected = false;
    return { ok: false, status: "unreachable", error: err.message || "Connection timed out" };
  }
}

/**
 * Validates connection to Supabase database with exponential backoff retries
 */
export async function connectSupabase(maxRetries = 3) {
  if (!supabaseUrl || !supabaseKey) {
    console.error("[Supabase Error] SUPABASE_URL or SUPABASE_ANON_KEY is missing in environment variables.");
    return null;
  }

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const health = await getSupabaseHealth();
      if (health.ok) {
        const maskedHost = supabaseUrl.replace(/^https?:\/\//, "").split(".")[0];
        console.log(`[Supabase] ✅ Connected successfully to project [${maskedHost}...] (latency: ${health.latencyMs}ms)`);
        isConnected = true;
        return supabase;
      }

      console.warn(`[Supabase] Connection attempt ${attempt}/${maxRetries} returned status: ${health.status} (${health.error || "no response"})`);
    } catch (err) {
      console.warn(`[Supabase] Connection attempt ${attempt}/${maxRetries} failed:`, err.message || err);
    }

    if (attempt < maxRetries) {
      const delayMs = Math.min(1000 * Math.pow(2, attempt - 1), 5000);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  console.error(`[Supabase Error] Unable to establish database connection after ${maxRetries} attempts.`);
  return null;
}
