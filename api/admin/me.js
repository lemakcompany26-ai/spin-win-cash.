
import {
  setJson,
  methodNotAllowed,
  fail
} from "../_lib/http.js";

import { requireAdmin } from "../_lib/admin-auth.js";

export default function handler(req, res) {
  if (req.method !== "GET") {
    return methodNotAllowed(res, ["GET"]);
  }

  if (!requireAdmin(req)) {
    return fail(res, 401, "Administrator login required.");
  }

  return setJson(res, 200, {
    success: true,
    admin: {
      email: process.env.ADMIN_EMAIL
    }
  });
}
