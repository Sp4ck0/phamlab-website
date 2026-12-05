import { useMemo } from "react";
import { useMutation } from "convex/react";
import { useQuery } from "convex-helpers/react/cache";
import type { FunctionArgs, FunctionReturnType } from "convex/server";
import { api } from "@convex/api";
import { useAccessCode } from "./useAccessCode";
import { useOfflineCopy } from "./useOffline";
import { blockedWhileOffline } from "../lib/offline";

export type ExpenseData = NonNullable<FunctionReturnType<typeof api.expenses.listExpenses>>;
export type Expense = ExpenseData["expenses"][number];
export type Person = ExpenseData["people"][number];
export type ExpenseFields = FunctionArgs<typeof api.expenses.addExpense>["expense"];
export type ImportArgs = Pick<FunctionArgs<typeof api.expenses.importExpenses>, "names" | "rows">;

// A trip's shared expenses (expenses.ts). null = no such trip, or no access.
export function useExpenses(slug: string) {
  const { code } = useAccessCode();
  const live = useQuery(api.expenses.listExpenses, { slug, code });
  const { value, offline, missing } = useOfflineCopy(`expenses:${slug}`, live);
  const add = useMutation(api.expenses.addExpense);
  const update = useMutation(api.expenses.updateExpense);
  const remove = useMutation(api.expenses.removeExpense);
  const savePerson = useMutation(api.expenses.savePerson);
  const removePerson = useMutation(api.expenses.removePerson);
  const importRows = useMutation(api.expenses.importExpenses);

  const edits = useMemo(
    () =>
      blockedWhileOffline(
        {
          add: (expense: ExpenseFields) => add({ slug, code, expense }),
          update: (expenseId: string, baseUpdatedAt: number, expense: ExpenseFields) =>
            update({ slug, code, expenseId, baseUpdatedAt, expense }),
          remove: (expenseId: string, baseUpdatedAt: number) => remove({ slug, code, expenseId, baseUpdatedAt }),
          savePerson: (name: string, id?: string) => savePerson({ slug, code, name, id }),
          removePerson: (id: string) => removePerson({ slug, code, id }),
          importRows: (args: ImportArgs) => importRows({ slug, code, ...args }),
        },
        offline
      ),
    [slug, code, offline, add, update, remove, savePerson, removePerson, importRows]
  );

  return { data: value, notSaved: missing, edits };
}
