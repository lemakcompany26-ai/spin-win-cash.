
/*
  SPIN & WIN CASH
  FRONTEND API CONNECTION

  Frontend: Vercel
  Backend: Render
  Database: Neon PostgreSQL

  Replace the URL below with your actual Render service URL.
*/

const API_BASE = "https://spin-win-cash-api.onrender.com";

async function apiRequest(path, options = {}) {
  const headers = {
    Accept: "application/json",
    ...(options.headers || {})
  };

  const isFormData =
    typeof FormData !== "undefined" &&
    options.body instanceof FormData;

  if (options.body && !isFormData) {
    headers["Content-Type"] = "application/json";
  }

  let response;

  try {
    response = await fetch(
      `${API_BASE.replace(/\/$/, "")}${path.startsWith("/") ? path : "/" + path}`,
      {
        ...options,
        headers,
        credentials: "include",
        cache: "no-store"
      }
    );
  } catch {
    throw new Error(
      "Unable to connect to the game server. Please try again."
    );
  }

  const contentType = response.headers.get("content-type") || "";

  let data;

  if (contentType.includes("application/json")) {
    data = await response.json();
  } else {
    const text = await response.text();
    data = { message: text };
  }

  if (!response.ok || data.success === false) {
    throw new Error(
      data.message ||
      data.error ||
      `Server request failed (${response.status})`
    );
  }

  return data;
}

const API = {

  // SESSION
  session: () =>
    apiRequest("/api/session"),

  // QUIZ
  currentQuestion: () =>
    apiRequest("/api/quiz/current"),

  answerQuestion: (payload) =>
    apiRequest("/api/quiz/answer", {
      method: "POST",
      body: JSON.stringify({
        questionId: payload.questionId,
        optionId: payload.optionId
      })
    }),

  // SPIN
  spin: () =>
    apiRequest("/api/game/spin", {
      method: "POST",
      body: JSON.stringify({})
    }),

  // COMMUNITY
  messages: () =>
    apiRequest("/api/community/messages?limit=50"),

  sendMessage: (message) =>
    apiRequest("/api/community/messages", {
      method: "POST",
      body: JSON.stringify({ message })
    }),

  // COMMUNITY MEDIA
  sendMedia: (file) => {
    if (!(file instanceof File)) {
      return Promise.reject(
        new Error("Please select a valid file.")
      );
    }

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "audio/webm",
      "audio/ogg",
      "audio/mp4",
      "audio/mpeg"
    ];

    if (!allowedTypes.includes(file.type)) {
      return Promise.reject(
        new Error("Unsupported image or audio format.")
      );
    }

    if (file.size > 5 * 1024 * 1024) {
      return Promise.reject(
        new Error("File size must not exceed 5 MB.")
      );
    }

    const form = new FormData();
    form.append("file", file);

    return apiRequest("/api/community/media", {
      method: "POST",
      body: form
    });
  }

};
