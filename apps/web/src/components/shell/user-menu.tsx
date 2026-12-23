"use client";
import { useRouter } from "next/navigation";
import { LogOut, Moon, Search, Shield, Sun } from "lucide-react";
import { logSignOutAction } from "@/app/actions";
import { Menu, MenuItem, MenuLine } from "@/components/ui/menu";
import { Avatar } from "@/components/ui/primitives";
import { signOut } from "@/lib/auth-client";
import { forgetDevice } from "@/lib/device-data";
import { useT } from "@/lib/i18n-client";
import { shownEmail } from "@/lib/utils";
import { MENU } from "./nav";
import type { ShellUser } from "./shell";
import { useTheme } from "./theme";

/** Everything that is about the account and not about practising. */
export function UserMenu({ user, onSearch }: { user: ShellUser; onSearch: () => void }) {
  const t = useT();
  const router = useRouter();
  const { dark, toggle } = useTheme();
  return (
    <Menu
      label={t("Menu: {name}", { name: user.name })}
      trigger={
        <button aria-label={t("Menu: {name}", { name: user.name })} data-guide="user-menu" className="grid size-10 shrink-0 place-items-center rounded-full transition hover:bg-wash">
          <Avatar name={user.name} image={user.image} color={user.color} size={32} />
        </button>
      }
    >
      <div className="px-3 pb-2 pt-2">
        <div className="truncate text-[14px] font-medium text-ink">{user.name}</div>
        <div className="truncate text-[13px] text-muted">{user.isDemo ? t("Demo account") : shownEmail(user.email) || t("Passkey account")}</div>
      </div>
      <MenuLine />
      {MENU.map((m) => (
        <MenuItem key={m.href} id={m.id} icon={m.icon} href={m.href}>
          {t(m.label)}
        </MenuItem>
      ))}
      <MenuItem id="search" icon={Search} onSelect={onSearch}>
        {t("Search")}
      </MenuItem>
      <MenuItem icon={dark ? Sun : Moon} onSelect={toggle}>
        {dark ? t("Light theme") : t("Dark theme")}
      </MenuItem>
      {/* Only admins see it: statistics, the activity log, insights, announcements and the coach's controls. */}
      {user.isAdmin && (
        <MenuItem icon={Shield} href="/admin">
          {t("Admin")}
        </MenuItem>
      )}
      <MenuLine />
      <MenuItem
        icon={LogOut}
        onSelect={async () => {
          await logSignOutAction().catch(() => {});
          await signOut();
          forgetDevice();
          router.push("/");
          router.refresh();
        }}
      >
        {t("Sign out")}
      </MenuItem>
    </Menu>
  );
}
