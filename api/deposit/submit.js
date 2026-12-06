
import { sql } from "../_lib/db.js";
import {
  setJson,
  methodNotAllowed,
  fail,
  serverError
} from "../_lib/http.js";
import { requireSession } from "../_lib/session.js";

import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import { Readable } from "node:stream";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "application/pdf"
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1
  },
  fileFilter(req, file, callback) {
    if (!ALLOWED_TYPES.includes(file.mimetype)) {
      return callback(
        new Error("Only JPG, PNG and PDF receipts are allowed.")
      );
    }

    callback(null, true);
  }
});

function configureCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Cloudinary environment variables are missing.");
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true
  });
}

function uploadReceipt(file) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "cash-win/payment-receipts",
        resource_type: "auto",
        allowed_formats: ["jpg", "jpeg", "png", "pdf"],
        type: "authenticated",
        access_mode: "authenticated"
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );

    Readable.from(file.buffer).pipe(stream);
  });
}

async function deleteReceipt(publicId, resourceType) {
  try {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      type: "authenticated",
      invalidate: true
    });
  } catch (error) {
    console.error("Receipt cleanup failed:", error);
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return methodNotAllowed(res, ["POST"]);
  }

  upload.single("receipt")(req, res, async (uploadError) => {
    if (uploadError) {
      const message =
        uploadError.code === "LIMIT_FILE_SIZE"
          ? "Receipt must not exceed 5 MB."
          : uploadError.message;

      return fail(res, 400, message);
    }

    let uploadedReceipt = null;

    try {
      const session = await requireSession(req);

      if (!session) {
        return fail(res, 401, "Please refresh your session.");
      }

      const body = req.body || {};

      const method = String(body.paymentMethod || "");
      const payerName = String(body.payerName || "").trim();
      const reference = String(body.paymentReference || "").trim();
      const dateValue = String(body.transferDate || "").trim();

      if (!["wema_bank", "paypal"].includes(method)) {
        return fail(res, 400, "Choose a supported payment method.");
      }

      if (payerName.length < 2 || payerName.length > 120) {
        return fail(res, 400, "Enter the payer's full name.");
      }

      if (reference.length < 4 || reference.length > 150) {
        return fail(res, 400, "Enter a valid payment reference.");
      }

      if (!req.file) {
        return fail(res, 400, "Please upload your payment receipt.");
      }

      if (!ALLOWED_TYPES.includes(req.file.mimetype)) {
        return fail(res, 400, "Upload a JPG, PNG or PDF receipt.");
      }

      let amount;
      let currency;

      if (method === "wema_bank") {
        amount = 1000;
        currency = "NGN";
      } else {
        amount = 5;
        currency = "USD";
      }

      let transferDate = null;

      if (dateValue) {
        const parsed = new Date(dateValue);

        if (Number.isNaN(parsed.getTime())) {
          return fail(res, 400, "Invalid payment date.");
        }

        transferDate = parsed.toISOString();
      }

      const db = sql();

      const spins = await db`
        SELECT id, prize_amount, result_status, manual_skip_status
        FROM game_spins
        WHERE session_id = ${session.id}
        LIMIT 1
      `;

      if (!spins.length || Number(spins[0].prize_amount) <= 0) {
        return fail(res, 403, "A winning spin is required for quiz skip.");
      }

      const spin = spins[0];

      if (spin.result_status !== "pending_verification") {
        return fail(
          res,
          409,
          "This spin is not eligible for a quiz-skip payment."
        );
      }

      if (!["not_requested", "rejected"].includes(spin.manual_skip_status)) {
        return fail(res, 409, "A quiz-skip request already exists.");
      }

      const existing = await db`
        SELECT id
        FROM manual_deposit_requests
        WHERE spin_id = ${spin.id}
        LIMIT 1
      `;

      if (existing.length) {
        return fail(
          res,
          409,
          "A payment request already exists for this spin."
        );
      }

      configureCloudinary();

      uploadedReceipt = await uploadReceipt(req.file);

      const rows = await db`
        WITH inserted AS (
          INSERT INTO manual_deposit_requests (
            session_id,
            spin_id,
            payment_method,
            amount,
            currency,
            depositor_name,
            transfer_reference,
            transfer_date,
            status,
            receipt_url,
            receipt_public_id,
            receipt_filename,
            receipt_mime_type,
            receipt_bytes,
            receipt_uploaded_at
          )
          SELECT
            ${session.id},
            ${spin.id},
            ${method},
            ${amount},
            ${currency},
            ${payerName},
            ${reference},
            ${transferDate},
            'pending_review',
            ${uploadedReceipt.secure_url},
            ${uploadedReceipt.public_id},
            ${req.file.originalname},
            ${req.file.mimetype},
            ${req.file.size},
            NOW()
          WHERE EXISTS (
            SELECT 1
            FROM game_spins
            WHERE id = ${spin.id}
              AND session_id = ${session.id}
              AND result_status = 'pending_verification'
              AND manual_skip_status IN ('not_requested', 'rejected')
          )
          AND NOT EXISTS (
            SELECT 1
            FROM manual_deposit_requests
            WHERE spin_id = ${spin.id}
          )
          RETURNING
            id,
            spin_id,
            amount,
            currency,
            status,
            receipt_filename,
            receipt_mime_type,
            receipt_uploaded_at,
            created_at
        ),
        updated_spin AS (
          UPDATE game_spins
          SET manual_skip_status = 'pending_review'
          FROM inserted
          WHERE game_spins.id = inserted.spin_id
          RETURNING game_spins.id
        )
        SELECT inserted.*
        FROM inserted
        INNER JOIN updated_spin
          ON updated_spin.id = inserted.spin_id
      `;

      if (!rows.length) {
        await deleteReceipt(
          uploadedReceipt.public_id,
          uploadedReceipt.resource_type
        );

        uploadedReceipt = null;

        return fail(
          res,
          409,
          "Your spin is no longer eligible for this payment request."
        );
      }

      return setJson(res, 201, {
        success: true,
        message: "Receipt submitted successfully. Your payment is awaiting administrator review.",
        deposit: rows[0]
      });

    } catch (error) {
      if (uploadedReceipt?.public_id) {
        await deleteReceipt(
          uploadedReceipt.public_id,
          uploadedReceipt.resource_type
        );
      }

      if (error.message?.includes("Cloudinary environment variables")) {
        return fail(res, 503, "Receipt upload service is not configured.");
      }

      console.error("Deposit submission error:", error);
      return serverError(res, error);
    }
  });
}
