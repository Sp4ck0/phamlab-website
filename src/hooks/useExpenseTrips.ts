import { useQuery } from "convex-helpers/react/cache";
import { api } from "@convex/api";
import { useAccessCode } from "./useAccessCode";
import { useOfflineCopy } from "./useOffline";

// The slugs of the trips this person may use Expenses on: it needs its own grant,
// set per access code. undefined = loading; empty = show nothing about Expenses.
export function useExpenseTrips(): string[] | undefined {
  const { code } = useAccessCode();
  const live = useQuery(api.expenses.listExpenseTrips, { code });
  const { value, missing } = useOfflineCopy("expense-trips", live);
  return missing ? [] : (value ?? undefined);
}
