import { jsonb, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./users";

export const notificationKindEnum = pgEnum("notification_kind", [
  "lesson_reminder",
  "lesson_moved",
  "lesson_cancelled",
  "breakdown",
  "vehicle_due",
  "licence_expiry",
  "test_eligible",
  "payment_due",
  "review_request",
  "course_offer",
  "general",
]);

/** In-app inbox shared by every role. SMS/WhatsApp delivery can hang off this later. */
export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id),
  kind: notificationKindEnum("kind").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  /** Optional deep link, e.g. /student/lessons/<id>. */
  href: text("href"),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Read-only share links for the owner's numbers. */
export const reportShares = pgTable("report_shares", {
  id: uuid("id").primaryKey().defaultRandom(),
  token: text("token").notNull().unique(),
  /** The aggregate figures at the time the office created the link. */
  snapshot: jsonb("snapshot").$type<import("@/features/admin/reports/metrics").OwnerReport>(),
  range: text("range").notNull(),
  createdById: uuid("created_by_id").references(() => users.id),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
