"use client";

import { useFormStatus } from "react-dom";
import { Loader2, LogOut } from "lucide-react";
import { signOutAction } from "@/app/(auth)/actions";
import { cn } from "@/lib/utils";

// Botão "Sair da conta" para telas fora da casca do Venore Docks (app instalado de plugin, ex.: o
// Colabora em /ext/colabora/app), que não têm o menu do usuário do tema. Plugin não importa signOut
// (sdk/auth.ts): usa este componente via @venore/plugin-sdk/ui, mesmo padrão do PushToggle.
//
// "icon": botão redondo só com o ícone, para cabeçalho de app. "text": linha com ícone e texto.
// `callbackUrl`: para onde o próximo login volta (ex.: a home do app); validado no servidor
// (toSafeCallbackUrl), caminho relativo da própria origem.
export type SignOutButtonVariant = "icon" | "text";

export function SignOutButton({
  variant = "icon",
  callbackUrl,
  label = "Sair da conta",
  className,
}: {
  variant?: SignOutButtonVariant;
  callbackUrl?: string;
  label?: string;
  className?: string;
}) {
  return (
    <form action={signOutAction} className={cn(variant === "icon" && "shrink-0", className)}>
      {callbackUrl && <input type="hidden" name="callbackUrl" value={callbackUrl} />}
      <SignOutSubmit variant={variant} label={label} />
    </form>
  );
}

function SignOutSubmit({ variant, label }: { variant: SignOutButtonVariant; label: string }) {
  const { pending } = useFormStatus();
  const Icon = pending ? Loader2 : LogOut;
  const iconClass = cn("size-5 rtl:rotate-180", pending && "animate-spin");

  if (variant === "icon") {
    return (
      <button
        type="submit"
        disabled={pending}
        aria-label={label}
        title={label}
        className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
      >
        <Icon className={iconClass} aria-hidden />
      </button>
    );
  }

  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
    >
      <Icon className={iconClass} aria-hidden />
      {label}
    </button>
  );
}
