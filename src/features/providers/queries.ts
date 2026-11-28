import "server-only";
import { backendConfigured } from "@/lib/env";
import { publicClient } from "@/lib/supabase/server";
import type { Category, DirectoryProfile, PublicProfile } from "@/types/domain";
export async function directoryIndex(): Promise<DirectoryProfile[] | null> {
  if (!backendConfigured()) return null;
  const { data, error } = await publicClient().rpc("public_directory_index");
  if (error) {
    console.error("[directory] public_directory_index RPC failed", { code: error.code, message: error.message });
    return null;
  }
  return data as DirectoryProfile[];
}
export async function categories(): Promise<Category[]> {
  if (!backendConfigured()) return [];
  const { data, error } = await publicClient().rpc("public_categories");
  if (error) {
    console.error("[directory] public_categories RPC failed", { code: error.code, message: error.message });
    return [];
  }
  return data as Category[];
}
export async function publicProfile(slug: string): Promise<PublicProfile | null> {
  if (!backendConfigured()) return null;
  const { data, error } = await publicClient().rpc("get_public_profile", { p_slug: slug });
  if (error) throw new Error("DIRECTORY_UNAVAILABLE");
  return data as PublicProfile | null;
}
