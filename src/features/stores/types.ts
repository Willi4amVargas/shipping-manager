import type { Database } from "../../types/database"

export type StoreOption = Pick<
  Database["public"]["Tables"]["stores"]["Row"],
  "id" | "description"
>
