import { sql } from "drizzle-orm";
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

const createdAt = () =>
  text("created_at")
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`);

// One row per person the Gateway has signed in, keyed by the Gateway's user id.
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  createdAt: createdAt(),
});

export const campaigns = sqliteTable(
  "campaigns",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    source: text("source", { enum: ["rewards", "direct", "own"] }).notNull(),
    payoutModel: text("payout_model", { enum: ["cpm", "flat"] }).notNull(),
    rate: real("rate").notNull(),
    budget: real("budget").notNull(),
    deadline: text("deadline"),
    brief: text("brief"),
    status: text("status", { enum: ["active", "ended"] })
      .notNull()
      .default("active"),
    createdAt: createdAt(),
  },
  (t) => [index("campaigns_user").on(t.userId)],
);

export const projects = sqliteTable(
  "projects",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    title: text("title").notNull(),
    brief: text("brief"),
    campaignId: text("campaign_id"),
    sourceName: text("source_name").notNull(),
    sourceType: text("source_type").notNull(),
    sourceSize: integer("source_size").notNull(),
    // R2 multipart upload in progress; null once the file is complete.
    uploadId: text("upload_id"),
    sourceReady: integer("source_ready", { mode: "boolean" })
      .notNull()
      .default(false),
    durationSec: real("duration_sec"),
    audioChunks: integer("audio_chunks").notNull().default(0),
    transcribedChunks: integer("transcribed_chunks").notNull().default(0),
    status: text("status", {
      enum: ["uploaded", "processing", "ready", "failed"],
    })
      .notNull()
      .default("uploaded"),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [index("projects_user").on(t.userId, t.createdAt)],
);

export const clips = sqliteTable(
  "clips",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id").notNull(),
    userId: text("user_id").notNull(),
    startSec: real("start_sec").notNull(),
    endSec: real("end_sec").notNull(),
    headline: text("headline").notNull(),
    reason: text("reason").notNull(),
    // [{ t, s, e }]: text, start and end seconds.
    words: text("words").notNull(),
    hook: integer("hook").notNull(),
    retention: integer("retention").notNull(),
    story: integer("story").notNull(),
    shareability: integer("shareability").notNull(),
    virality: integer("virality").notNull(),
    decision: text("decision", { enum: ["none", "approved", "discarded"] })
      .notNull()
      .default("none"),
    edited: integer("edited", { mode: "boolean" }).notNull().default(false),
    captionStyle: text("caption_style").notNull().default("bold"),
    highlightCurrent: integer("highlight_current", { mode: "boolean" })
      .notNull()
      .default(true),
    dimPrevious: integer("dim_previous", { mode: "boolean" })
      .notNull()
      .default(false),
    framing: text("framing", { enum: ["face", "blur", "letterbox"] })
      .notNull()
      .default("blur"),
    // [{ t, x }]: seconds and the face's horizontal centre, 0 to 1.
    faceTrack: text("face_track"),
    exportKey: text("export_key"),
    exportType: text("export_type"),
    exportedAt: text("exported_at"),
    createdAt: createdAt(),
  },
  (t) => [index("clips_project").on(t.projectId)],
);

export const posts = sqliteTable(
  "posts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    clipId: text("clip_id"),
    campaignId: text("campaign_id"),
    platform: text("platform", {
      enum: ["tiktok", "instagram", "youtube", "other"],
    }).notNull(),
    url: text("url").notNull(),
    postedOn: text("posted_on").notNull(),
    views: integer("views").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("posts_user").on(t.userId, t.postedOn)],
);

export const payouts = sqliteTable(
  "payouts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    campaignId: text("campaign_id").notNull(),
    amount: real("amount").notNull(),
    paidOn: text("paid_on").notNull(),
    state: text("state", { enum: ["pending", "approved", "paid"] })
      .notNull()
      .default("pending"),
    createdAt: createdAt(),
  },
  (t) => [index("payouts_user").on(t.userId)],
);
