import { z } from "zod";
import { RETIRABLE_TOPICS } from "@/lib/content/overrides";
import { FEED_BREAKS } from "@/lib/feeds/respond";
import { IDENTITY_SWITCHES } from "@/lib/voicollo/identity-claims";
import { WEBHOOK_INJECTIONS } from "@/lib/voicollo/webhooks";
import { CART_TARGET_LIMITS, DEFAULT_CART_TARGET, LOGIN_PERSONAS } from "./scenarios";

/** What POST /api/lab/scenarios accepts — shared with the tests that check every /lab shortcut against it. */
export const scenarioInput = z.discriminatedUnion("scenario", [
  z.object({
    scenario: z.literal("fill-cart"),
    target: z.coerce
      .number()
      .int()
      .min(CART_TARGET_LIMITS.min)
      .max(CART_TARGET_LIMITS.max)
      .default(DEFAULT_CART_TARGET),
  }),
  z.object({ scenario: z.literal("login"), persona: z.enum(LOGIN_PERSONAS).default("batbold") }),
  z.object({ scenario: z.literal("new-visitor") }),
  z.object({ scenario: z.literal("return-policy"), action: z.enum(["edit", "restore"]).default("edit") }),
  z.object({
    scenario: z.literal("retire"),
    topic: z.enum(RETIRABLE_TOPICS).default("belgiin-kart"),
    action: z.enum(["retire", "restore"]).default("retire"),
  }),
  z.object({ scenario: z.literal("feed"), mode: z.enum(["none", ...FEED_BREAKS]).default("html") }),
  // Playbook shortcuts (docs/05 I-03, I-04, X-02): one identity-token switch, one webhook failure.
  z.object({ scenario: z.literal("identity"), switch: z.enum(["none", ...IDENTITY_SWITCHES]) }),
  z.object({ scenario: z.literal("inject"), mode: z.enum(["none", ...WEBHOOK_INJECTIONS]) }),
]);
