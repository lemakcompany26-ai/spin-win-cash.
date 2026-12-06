
import {
  setJson,
  methodNotAllowed,
  readJson,
  fail,
  serverError
} from "../_lib/http.js";

import { sql } from "../_lib/db.js";
import { requireSession } from "../_lib/session.js";

const COUNTRIES = {
  NG: {
    name: "Nigeria",
    currency: "NGN",
    symbol: "₦"
  },
  US: {
    name: "United States",
    currency: "USD",
    symbol: "$"
  },
  GB: {
    name: "United Kingdom",
    currency: "GBP",
    symbol: "£"
  },
  CA: {
    name: "Canada",
    currency: "CAD",
    symbol: "C$"
  },
  GH: {
    name: "Ghana",
    currency: "GHS",
    symbol: "GH₵"
  },
  ZA: {
    name: "South Africa",
    currency: "ZAR",
    symbol: "R"
  },
  KE: {
    name: "Kenya",
    currency: "KES",
    symbol: "KSh"
  },
  IN: {
    name: "India",
    currency: "INR",
    symbol: "₹"
  },
  AU: {
    name: "Australia",
    currency: "AUD",
    symbol: "A$"
  }
};

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return methodNotAllowed(res, ["POST"]);
  }

  try {
    const session = await requireSession(req);

    if (!session) {
      return fail(res, 401, "Please refresh your session.");
    }

    const body = readJson(req);
    const countryCode = String(body.countryCode || "")
      .trim()
      .toUpperCase();

    const country = COUNTRIES[countryCode];

    if (!country) {
      return fail(
        res,
        400,
        "Please select a supported country."
      );
    }

    const db = sql();

    const rows = await db`
      UPDATE game_sessions
      SET
        country_code = ${countryCode},
        country_name = ${country.name},
        currency = ${country.currency},
        currency_symbol = ${country.symbol}
      WHERE id = ${session.id}
        AND NOT EXISTS (
          SELECT 1
          FROM game_spins
          WHERE game_spins.session_id = game_sessions.id
        )
      RETURNING
        id,
        country_code,
        country_name,
        currency,
        currency_symbol
    `;

    if (!rows.length) {
      const existing = await db`
        SELECT id
        FROM game_spins
        WHERE session_id = ${session.id}
        LIMIT 1
      `;

      if (existing.length) {
        return fail(
          res,
          409,
          "Your country cannot be changed after spinning the wheel."
        );
      }

      return fail(
        res,
        404,
        "Game session not found. Please refresh the page."
      );
    }

    return setJson(res, 200, {
      success: true,
      message: "Country selected successfully.",
      country: {
        code: rows[0].country_code,
        name: rows[0].country_name,
        currency: rows[0].currency,
        symbol: rows[0].currency_symbol
      }
    });

  } catch (error) {
    return serverError(res, error);
  }
}
