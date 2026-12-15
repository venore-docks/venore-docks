import { describe, expect, it } from "vitest";
import { cleanInboxNotification, internalPath, INBOX_TITLE_MAX } from "./clean";

describe("internalPath", () => {
  it("aceita só caminho interno", () => {
    expect(internalPath("/planner/abc?aba=lista")).toBe("/planner/abc?aba=lista");
    for (const bad of ["https://x.test/a", "//x.test/a", "/\\x.test", "javascript:alert(1)", "planner", "", null, "/a\nb"]) {
      expect(internalPath(bad)).toBeNull();
    }
  });
});

describe("cleanInboxNotification", () => {
  const base = { source: "planner", actorId: "u1", title: " Nova  tarefa\npara você ", body: " Trocar lâmpadas " };

  it("limpa textos e descarta link externo", () => {
    expect(cleanInboxNotification({ ...base, url: "https://x.test", groupKey: " g1 " })).toEqual({
      source: "planner",
      actorId: "u1",
      title: "Nova tarefa para você",
      body: "Trocar lâmpadas",
      url: null,
      groupKey: "g1",
    });
  });

  it("corta título longo e exige origem, destinatário e título", () => {
    expect(cleanInboxNotification({ ...base, title: "a".repeat(500) })?.title).toHaveLength(INBOX_TITLE_MAX);
    expect(cleanInboxNotification({ ...base, title: "  " })).toBeNull();
    expect(cleanInboxNotification({ ...base, actorId: "" })).toBeNull();
    expect(cleanInboxNotification({ ...base, source: "" })).toBeNull();
  });
});
