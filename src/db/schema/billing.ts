import { boolean, integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { enrollments } from "./courses";
import { users } from "./users";

export const invoiceStatusEnum = pgEnum("invoice_status", ["unpaid", "partial", "paid", "void"]);
export const paymentMethodEnum = pgEnum("payment_method", ["cash", "card", "upi"]);
export const incomeCategoryEnum = pgEnum("income_category", ["course_fee", "extra_lesson", "licence_service", "refresher", "govt_fee"]);

export const invoices = pgTable("invoices", {
  id: uuid("id").primaryKey().defaultRandom(),
  number: text("number").notNull().unique(),
  studentId: uuid("student_id").notNull().references(() => users.id),
  enrollmentId: uuid("enrollment_id").references(() => enrollments.id),
  issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
  /** Sum of GST-able lines (school's own fee). */
  subtotalInr: integer("subtotal_inr").notNull(),
  gstRatePct: integer("gst_rate_pct").notNull().default(18),
  gstInr: integer("gst_inr").notNull(),
  /** Government (RTO) fees, passed through without GST. */
  govtFeeInr: integer("govt_fee_inr").notNull().default(0),
  totalInr: integer("total_inr").notNull(),
  status: invoiceStatusEnum("status").notNull().default("unpaid"),
  /** Optional: when the balance must be paid (e.g. before the test). */
  dueOn: text("due_on"),
});

export const invoiceItems = pgTable("invoice_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  invoiceId: uuid("invoice_id").notNull().references(() => invoices.id),
  description: text("description").notNull(),
  category: incomeCategoryEnum("category").notNull(),
  quantity: integer("quantity").notNull().default(1),
  unitPriceInr: integer("unit_price_inr").notNull(),
  amountInr: integer("amount_inr").notNull(),
  gstApplicable: boolean("gst_applicable").notNull().default(true),
});

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  invoiceId: uuid("invoice_id").notNull().references(() => invoices.id),
  studentId: uuid("student_id").notNull().references(() => users.id),
  amountInr: integer("amount_inr").notNull(),
  method: paymentMethodEnum("method").notNull(),
  reference: text("reference"),
  paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Instructor pay for hours taught in a period (YYYY-MM-DD inclusive). */
export const instructorPayouts = pgTable("instructor_payouts", {
  id: uuid("id").primaryKey().defaultRandom(),
  instructorId: uuid("instructor_id").notNull().references(() => users.id),
  periodStart: text("period_start").notNull(),
  periodEnd: text("period_end").notNull(),
  minutesTaught: integer("minutes_taught").notNull(),
  hourlyRateInr: integer("hourly_rate_inr").notNull(),
  amountInr: integer("amount_inr").notNull(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
