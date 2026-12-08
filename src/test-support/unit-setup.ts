import { vi } from "vitest";

// Testes unitários nunca tocam o banco (AGENTS.md §5). O contador de versões de cache
// (platform.cache_versions) é o único acesso a banco que fica por trás de quase toda leitura e
// escrita de cms/mídia (sincronização entre instâncias, infrastructure/cache/shared-cache.ts).
// Sem este mock, cada teste desses iria ao DATABASE_URL do .env local (ou falharia a conexão no CI).
// Teste que precisa de outro comportamento declara o próprio vi.mock do módulo, que tem precedência.
vi.mock("@/infrastructure/cache/cache-version", () => ({
  bumpCacheVersion: vi.fn(async () => undefined),
  bumpCacheVersions: vi.fn(async () => undefined),
  readCacheVersion: vi.fn(async () => 0),
  readCacheVersions: vi.fn(async () => new Map<string, number>()),
}));
