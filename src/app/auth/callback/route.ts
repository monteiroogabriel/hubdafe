import { NextResponse } from "next/server";
import { appUrl } from "@/lib/env";
import { publicClient, sessionClient } from "@/lib/supabase/server";
import { claimPaidPlan } from "@/lib/security/auth";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const tokenType = searchParams.get("type");
  if (tokenHash && (tokenType === "email" || tokenType === "email_change")) {
    // Confirm the address without putting the recipient's session in a browser cookie.
    const { error } = await publicClient().auth.verifyOtp({ token_hash: tokenHash, type: tokenType });
    const notice = error ? "confirmation-link-error" : tokenType === "email_change" ? "email-updated" : "email-confirmed";
    return NextResponse.redirect(new URL(`/entrar?notice=${notice}`, appUrl()), {
      headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
    });
  }

  const code = searchParams.get("code");
  if (code) {
    const client = await sessionClient();
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (!error) {
      await claimPaidPlan(client);
      const destination = searchParams.get("next") === "/dashboard/seguranca?notice=email-updated"
        ? "/dashboard/seguranca?notice=email-updated"
        : searchParams.get("next") === "/dashboard/seguranca" ? "/dashboard/seguranca" : "/dashboard";
      return NextResponse.redirect(new URL(destination, appUrl()));
    }
  }
  return NextResponse.redirect(new URL("/entrar?notice=error", appUrl()));
}
