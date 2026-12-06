
import { v2 as cloudinary } from "cloudinary";
import { sql } from "../_lib/db.js";
import {
  methodNotAllowed
} from "../_lib/http.js";
import { requireAdmin } from "../_lib/admin-session.js";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const ALLOWED_EXTENSIONS = ["jpg", "jpeg", "png", "pdf"];

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return methodNotAllowed(res, ["GET"]);
  }

  try {
    const admin = await requireAdmin(req);

    if (!admin) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication required."
      });
    }

    const depositId = String(req.query?.id || "").trim();

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        depositId
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid deposit ID is required."
      });
    }

    if (
      !process.env.CLOUDINARY_CLOUD_NAME ||
      !process.env.CLOUDINARY_API_KEY ||
      !process.env.CLOUDINARY_API_SECRET
    ) {
      return res.status(500).json({
        success: false,
        message: "Receipt storage is not configured."
      });
    }

    const rows = await sql`
      SELECT
        id,
        receipt_public_id,
        receipt_resource_type,
        receipt_filename,
        receipt_mime_type,
        status
      FROM manual_deposit_requests
      WHERE id = ${depositId}
      LIMIT 1
    `;

    const deposit = rows[0];

    if (
      !deposit ||
      !deposit.receipt_public_id ||
      !deposit.receipt_resource_type
    ) {
      return res.status(404).json({
        success: false,
        message: "Receipt not found."
      });
    }

    const filename = String(deposit.receipt_filename || "");
    const extension = filename.split(".").pop().toLowerCase();

    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      return res.status(400).json({
        success: false,
        message: "Unsupported receipt file format."
      });
    }

    if (!["image", "raw"].includes(deposit.receipt_resource_type)) {
      return res.status(400).json({
        success: false,
        message: "Invalid receipt resource type."
      });
    }

    const format = extension === "jpeg" ? "jpg" : extension;

    const expiresAt = Math.floor(Date.now() / 1000) + 300;

    const signedUrl = cloudinary.utils.private_download_url(
      deposit.receipt_public_id,
      format,
      {
        resource_type: deposit.receipt_resource_type,
        type: "authenticated",
        expires_at: expiresAt
      }
    );

    return res.status(200).json({
      success: true,
      receipt: {
        url: signedUrl,
        filename: deposit.receipt_filename,
        mimeType: deposit.receipt_mime_type,
        status: deposit.status,
        expiresAt
      }
    });

  } catch (error) {
    console.error("Admin receipt view error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to generate secure receipt link."
    });
  }
}
