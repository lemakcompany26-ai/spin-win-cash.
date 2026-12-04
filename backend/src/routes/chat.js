
import { Router } from "express";
import multer from "multer";
import path from "node:path";
import crypto from "node:crypto";
import fs from "node:fs";
import { query } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
const uploadDir = process.env.UPLOAD_DIR || "uploads";

fs.mkdirSync(uploadDir, { recursive: true });

const allowedTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "audio/mpeg",
  "audio/mp4",
  "audio/ogg",
  "audio/webm",
  "audio/wav"
]);

const extensions = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "video/mp4": ".mp4",
  "audio/mpeg": ".mp3",
  "audio/mp4": ".m4a",
  "audio/ogg": ".ogg",
  "audio/webm": ".webm",
  "audio/wav": ".wav"
};

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadDir),
  filename: (_req, file, callback) => {
    callback(null, crypto.randomUUID() + extensions[file.mimetype]);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    callback(null, allowedTypes.has(file.mimetype));
  }
});

router.get("/messages", requireAuth, async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);

    const result = await query(
      `SELECT c.id, c.message, c.media_path, c.media_type,
              c.created_at, u.name AS user_name
       FROM chat_messages c
       LEFT JOIN users u ON u.id = c.user_id
       ORDER BY c.created_at DESC LIMIT $1`,
      [limit]
    );

    res.json({ messages: result.rows.reverse() });
  } catch (error) {
    next(error);
  }
});

router.post("/messages", requireAuth, async (req, res, next) => {
  try {
    const message = String(req.body.message || "").trim();

    if (!message || message.length > 2000) {
      return res.status(400).json({ error: "Message must be 1–2000 characters." });
    }

    const result = await query(
      `INSERT INTO chat_messages (user_id, message)
       VALUES ($1, $2)
       RETURNING id, user_id, message, created_at`,
      [req.user.id, message]
    );

    const item = { ...result.rows[0], user_name: req.user.name };

    req.app.get("io").emit("chat:message", item);
    res.status(201).json({ message: item });
  } catch (error) {
    next(error);
  }
});

router.post("/media", requireAuth, (req, res, next) => {
  upload.single("file")(req, res, async (error) => {
    if (error) {
      return res.status(400).json({ error: "Upload failed or file is too large." });
    }

    if (!req.file || !allowedTypes.has(req.file.mimetype)) {
      return res.status(400).json({ error: "Unsupported file type." });
    }

    try {
      const mediaPath = `/uploads/${path.basename(req.file.filename)}`;
      const result = await query(
        `INSERT INTO chat_messages (user_id, media_path, media_type)
         VALUES ($1, $2, $3)
         RETURNING id, user_id, media_path, media_type, created_at`,
        [req.user.id, mediaPath, req.file.mimetype]
      );

      const item = { ...result.rows[0], user_name: req.user.name };
      req.app.get("io").emit("chat:message", item);

      res.status(201).json({ message: item });
    } catch (dbError) {
      fs.unlink(req.file.path, () => {});
      next(dbError);
    }
  });
});

export default router;
