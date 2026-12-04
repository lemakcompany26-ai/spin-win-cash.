export function setJson(res, status, data) {
  res.status(status).setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(data));
}

export function methodNotAllowed(res, allowed = []) {
  res.setHeader("Allow", allowed.join(", "));
  return setJson(res, 405, {
    success: false,
    error: "Method not allowed."
  });
}

export function readJson(req) {
  if (req.body && typeof req.body === "object") {
    return req.body;
  }

  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }

  return {};
}

export function fail(res, status, message) {
  return setJson(res, status, {
    success: false,
    error: message
  });
}

export function requireMethod(req, res, method) {
  if (req.method !== method) {
    methodNotAllowed(res, [method]);
    return false;
  }

  return true;
}

export function serverError(res, error) {
  console.error("API error:", error);

  return fail(
    res,
    500,
    "A server error occurred. Please try again later."
  );
      }
