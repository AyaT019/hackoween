import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://mvalxblnbhmitspplmkw.supabase.co";

const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_FGip2AEIhHoZW6zVb98N7g_V3gCIem9";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
