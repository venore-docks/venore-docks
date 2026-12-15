"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { markInboxRead } from "@/contexts/inbox";

// Abrir um aviso: marca como lido e leva ao link dele (sempre caminho interno, validado na gravação). O handler
// confere a sessão e só toca nos avisos de quem está logado.
export async function openInboxNotificationAction(formData: FormData): Promise<void> {
  const result = await markInboxRead({ id: String(formData.get("id") ?? "") });
  revalidatePath("/avisos");
  if (result.success && result.data.url) redirect(result.data.url);
}

export async function markAllInboxReadAction(): Promise<void> {
  await markInboxRead({ all: true });
  revalidatePath("/avisos");
}
