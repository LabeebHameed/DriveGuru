import { boolean, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./users";

export const documentTypeEnum = pgEnum("document_type", ["id_proof", "address_proof", "photo", "learner_licence", "medical_certificate", "other"]);

/** Collected once per learner, reused for every course and the RTO paperwork. */
export const studentDocuments = pgTable("student_documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  studentId: uuid("student_id").notNull().references(() => users.id),
  type: documentTypeEnum("type").notNull(),
  /** Data URL or storage URL. */
  fileUrl: text("file_url").notNull(),
  fileName: text("file_name"),
  verified: boolean("verified").notNull().default(false),
  uploadedAt: timestamp("uploaded_at", { withTimezone: true }).notNull().defaultNow(),
});
