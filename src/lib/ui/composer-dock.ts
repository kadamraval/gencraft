import * as React from "react"

/**
 * Where the composer sits and how wide the right dock is, stored separately per module
 * (Create defaults to bottom, Story and Brand default to right). Saved on this device.
 */

export type DockSide = "bottom" | "right"
export type DockModule = "create" | "story" | "brand"

export const DOCK_DEFAULTS: Record<DockModule, { side: DockSide; width: number }> = {
  create: { side: "bottom", width: 22 },
  story: { side: "right", width: 22 },
  brand: { side: "right", width: 22 },
}

export const DOCK_DEFAULT = DOCK_DEFAULTS.create
/** The right dock's width as a percentage of the page area, kept within these limits */
export const DOCK_MIN = 18
export const DOCK_MAX = 45

const KEY_PREFIX = "gencraft_composer_dock_v2_"

export const clampDockWidth = (w: number, fallback = DOCK_DEFAULT.width): number =>
  Number.isFinite(w) ? Math.min(DOCK_MAX, Math.max(DOCK_MIN, w)) : fallback

type State = { side: DockSide; width: number }

function read(module: DockModule): State {
  const def = DOCK_DEFAULTS[module]
  try {
    const raw = localStorage.getItem(`${KEY_PREFIX}${module}`)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<State>
      return {
        side: parsed.side === "right" ? "right" : parsed.side === "bottom" ? "bottom" : def.side,
        width: clampDockWidth(Number(parsed.width ?? def.width), def.width),
      }
    }
  } catch {
    // storage unavailable or unreadable: the default holds
  }
  return { ...def }
}

const states: Record<DockModule, State> = {
  create: read("create"),
  story: read("story"),
  brand: read("brand"),
}
const listeners: Record<DockModule, Set<() => void>> = {
  create: new Set(),
  story: new Set(),
  brand: new Set(),
}

function setFor(module: DockModule, next: State) {
  states[module] = next
  try {
    localStorage.setItem(`${KEY_PREFIX}${module}`, JSON.stringify(next))
  } catch {
    // the choice just will not persist
  }
  listeners[module].forEach((l) => l())
}

export const dockFor = (module: DockModule) => ({
  get: (): State => states[module],
  setSide: (side: DockSide) => setFor(module, { ...states[module], side }),
  setWidth: (width: number) => setFor(module, { ...states[module], width: clampDockWidth(width, DOCK_DEFAULTS[module].width) }),
  reset: () => setFor(module, { ...states[module], width: DOCK_DEFAULTS[module].width }),
})

export const dock = dockFor("create")

/**
 * Bottom space for a feed that runs behind a bottom-docked composer: the composer's real height (it publishes `--composer-h`,
 * strip and chips included) plus a little air. Nothing in a feed is ever hidden behind the composer.
 */
export const FEED_BOTTOM_PAD: React.CSSProperties = { paddingBottom: "calc(var(--composer-h, 11rem) + 1.5rem)" }

/** Per-module dock choice and its setters. Changing one module never changes another. */
export function useComposerDock(module: DockModule = "create") {
  const current = React.useSyncExternalStore(
    (l) => {
      listeners[module].add(l)
      return () => listeners[module].delete(l)
    },
    () => states[module],
  )
  const api = React.useMemo(() => dockFor(module), [module])
  return { side: current.side, width: current.width, setSide: api.setSide, setWidth: api.setWidth, reset: api.reset }
}
