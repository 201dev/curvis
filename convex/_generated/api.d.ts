/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auditTrail from "../auditTrail.js";
import type * as auth from "../auth.js";
import type * as batches from "../batches.js";
import type * as crons from "../crons.js";
import type * as health from "../health.js";
import type * as killswitch from "../killswitch.js";
import type * as kitchens from "../kitchens.js";
import type * as lib_audit from "../lib/audit.js";
import type * as lib_demoPhotos from "../lib/demoPhotos.js";
import type * as lib_guards from "../lib/guards.js";
import type * as lib_seedData from "../lib/seedData.js";
import type * as lib_tokens from "../lib/tokens.js";
import type * as media from "../media.js";
import type * as prechecks from "../prechecks.js";
import type * as sandbox from "../sandbox.js";
import type * as seed from "../seed.js";
import type * as transparency from "../transparency.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auditTrail: typeof auditTrail;
  auth: typeof auth;
  batches: typeof batches;
  crons: typeof crons;
  health: typeof health;
  killswitch: typeof killswitch;
  kitchens: typeof kitchens;
  "lib/audit": typeof lib_audit;
  "lib/demoPhotos": typeof lib_demoPhotos;
  "lib/guards": typeof lib_guards;
  "lib/seedData": typeof lib_seedData;
  "lib/tokens": typeof lib_tokens;
  media: typeof media;
  prechecks: typeof prechecks;
  sandbox: typeof sandbox;
  seed: typeof seed;
  transparency: typeof transparency;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
