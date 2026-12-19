/** Typed env access. Required values throw in production and fall back to dev defaults locally. */

export const env = {
  get sessionSecret() {
    const value = process.env.SESSION_SECRET;
    if (value) return value;
    if (process.env.NODE_ENV === "production") throw new Error("Missing required env var SESSION_SECRET");
    return "dev-only-session-secret-change-me";
  },
  /** Optional. Mapbox Directions for road routing; without it the public OSRM server is used. */
  get mapboxToken(): string | undefined {
    return process.env.MAPBOX_TOKEN || undefined;
  },
};
