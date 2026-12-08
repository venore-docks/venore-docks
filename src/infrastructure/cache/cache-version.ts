import { eq, inArray, sql } from "drizzle-orm";
import { db } from "@/infrastructure/database/client";
import { cacheVersions } from "@/infrastructure/database/platform-schema";

// Contador por namespace em platform.cache_versions — o jeito barato de invalidar um cache em
// memória em TODAS as instâncias (serverless/réplicas) sem Redis: quem escreve incrementa, quem
// lê compara com o último valor visto (ver rbac/user-context-cache.ts e shared-cache.ts).
export async function bumpCacheVersion(namespace: string): Promise<void> {
  await bumpCacheVersions([namespace]);
}

export async function readCacheVersion(namespace: string): Promise<number> {
  const [row] = await db
    .select({ version: cacheVersions.version })
    .from(cacheVersions)
    .where(eq(cacheVersions.namespace, namespace))
    .limit(1);
  return row?.version ?? 0;
}

// Vários namespaces num INSERT só. Sem repetição na lista: o Postgres recusa um ON CONFLICT DO
// UPDATE que toca a mesma linha duas vezes no mesmo comando.
export async function bumpCacheVersions(namespaces: readonly string[]): Promise<void> {
  const unique = [...new Set(namespaces)];
  if (unique.length === 0) return;
  await db
    .insert(cacheVersions)
    .values(unique.map((namespace) => ({ namespace, version: 1 })))
    .onConflictDoUpdate({
      target: cacheVersions.namespace,
      set: { version: sql`${cacheVersions.version} + 1`, updatedAt: sql`now()` },
    });
}

// Uma consulta para todos os namespaces; o que não tem linha ainda fica fora do Map (= versão 0).
export async function readCacheVersions(namespaces: readonly string[]): Promise<Map<string, number>> {
  const unique = [...new Set(namespaces)];
  if (unique.length === 0) return new Map();
  const rows = await db
    .select({ namespace: cacheVersions.namespace, version: cacheVersions.version })
    .from(cacheVersions)
    .where(inArray(cacheVersions.namespace, unique));
  return new Map(rows.map((row) => [row.namespace, row.version]));
}
