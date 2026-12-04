
import {
  setJson,
  methodNotAllowed
} from "../_lib/http.js";

import { clearAdminSession } from "../_lib/admin-auth.js";

export default function handler(req, res) {
  if (req.method !== "POST") {
    return methodNotAllowed(res, ["POST"]);
  }

  clearAdminSession(res);

  return setJson(res, 200, {
    success: true,
    message: "Administrator logged out."
  });
}
