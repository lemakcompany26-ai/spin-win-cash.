
import {
  setJson,
  methodNotAllowed,
  serverError
} from "./_lib/http.js";

import { getOrCreateSession } from "./_lib/session.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return methodNotAllowed(res, ["GET"]);
  }

  try {
    const session = await getOrCreateSession(req, res);

    return setJson(res, 200, {
      success: true,
      session: {
        id: session.id,
        spinCount: session.spin_count
      }
    });
  } catch (error) {
    console.error("SESSION API ERROR:", error);
    return serverError(res, error);
  }
}
