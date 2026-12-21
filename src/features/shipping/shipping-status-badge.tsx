import { Badge } from "../../components/ui/badge"
import { SHIPPING_OVERALL_STATUS_LABELS } from "./data"
import type { ShippingOverallStatus } from "./types"

type BadgeVariant = "outline" | "secondary"

const OVERALL_STYLES: Record<
  ShippingOverallStatus,
  { variant: BadgeVariant; className: string }
> = {
  pending: {
    variant: "outline",
    className: "border-primary/40 text-primary",
  },
  delivered: { variant: "secondary", className: "" },
}

export function ShippingOverallStatusBadge({
  status,
}: {
  status: ShippingOverallStatus
}) {
  const style = OVERALL_STYLES[status]
  return (
    <Badge variant={style.variant} className={style.className}>
      {SHIPPING_OVERALL_STATUS_LABELS[status]}
    </Badge>
  )
}
