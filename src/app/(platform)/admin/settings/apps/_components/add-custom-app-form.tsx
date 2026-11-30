"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useActionToast } from "@/hooks/use-action-toast";
import { addCustomAppAction, type InstallableAppActionState } from "../actions";

const initialState: InstallableAppActionState = { error: null };

// Qualquer área do site (ex.: /academy) vira um app: as páginas sob o caminho passam a ter manifest próprio.
export function AddCustomAppForm() {
  const [state, formAction, pending] = useActionState(addCustomAppAction, initialState);
  useActionToast({ pending, error: state.error, successMessage: "App cadastrado. Ajuste nome e ícone na lista." });

  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
      <div>
        <label htmlFor="custom-app-label" className="block text-xs font-medium text-muted-foreground">
          Nome
        </label>
        <Input id="custom-app-label" name="label" placeholder="Cursos" maxLength={60} required className="mt-1" />
      </div>
      <div>
        <label htmlFor="custom-app-path" className="block text-xs font-medium text-muted-foreground">
          Caminho no site
        </label>
        <Input id="custom-app-path" name="path" placeholder="/academy" maxLength={200} required className="mt-1" />
      </div>
      <Button type="submit" variant="outline" disabled={pending}>
        Cadastrar
      </Button>
    </form>
  );
}
