import { hasError, rowsFrom } from "../../lib/data-api"
import { neon } from "../../lib/neon"
import type { StoreOption } from "./types"

export type StoreChangePlan = {
  additions: string[]
  removals: StoreOption[]
}

export const planStoreChanges = (
  previous: StoreOption[],
  desiredDescriptions: string[],
): StoreChangePlan => {
  const previousDescriptions = new Set(
    previous.map((store) => store.description),
  )
  const desired = new Set(desiredDescriptions)

  return {
    additions: desiredDescriptions.filter(
      (description) => !previousDescriptions.has(description),
    ),
    removals: previous.filter(
      (store) => !desired.has(store.description),
    ),
  }
}

export const storeDescription = (
  stores: StoreOption[],
  storeId: string | null | undefined,
) => {
  if (!storeId) return ""
  return stores.find((store) => store.id === storeId)?.description ?? storeId
}

export const loadStores = async (): Promise<StoreOption[]> => {
  const response = await neon
    .from("stores")
    .select("id, description")
    .order("description", { ascending: true })
  if (hasError(response)) throw response.error
  return rowsFrom<StoreOption>(response)
}

export const findStoresInUse = async (
  stores: StoreOption[],
): Promise<StoreOption[]> => {
  if (stores.length === 0) return []

  const ids = stores.map((store) => store.id)
  const [orderItemsResponse, shippingDetailsResponse] = await Promise.all([
    neon.from("order_items").select("store").in("store", ids),
    neon.from("shipping_details").select("store").in("store", ids),
  ])

  if (hasError(orderItemsResponse) || hasError(shippingDetailsResponse)) {
    throw new Error("No se pudo comprobar si las tiendas están en uso.")
  }

  const usedIds = new Set(
    [
      ...rowsFrom<{ store: string | null }>(orderItemsResponse),
      ...rowsFrom<{ store: string | null }>(shippingDetailsResponse),
    ]
      .map((row) => row.store)
      .filter((storeId): storeId is string => Boolean(storeId)),
  )

  return stores.filter((store) => usedIds.has(store.id))
}

const removeInsertedStores = async (stores: StoreOption[]) => {
  if (stores.length === 0) return true

  try {
    const response = await neon
      .from("stores")
      .delete()
      .in(
        "id",
        stores.map((store) => store.id),
      )
    return !hasError(response)
  } catch {
    return false
  }
}

export type SyncStoresResult =
  | { ok: true; stores: StoreOption[] }
  | { ok: false; message: string }

export const syncStores = async (
  previous: StoreOption[],
  desiredDescriptions: string[],
): Promise<SyncStoresResult> => {
  const plan = planStoreChanges(previous, desiredDescriptions)

  if (plan.additions.length === 0 && plan.removals.length === 0) {
    return { ok: true, stores: previous }
  }

  let storesInUse: StoreOption[]
  try {
    storesInUse = await findStoresInUse(plan.removals)
  } catch {
    return {
      ok: false,
      message:
        "No se pudo comprobar si las tiendas están en uso. No se guardó la configuración.",
    }
  }

  if (storesInUse.length > 0) {
    return {
      ok: false,
      message: `No se guardaron los cambios. Estas tiendas están en uso: ${storesInUse
        .map((store) => store.description)
        .join(", ")}. Consérvalas en la lista para no romper órdenes o pedidos.`,
    }
  }

  let inserted: StoreOption[] = []
  if (plan.additions.length > 0) {
    const insertResponse = await neon
      .from("stores")
      .insert(plan.additions.map((description) => ({ description })))
      .select("id, description")

    if (hasError(insertResponse)) {
      return {
        ok: false,
        message: "No se pudieron agregar las tiendas nuevas. Intenta de nuevo.",
      }
    }

    inserted = rowsFrom<StoreOption>(insertResponse)
    if (inserted.length !== plan.additions.length) {
      const cleaned = await removeInsertedStores(inserted)
      return {
        ok: false,
        message: cleaned
          ? "No se agregaron todas las tiendas nuevas. Intenta de nuevo."
          : "No se agregaron todas las tiendas nuevas y la limpieza falló. Revisa la lista de tiendas antes de continuar.",
      }
    }
  }

  if (plan.removals.length > 0) {
    const deleteResponse = await neon
      .from("stores")
      .delete()
      .in(
        "id",
        plan.removals.map((store) => store.id),
      )
      .select("id")

    if (
      hasError(deleteResponse) ||
      rowsFrom<{ id: string }>(deleteResponse).length !== plan.removals.length
    ) {
      const cleaned = await removeInsertedStores(inserted)
      return {
        ok: false,
        message: cleaned
          ? "No se pudieron eliminar todas las tiendas. No se guardaron los cambios."
          : "No se pudieron eliminar todas las tiendas y la limpieza falló. Revisa la lista antes de continuar.",
      }
    }
  }

  const removalIds = new Set(plan.removals.map((store) => store.id))
  const stores = [
    ...previous.filter((store) => !removalIds.has(store.id)),
    ...inserted,
  ].sort((a, b) => a.description.localeCompare(b.description))

  return { ok: true, stores }
}
