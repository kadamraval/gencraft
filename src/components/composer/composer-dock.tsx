import * as React from "react"
import { cn } from "@/lib/utils"
import type { DockSide } from "@/lib/ui/composer-dock"

/**
 * Places the composer at the bottom center (max-w-4xl) or inside the right panel (full column width).
 */
export function ComposerDock({ side, children, className }: { side: DockSide; children: React.ReactNode; className?: string }) {
  return side === "bottom" ? (
    <div className={cn("relative mx-auto w-full max-w-4xl shrink-0 pointer-events-auto", className)} data-composer-dock="bottom">
      {children}
    </div>
  ) : (
    <div className={cn("w-full shrink-0 border-t border-border/40 p-2", className)} data-composer-dock="right">
      {children}
    </div>
  )
}

export const ComposerBottom = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <ComposerDock side="bottom" className={className}>
    {children}
  </ComposerDock>
)
