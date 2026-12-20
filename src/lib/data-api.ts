export const rowsFrom = <T,>(response: unknown): T[] => {
  if (Array.isArray(response)) return response as T[]
  if (!response || typeof response !== "object") return []
  const value = response as { results?: unknown; data?: unknown }
  if (Array.isArray(value.results)) return value.results as T[]
  if (Array.isArray(value.data)) return value.data as T[]
  return []
}

export const hasError = (response: unknown): boolean =>
  Boolean(
    response &&
      typeof response === "object" &&
      "error" in response &&
      (response as { error?: unknown }).error,
  )
