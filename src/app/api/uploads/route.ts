import { NextResponse } from "next/server";
import { z } from "zod";
import { sessionClient, technicalClient } from "@/lib/supabase/server";
import { sameOrigin } from "@/lib/security/http";
import { imageMaxBytes, imageMimeTypes } from "@/lib/storage/images";

const uploadInput = z.object({
  profileId: z.uuid().optional(),
  name: z.string().min(1).max(120),
  size: z.number().int().positive().max(imageMaxBytes),
  type: z.enum([...imageMimeTypes, "application/pdf"]),
});

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Abra o formulário no endereço do HUB e tente novamente." }, { status: 403 });
  }

  const input = uploadInput.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json({ error: "Confira o formato e o tamanho do arquivo." }, { status: 400 });
  }

  const client = await sessionClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Entre novamente para enviar arquivos." }, { status: 401 });
  }

  if (!process.env.SUPABASE_SECRET_KEY) {
    return NextResponse.json({ error: "O envio de arquivos ainda não foi configurado neste ambiente." }, { status: 503 });
  }

  try {
    const technical = technicalClient();
    const { profileId, name, size, type } = input.data;
    if (profileId) {
      const { data: ownsProfile, error: ownershipError } = await client.rpc("owns_provider", { p_id: profileId });
      if (ownershipError) throw ownershipError;
      if (!ownsProfile) {
        return NextResponse.json({
          error: "Este perfil não está disponível para a conta atual. Reabra Meu perfil e tente novamente.",
        }, { status: 403 });
      }
    }
    const { data: asset, error } = await client.rpc("reserve_upload", {
      p_name: name.replace(/[^\p{L}\p{N} ._-]/gu, ""),
      p_size: size,
      p_kind: type === "application/pdf" ? "pdf" : "image",
    });

    if (error) {
      const messages: Record<string, string> = {
        FORBIDDEN: "Não foi possível acessar seu perfil para enviar o arquivo. Reabra Meu perfil e tente novamente.",
        FILE_LIMIT: "O arquivo ultrapassa o limite de tamanho.",
        QUOTA_EXCEEDED: "Seu perfil atingiu o limite de armazenamento.",
        UPLOAD_RATE_LIMIT: "Você atingiu o limite de envios por hora. Tente mais tarde.",
      };
      const message = messages[error.message];
      if (!message) throw error;
      return NextResponse.json({ error: message }, { status: 400 });
    }

    const { data: signed, error: signError } = await technical.storage.from("quarantine")
      .createSignedUploadUrl(asset.object_key, { upsert: false });
    if (signError) throw signError;

    return NextResponse.json(
      { id: asset.id, url: signed.signedUrl, path: signed.path, token: signed.token },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "O armazenamento está indisponível. Tente novamente em instantes." }, { status: 502 });
  }
}
