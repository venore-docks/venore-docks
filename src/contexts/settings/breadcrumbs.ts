import type { BreadcrumbSegmentDefinition } from "@/platform/breadcrumbs/types";
import { staticBreadcrumbSegment } from "@/platform/breadcrumbs/define-segment";

export const settingsBreadcrumbSegments: BreadcrumbSegmentDefinition[] = [
  staticBreadcrumbSegment({ key: "settings.general", segments: ["admin", "settings"], label: "Configurações" }),
  staticBreadcrumbSegment({
    key: "settings.brand",
    segments: ["admin", "settings", "brand"],
    label: "Identidade do site",
  }),
  staticBreadcrumbSegment({
    key: "settings.apps",
    segments: ["admin", "settings", "apps"],
    label: "Apps instaláveis",
  }),
  staticBreadcrumbSegment({
    key: "settings.notifications",
    segments: ["admin", "settings", "notifications"],
    label: "Notificações",
  }),
];
