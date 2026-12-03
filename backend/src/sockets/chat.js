
import jwt from "jsonwebtoken";
import { query } from "../db.js";

function readCookie(header, name) {
  const entry = (header || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));

  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : null;
}

export function configureChat(io) {
  io.use(async (socket, next) => {
    try {
      const token = readCookie(
        socket.handshake.headers.cookie,
        "token"
      );

      if (!token) {
        return next(new Error("Authentication required"));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      const result = await query(
        "SELECT id, name FROM users WHERE id = $1",
        [decoded.userId]
      );

      if (!result.rows.length) {
        return next(new Error("User not found"));
      }

      socket.user = result.rows[0];
      next();
    } catch {
      next(new Error("Invalid session"));
    }
  });

  io.on("connection", (socket) => {
    socket.emit("chat:connected", {
      message: "Connected to the community chat."
    });
  });
}
