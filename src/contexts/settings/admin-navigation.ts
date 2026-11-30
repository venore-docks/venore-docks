import type { AdminNavItemDefinition } from "@/platform/admin-shell/admin-navigation.contracts";

export const settingsAdminNavigationItems: AdminNavItemDefinition[] = [
  {
    key: "settings.general",
    label: "Configurações",
    icon: "settings",
    href: "/admin/settings",
    groupKey: "platform",
    groupLabel: "Plataforma",
    groupOrder: 10,
    order: 20,
    requiredPermission: "settings.manage",
  },
  {
    key: "settings.brand",
    label: "Identidade do site",
    icon: "palette",
    href: "/admin/settings/brand",
    groupKey: "platform",
    groupLabel: "Plataforma",
    groupOrder: 10,
    order: 30,
    requiredPermission: "settings.manage",
  },
  {
    key: "settings.apps",
    label: "Apps instaláveis",
    icon: "smartphone",
    href: "/admin/settings/apps",
    groupKey: "platform",
    groupLabel: "Plataforma",
    groupOrder: 10,
    order: 35,
    requiredPermission: "settings.manage",
  },
];
