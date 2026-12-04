
import {
  setJson,
  methodNotAllowed,
  readJson,
  fail,
  serverError
} from "../_lib/http.js";

import {
  createAdminSession,
  verifyAdminCredentials
} from "../_lib/admin-auth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return methodNotAllowed(res, ["POST"]);
  }

  try {
    const body = readJson(req);

    const email = String(body.email || "").trim();
    const password = String(body.password || "");

    if (!email || !password) {
      return fail(res, 400, "Enter your administrator email and password.");
    }

    if (email.length > 254 || password.length > 200) {
      return fail(res, 400, "Invalid login details.");
    }

    if (!verifyAdminCredentials(email, password)) {
      return fail(res, 401, "Incorrect administrator email or password.");
    }

    createAdminSession(res);

    return setJson(res, 200, {
      success: true,
      message: "Administrator login successful.",
      admin: {
        email: process.env.ADMIN_EMAIL
      }
    });
  } catch (error) {
    return serverError(res, error);
  }
}
