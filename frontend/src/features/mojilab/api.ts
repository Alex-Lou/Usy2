import { apiRequest } from "../../lib/api/client";
import type { Recipe } from "./render/recipe";

/**
 * (⚗) My Mojilab creations on the server (backend mojilab/MojilabController): private to my account.
 * Each is named by the phone ({@code id}, a UUID): sending it again changes the same one, so a
 * creation made offline and sent later, or twice, stays one.
 */
export interface Creation {
  id: string;
  kind: Recipe["kind"];
  /** null when removed (only its mark is left). */
  recipe: Recipe | null;
  updatedAt: string;
  removed: boolean;
}

/** A page of what changed. */
export interface Changes {
  creations: Creation[];
  /** Given back as {@code since} for the next page (null: nothing yet). */
  cursor: string | null;
  /** Another page follows. */
  more: boolean;
  /** Read from the start (the cursor was too old): what this phone holds and has sent is forgotten. */
  reset: boolean;
}

const PATH = "/api/mojilab/creations";

/** A page of mine, or of what changed after the cursor (removed ones too). */
export const fetchChanges = (since?: string | null, limit = 100): Promise<Changes> =>
  apiRequest<Changes>(`${PATH}?limit=${limit}${since ? `&since=${encodeURIComponent(since)}` : ""}`);

export const saveCreation = (id: string, recipe: Recipe): Promise<Creation> =>
  apiRequest<Creation>(`${PATH}/${encodeURIComponent(id)}`, { method: "PUT", body: { recipe } });

export const removeCreation = (id: string): Promise<void> =>
  apiRequest<void>(`${PATH}/${encodeURIComponent(id)}`, { method: "DELETE" });
