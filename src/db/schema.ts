import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  decimal,
  index,
  inet,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const globalRole = pgEnum("global_role", [
  "PARTICIPANT",
  "EVALUATOR",
  "ADMIN",
]);
export const accountStatus = pgEnum("account_status", ["ACTIVE", "SUSPENDED"]);
export const teamStatus = pgEnum("team_status", ["ACTIVE", "INACTIVE"]);
export const teamRole = pgEnum("team_role", ["LEADER", "MEMBER"]);
export const submissionStatus = pgEnum("submission_status", [
  "PENDING_SCAN",
  "SUBMITTED",
  "REJECTED",
  "EVALUATED",
]);
export const scanStatus = pgEnum("scan_status", [
  "PENDING_SCAN",
  "CLEAN",
  "REJECTED",
]);
export const assignmentStatus = pgEnum("assignment_status", [
  "ASSIGNED",
  "COMPLETED",
  "REVOKED",
]);
export const recommendation = pgEnum("recommendation", ["ACCEPT", "REJECT"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: varchar("email").notNull().unique(),
  fullName: varchar("full_name").notNull(),
  phone: varchar("phone"),
  image: text("image"),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  globalRole: globalRole("global_role").notNull().default("PARTICIPANT"),
  status: accountStatus("status").notNull().default("ACTIVE"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const authAccounts = pgTable(
  "auth_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    password: text("password"),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("auth_accounts_user_id_idx").on(table.userId),
    unique("auth_accounts_provider_account_unique").on(
      table.providerId,
      table.accountId,
    ),
  ],
);

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("auth_sessions_user_id_idx").on(table.userId)],
);

export const authVerifications = pgTable(
  "auth_verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("auth_verifications_identifier_idx").on(table.identifier)],
);

export const domains = pgTable(
  "domains",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name").notNull(),
    slug: varchar("slug").notNull().unique(),
    description: text("description").notNull(),
    isPublished: boolean("is_published").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("domains_publication_order_idx").on(
      table.isPublished,
      table.createdAt,
      table.id,
    ),
  ],
);

export const problemStatements = pgTable(
  "problem_statements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    domainId: uuid("domain_id")
      .notNull()
      .references(() => domains.id),
    title: varchar("title").notNull(),
    description: text("description").notNull(),
    referenceCode: varchar("reference_code").notNull(),
    isPublished: boolean("is_published").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("problem_statements_publication_order_idx").on(
      table.isPublished,
      table.createdAt,
      table.id,
    ),
    index("problem_statements_domain_publication_order_idx").on(
      table.domainId,
      table.isPublished,
      table.createdAt,
      table.id,
    ),
  ],
);

export const teams = pgTable("teams", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name").notNull(),
  inviteCode: varchar("invite_code").notNull().unique(),
  leaderUserId: uuid("leader_user_id")
    .notNull()
    .references(() => users.id),
  domainId: uuid("domain_id")
    .notNull()
    .references(() => domains.id),
  status: teamStatus("status").notNull().default("ACTIVE"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const teamMembers = pgTable(
  "team_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    teamRole: teamRole("team_role").notNull(),
    joinedAt: timestamp("joined_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [unique("unique_team_user").on(table.teamId, table.userId)],
);

export const submissions = pgTable("submissions", {
  id: uuid("id").primaryKey().defaultRandom(),
  teamId: uuid("team_id")
    .notNull()
    .unique()
    .references(() => teams.id),
  problemStatementId: uuid("problem_statement_id")
    .notNull()
    .references(() => problemStatements.id),
  projectTitle: varchar("project_title").notNull(),
  abstract: text("abstract").notNull(),
  description: text("description").notNull(),
  status: submissionStatus("status").notNull().default("PENDING_SCAN"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const submissionFiles = pgTable(
  "submission_files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id),
    objectKey: varchar("object_key").notNull().unique(),
    objectEtag: varchar("object_etag"),
    originalFilename: varchar("original_filename").notNull(),
    mimeType: varchar("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "bigint" }).notNull(),
    checksumSha256: varchar("checksum_sha256").notNull(),
    scanStatus: scanStatus("scan_status").notNull().default("PENDING_SCAN"),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "submission_files_size_bytes_check",
      sql`${table.sizeBytes} between 1 and 10485760`,
    ),
  ],
);

export const submissionUploads = pgTable(
  "submission_uploads",
  {
    objectKey: varchar("object_key").primaryKey(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id),
    leaderUserId: uuid("leader_user_id")
      .notNull()
      .references(() => users.id),
    problemStatementId: uuid("problem_statement_id")
      .notNull()
      .references(() => problemStatements.id),
    originalFilename: varchar("original_filename").notNull(),
    mimeType: varchar("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    checksumSha256: varchar("checksum_sha256").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
  },
  (table) => [
    index("submission_uploads_unclaimed_expiry_idx")
      .on(table.expiresAt)
      .where(sql`${table.consumedAt} is null`),
    check(
      "submission_uploads_size_bytes_check",
      sql`${table.sizeBytes} between 1 and 10485760`,
    ),
  ],
);

export const fileScanOutbox = pgTable(
  "file_scan_outbox",
  {
    fileId: uuid("file_id")
      .primaryKey()
      .references(() => submissionFiles.id),
    correlationId: varchar("correlation_id").notNull(),
    traceparent: varchar("traceparent"),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
  },
  (table) => [
    index("file_scan_outbox_pending_idx")
      .on(table.nextAttemptAt, table.fileId)
      .where(sql`${table.publishedAt} is null`),
  ],
);

export const evaluatorAssignments = pgTable(
  "evaluator_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id),
    evaluatorUserId: uuid("evaluator_user_id")
      .notNull()
      .references(() => users.id),
    assignedByUserId: uuid("assigned_by_user_id")
      .notNull()
      .references(() => users.id),
    status: assignmentStatus("status").notNull().default("ASSIGNED"),
    assignedAt: timestamp("assigned_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("unique_submission_evaluator").on(
      table.submissionId,
      table.evaluatorUserId,
    ),
  ],
);

export const evaluations = pgTable("evaluations", {
  id: uuid("id").primaryKey().defaultRandom(),
  assignmentId: uuid("assignment_id")
    .notNull()
    .unique()
    .references(() => evaluatorAssignments.id),
  score: decimal("score").notNull(),
  feedback: text("feedback").notNull(),
  recommendation: recommendation("recommendation").notNull(),
  submittedAt: timestamp("submitted_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorUserId: uuid("actor_user_id")
    .notNull()
    .references(() => users.id),
  action: varchar("action").notNull(),
  entityType: varchar("entity_type").notNull(),
  entityId: uuid("entity_id").notNull(),
  metadata: jsonb("metadata")
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  ipAddress: inet("ip_address"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
