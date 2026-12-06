import "server-only";
import { asc } from "drizzle-orm";
import { cache } from "react";
import { getDb } from "@/lib/db/client";
import { services, staff, stores } from "@/lib/db/schema";

export const getStores = cache(async () => getDb().select().from(stores).orderBy(asc(stores.sort)));
export const getServices = cache(async () => getDb().select().from(services).orderBy(asc(services.sort)));
export const getStaff = cache(async () => getDb().select().from(staff));
