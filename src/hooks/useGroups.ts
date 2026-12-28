import { useMemo } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionArgs, FunctionReturnType } from "convex/server";
import { api } from "@convex/api";

export type GroupData = NonNullable<FunctionReturnType<typeof api.groups.getGroup>>;
export type GroupEntry = GroupData["entries"][number];
export type GroupExpense = FunctionArgs<typeof api.groups.addExpense>["expense"];

// One cost-splitting group (groups.ts). null = no such group, or no access.
export function useGroup(groupId: string, code: string) {
  const data = useQuery(api.groups.getGroup, { groupId, code });
  const add = useMutation(api.groups.addExpense);
  const update = useMutation(api.groups.updateExpense);
  const remove = useMutation(api.groups.removeEntry);
  const pay = useMutation(api.groups.recordPayment);
  const savePerson = useMutation(api.groups.savePerson);
  const removePerson = useMutation(api.groups.removePerson);
  const rename = useMutation(api.groups.renameGroup);
  const share = useMutation(api.groups.shareGroup);
  const removeGroup = useMutation(api.groups.removeGroup);

  const edits = useMemo(() => {
    const at = { groupId, code };
    return {
      add: (expense: GroupExpense) => add({ ...at, expense }),
      update: (entryId: string, baseUpdatedAt: number, expense: GroupExpense) =>
        update({ ...at, entryId, baseUpdatedAt, expense }),
      remove: (entryId: string, baseUpdatedAt: number) => remove({ ...at, entryId, baseUpdatedAt }),
      pay: (payment: { date: string; from: string; to: string; usdCents: number }) => pay({ ...at, ...payment }),
      savePerson: (name: string, id?: string) => savePerson({ ...at, name, id }),
      removePerson: (id: string) => removePerson({ ...at, id }),
      rename: (name: string) => rename({ ...at, name }),
      share: (shareWith: FunctionArgs<typeof api.groups.shareGroup>["shareWith"]) => share({ ...at, shareWith }),
      removeGroup: () => removeGroup(at),
    };
  }, [groupId, code, add, update, remove, pay, savePerson, removePerson, rename, share, removeGroup]);

  return { data, edits };
}
