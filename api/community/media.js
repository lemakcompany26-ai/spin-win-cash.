
import multer from "multer";
import { v2 as cloudinary } from "cloudinary";

import { sql } from "../_lib/db.js";
import { getOrCreateSession } from "../_lib/session.js";
import {
  setJson,
  methodNotAllowed,
  serverError
} from "../_lib/http.js";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024,
    files: 1
  },
  fileFilter(req, file, callback) {
    const allowed =
      file.mimetype.startsWith("image/") ||
      file.mimetype.startsWith("audio/") ||
      file.mimetype.startsWith("video/");

    if (!allowed) {
      return callback(
        new Error("Only image, audio and video files are allowed.")
      );
    }

    callback(null, true);
  }
});

function receiveFile(req, res) {
  return new Promise((resolve, reject) => {
    upload.single("file")(req, res, error => {
      if (error) reject(error);
      else resolve();
    });
  });
}

function uploadToCloudinary(file) {
  return new Promise((resolve, reject) => {
    const resourceType = file.mimetype.startsWith("image/")
      ? "image"
      : file.mimetype.startsWith("video/")
        ? "video"
        : "raw";

    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "spin-win-cash/community",
        resource_type: resourceType
      },
      (error, result) => {
        if (error) reject(error);
        else resolve({ ...result, resourceType });
      }
    );

    stream.end(file.buffer);
  });
}

export default async function handler(req, res) {
  try {
    if (req.method === "GET") {
      const db = sql();

      const rows = await db`
        SELECT
          id,
          display_name,
          media_url,
          resource_type,
          mime_type,
          file_size,
          created_at
        FROM community_attachments
        ORDER BY created_at DESC
        LIMIT 50
      `;

      return setJson(res, 200, {
        success: true,
        attachments: rows
      });
    }

    if (req.method !== "POST") {
      return methodNotAllowed(res, ["GET", "POST"]);
    }

    if (
      !process.env.CLOUDINARY_CLOUD_NAME ||
      !process.env.CLOUDINARY_API_KEY ||
      !process.env.CLOUDINARY_API_SECRET
    ) {
      return setJson(res, 503, {
        success: false,
        error: "Media storage is not configured."
      });
    }

    const session = await getOrCreateSession(req, res);

    await receiveFile(req, res);

    if (!req.file) {
      return setJson(res, 400, {
        success: false,
        error: "Choose an image, voice note or video first."
      });
    }

    const displayName = String(
      req.body?.displayName || "Guest"
    ).trim().slice(0, 40) || "Guest";

    const result = await uploadToCloudinary(req.file);

    const db = sql();

    const rows = await db`
      INSERT INTO community_attachments (
        session_key,
        display_name,
        media_url,
        cloudinary_public_id,
        resource_type,
        mime_type,
        file_size
      )
      VALUES (
        ${String(session.id)},
        ${displayName},
        ${result.secure_url},
        ${result.public_id},
        ${result.resourceType},
        ${req.file.mimetype},
        ${req.file.size}
      )
      RETURNING
        id,
        display_name,
        media_url,
        resource_type,
        mime_type,
        file_size,
        created_at
    `;

    return setJson(res, 201, {
      success: true,
      message: "Media uploaded successfully.",
      attachment: rows[0]
    });

  } catch (error) {
    console.error("Community media error:", error);

    return setJson(res, 400, {
      success: false,
      error: error.message || "Media upload failed."
    });
  }
}
