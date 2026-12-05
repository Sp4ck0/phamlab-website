// Compiled by `tsc -b`, never imported. Each line below is wrong on purpose. If
// tsc reports "Unused '@ts-expect-error' directive" here, the site has lost the
// backend's types: every api.* call is `any`, so nothing compares what the site
// sends and reads with what the backend takes and returns. Fix the "@convex/*"
// path in tsconfig.app.json (and check ../phamlab is there with its
// node_modules installed); don't change this file.
import { api } from "@convex/api";
import type { FunctionArgs, FunctionReturnType } from "convex/server";

// @ts-expect-error -- getTripCore needs a slug
export const argsAreChecked: FunctionArgs<typeof api.trips.getTripCore> = {};
// @ts-expect-error -- a trip is not a number
export const resultsAreChecked: FunctionReturnType<typeof api.trips.getTripCore> = 0;
