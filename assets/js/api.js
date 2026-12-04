
/*
  SPIN & WIN CASH — FRONTEND API

  If frontend and backend are hosted on the same Vercel domain,
  leave API_BASE empty.

  If backend is hosted separately, enter its URL:
  const API_BASE = "https://your-backend-domain.com";
*/

const API_BASE = "";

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
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      credentials: "include",
      cache: "no-store"
    });
  } catch (error) {
    throw new Error("Unable to connect to the game server. Check your internet connection.");
  }

  const contentType = response.headers.get("content-type") || "";

  let data;

  if (contentType.includes("application/json")) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  if (!response.ok) {
    const message =
      data && typeof data === "object" && data.message
        ? data.message
        : `Server request failed (${response.status})`;

    throw new Error(message);
  }

  return data;
}

const API = {

  // ANONYMOUS GAME SESSION
  // The backend should create or resume an anonymous session
  // and set a secure session cookie.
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

  // PRIZE WHEEL
  spin: () =>
    apiRequest("/api/game/spin", {
      method: "POST",
      body: JSON.stringify({})
    }),

  // COMMUNITY MESSAGES
  messages: () =>
    apiRequest("/api/community/messages?limit=50"),

  sendMessage: (message) =>
    apiRequest("/api/community/messages", {
      method: "POST",
      body: JSON.stringify({ message })
    }),

  // IMAGE AND VOICE UPLOADS
  sendMedia: (file) => {
    if (!(file instanceof File)) {
      return Promise.reject(new Error("Please select a valid file."));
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
        new Error("This image or audio format is not supported.")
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
