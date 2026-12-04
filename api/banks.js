
import {
  setJson,
  methodNotAllowed,
  fail,
  serverError
} from "./_lib/http.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return methodNotAllowed(res, ["GET"]);
  }

  const secret = process.env.PAYSTACK_SECRET_KEY;

  if (!secret) {
    return fail(res, 503, "Bank list service is not configured.");
  }

  try {
    const response = await fetch(
      "https://api.paystack.co/bank?country=nigeria&currency=NGN&perPage=200",
      {
        headers: {
          Authorization: `Bearer ${secret}`,
          Accept: "application/json"
        }
      }
    );

    const result = await response.json();

    if (!response.ok || !result.status || !Array.isArray(result.data)) {
      return fail(res, 502, "Unable to retrieve Nigerian banks.");
    }

    const banks = result.data
      .filter(bank => bank.name && bank.code)
      .map(bank => ({
        name: bank.name,
        code: String(bank.code)
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");

    return setJson(res, 200, {
      success: true,
      banks
    });
  } catch (error) {
    return serverError(res, error);
  }
}
