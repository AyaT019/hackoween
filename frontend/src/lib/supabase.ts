import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://c--6a36893b-6a6c-4079-9d4a-d4b827c042d7-prod.lovable.cloud";

const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_CpovXlYYFhul2dtKdTIZLQ_c77Q4YmD";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
