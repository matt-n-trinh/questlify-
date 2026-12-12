import { AuthClient, type Session } from "@supabase/auth-js";
import { PostgrestClient } from "@supabase/postgrest-js";
import { create } from "zustand";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const auth =
  url && key
    ? new AuthClient({
        url: url + "/auth/v1",
        headers: { apikey: key },
        storageKey: "questlify-auth",
        flowType: "pkce",
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      })
    : null;

export async function supportsGoogle(signal: AbortSignal) {
  if (!url || !key) return false;
  const response = await fetch(url + "/auth/v1/settings", { headers: { apikey: key }, signal });
  return response.ok && (await response.json()).external?.google === true;
}

export type Report = { scope: string; status: string; updated: string; votes: number };
type Cloud = {
  session: Session | null;
  ready: boolean;
  conflict?: (useLocal: boolean) => void;
  message: string;
  reports: Record<string, Report>;
  refresh: number;
};
export const useCloud = create<Cloud>(() => ({
  session: null,
  ready: false,
  message: "",
  reports: {},
  refresh: 0,
}));

export function database() {
  const token = useCloud.getState().session?.access_token;
  if (!url || !key) throw Error("Cloud unavailable");
  return new PostgrestClient(url + "/rest/v1", {
    headers: { apikey: key, ...(token ? { Authorization: "Bearer " + token } : {}) },
  });
}
