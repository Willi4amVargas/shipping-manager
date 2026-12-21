import * as React from "react"
import { Link, useLocation } from "@tanstack/react-router"
import { neon } from "../lib/neon"
import {
  LogOut,
  Moon,
  Settings,
  Store,
  Sun,
  Truck,
  Users,
} from "lucide-react"
import { UserAvatar } from "@neondatabase/neon-js/auth/react/ui"
import { cn } from "cn"
import { useAppSettings } from "../features/app-settings/context"

type NavItem = {
  to: string
  label: string
  icon: React.ElementType
}

const navItems: NavItem[] = [
  { to: "/pedidos", label: "Pedidos", icon: Truck },
  { to: "/clientes", label: "Clientes", icon: Users },
  { to: "/configuracion", label: "Configuración", icon: Settings },
]

const isNavActive = (pathname: string, to: string) =>
  to === "/pedidos"
    ? pathname.startsWith("/pedidos") ||
      pathname.startsWith("/ordenes") ||
      pathname === "/nueva-orden"
    : pathname.startsWith(to)

const handleSignOut = () => {
  void neon.auth.signOut()
}

export const AppSidebar = () => {
  const location = useLocation()
  const { data: session } = neon.auth.useSession()
  const { shopName, mode, toggleMode } = useAppSettings()

  const user = session?.user
  const displayName = user?.name || user?.email || "Usuario"
  const displayEmail = user?.email

  return (
    <aside className="hidden h-dvh w-64 shrink-0 flex-col justify-between border-r border-border bg-background p-4 md:flex">
      <div>
        <div className="mb-6 flex items-center gap-3">
          <div className="rounded-xl bg-secondary p-2.5">
            <Store
              className="h-5 w-5 text-secondary-foreground"
              aria-hidden="true"
            />
          </div>
          <div className="min-w-0">
            <div className="text-base font-bold break-words text-foreground">
              {shopName}
            </div>
            <div className="text-xs text-muted-foreground">
              Pedidos y clientes
            </div>
          </div>
        </div>

        <nav
          aria-label="Navegación principal"
          className="flex flex-col space-y-1"
        >
          {navItems.map((item) => {
            const isActive = isNavActive(location.pathname, item.to)
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-secondary text-primary"
                    : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                )}
              >
                <item.icon
                  className={cn(
                    "size-4 shrink-0",
                    isActive ? "text-primary" : "text-muted-foreground",
                  )}
                  aria-hidden="true"
                />
                <span className="whitespace-nowrap">{item.label}</span>
              </Link>
            )
          })}
        </nav>
      </div>

      <div className="mt-auto space-y-4 border-t border-border pt-4">
        <div className="space-y-1">
          <button
            type="button"
            className="flex min-h-11 w-full items-center gap-2 rounded-lg px-1 text-xs text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            onClick={toggleMode}
          >
            {mode === "dark" ? (
              <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{mode === "dark" ? "Modo claro" : "Modo oscuro"}</span>
          </button>

          <button
            type="button"
            className="flex min-h-11 w-full items-center gap-2 rounded-lg px-1 text-xs text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-destructive focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            onClick={handleSignOut}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Cerrar sesión</span>
          </button>
        </div>

        <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card p-2.5">
          <UserAvatar
            className="h-8 w-8"
            user={user ?? undefined}
            isPending={session === undefined && user === undefined}
          />
          <div className="flex min-w-0 flex-col gap-0">
            <div className="truncate text-xs font-semibold leading-none text-foreground">
              {displayName}
            </div>
            <div className="mt-0.5 truncate text-[11px] leading-none text-muted-foreground">
              {displayEmail}
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}

export const MobileAppHeader = () => {
  const { shopName, mode, toggleMode } = useAppSettings()
  const modeLabel = mode === "dark" ? "Modo claro" : "Modo oscuro"

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-background px-4 md:hidden">
      <Link
        to="/pedidos"
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        title={shopName}
      >
        <span className="shrink-0 rounded-lg bg-secondary p-2">
          <Store
            className="size-4 text-secondary-foreground"
            aria-hidden="true"
          />
        </span>
        <span className="truncate text-sm font-bold text-foreground">
          {shopName}
        </span>
      </Link>

      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          className="flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary/60 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          aria-label={modeLabel}
          title={modeLabel}
          onClick={toggleMode}
        >
          {mode === "dark" ? (
            <Sun className="size-5" aria-hidden="true" />
          ) : (
            <Moon className="size-5" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          className="flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary/60 hover:text-destructive focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          aria-label="Cerrar sesión"
          onClick={handleSignOut}
        >
          <LogOut className="size-5" aria-hidden="true" />
        </button>
      </div>
    </header>
  )
}

export const MobileBottomNav = () => {
  const location = useLocation()

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-20 flex border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {navItems.map((item) => {
        const isActive = isNavActive(location.pathname, item.to)
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
              isActive
                ? "text-primary"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <item.icon className="size-5" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
