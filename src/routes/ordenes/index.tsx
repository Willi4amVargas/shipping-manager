import { Navigate, createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/ordenes/")({
  component: OrdenesRedirect,
})

function OrdenesRedirect() {
  return <Navigate to="/pedidos" replace />
}
