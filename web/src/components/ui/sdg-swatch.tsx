import { cn } from "@/lib/format";
import { sdgInk, type Sdg } from "@/lib/sdg";

/**
 * The goal number on its official colour. The number is white or black, whichever
 * reads better on that colour; an unknown goal shows "?" on the missing colour.
 */
export function SdgSwatch({ sdg, className }: { sdg?: Sdg; className?: string }) {
  return (
    <span
      className={cn(
        "rounded-stamp grid shrink-0 place-items-center font-bold tabular-nums",
        !sdg ? "bg-missing text-paper" : sdgInk(sdg.color) === "white" ? "text-white" : "text-black",
        className,
      )}
      style={sdg ? { background: sdg.color } : undefined}
    >
      {sdg?.number ?? "?"}
    </span>
  );
}
