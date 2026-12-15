import { redirect } from "next/navigation";
import { getCurrentUser } from "@/contexts/auth";
import { listInbox } from "@/contexts/inbox";
import type { AccountTemplateProps } from "@/contexts/themes/contracts/v8";
import { Button } from "@/components/ui/button";
import { renderTemplate, resolveTemplateContext, resolveTemplateVariant } from "@/platform/theme-rendering/render-template";
import { markAllInboxReadAction, openInboxNotificationAction } from "./actions";

export const dynamic = "force-dynamic";

const WHEN = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

// Caixa de avisos de quem está logado (contexts/inbox): o que os plugins e o core avisaram DENTRO do site. Abrir um
// aviso marca como lido e leva ao link dele. Usa a moldura do template "account" do tema (título + seções).
export default async function InboxPage() {
  const currentUser = await getCurrentUser();
  if (!currentUser.success || !currentUser.data) redirect("/login?callbackUrl=%2Favisos");

  const result = await listInbox();
  const inbox = result.success ? result.data : { items: [], unread: 0 };
  const context = await resolveTemplateContext();
  const props: AccountTemplateProps = {
    ...context.common,
    title: "Avisos",
    subtitle: inbox.unread === 0 ? "Nenhum aviso novo" : inbox.unread === 1 ? "1 aviso novo" : `${inbox.unread} avisos novos`,
    jsonLd: null,
    outlets: { before: null, after: null },
    sections: (
      <>
        {!result.success && (
          <p role="alert" className="rounded-md border border-border px-3 py-2 text-sm text-foreground">
            Não conseguimos carregar os avisos agora.
          </p>
        )}
        {inbox.unread > 0 && (
          <form action={markAllInboxReadAction} className="flex justify-end">
            <Button type="submit" variant="ghost" size="sm">
              Marcar todos como lidos
            </Button>
          </form>
        )}
        {inbox.items.length === 0 ? (
          <p className="rounded-lg border border-dashed px-4 py-6 text-sm text-muted-foreground">Você ainda não recebeu avisos.</p>
        ) : (
          <ul className="divide-y overflow-hidden rounded-lg border bg-card">
            {inbox.items.map((item) => (
              <li key={item.id}>
                <form action={openInboxNotificationAction}>
                  <input type="hidden" name="id" value={item.id} />
                  <button
                    type="submit"
                    className="flex w-full items-start gap-3 px-4 py-3 text-start outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  >
                    <span aria-hidden className={item.read ? "mt-1.5 size-2 shrink-0" : "mt-1.5 size-2 shrink-0 rounded-full bg-primary"} />
                    <span className="min-w-0 flex-1">
                      <span className={item.read ? "block text-sm text-muted-foreground" : "block text-sm font-medium text-foreground"}>
                        {item.title}
                        {item.count > 1 && <span className="font-normal text-muted-foreground"> · {item.count} avisos</span>}
                      </span>
                      {item.body && <span className="block text-sm break-words text-muted-foreground">{item.body}</span>}
                      <span className="block text-xs text-muted-foreground">
                        <time dateTime={item.at}>{WHEN.format(new Date(item.at))}</time>
                        {!item.read && <span className="sr-only"> · não lido</span>}
                      </span>
                    </span>
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </>
    ),
  };

  return renderTemplate(context.theme, "account", props, {
    variant: resolveTemplateVariant("account", { section: context.section }),
  });
}
