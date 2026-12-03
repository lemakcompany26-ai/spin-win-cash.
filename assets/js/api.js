
/*
  All requests go to your backend.
  Set API_BASE to your deployed backend URL if it is hosted separately.
  Example: const API_BASE = "https://your-api.example.com";
*/
const API_BASE = "";

async function apiRequest(path, options = {}) {
  const headers = { ...(options.headers || {}) };

  if (options.body && !(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: "include"
  });

  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const message = data && data.message ? data.message : `Request failed (${response.status})`;
    throw new Error(message);
  }

  return data;
}

const API = {
  register: (payload) => apiRequest("/api/auth/register", {
    method: "POST", body: JSON.stringify(payload)
  }),
  login: (payload) => apiRequest("/api/auth/login", {
    method: "POST", body: JSON.stringify(payload)
  }),
  logout: () => apiRequest("/api/auth/logout", { method: "POST" }),
  account: () => apiRequest("/api/account"),
  updateProfile: (payload) => apiRequest("/api/account/profile", {
    method: "PUT", body: JSON.stringify(payload)
  }),
  updateBank: (payload) => apiRequest("/api/account/bank", {
    method: "PUT", body: JSON.stringify(payload)
  }),
  spin: () => apiRequest("/api/game/spin", { method: "POST", body: "{}" }),
  currentQuestion: () => apiRequest("/api/quiz/current"),
  answerQuestion: (payload) => apiRequest("/api/quiz/answer", {
    method: "POST", body: JSON.stringify(payload)
  }),
  messages: () => apiRequest("/api/community/messages?limit=50"),
  sendMessage: (message) => apiRequest("/api/community/messages", {
    method: "POST", body: JSON.stringify({ message })
  }),
  sendMedia: (file) => {
    const form = new FormData();
    form.append("file", file);
    return apiRequest("/api/community/media", { method: "POST", body: form });
  },
  requestWithdrawal: (amount) => apiRequest("/api/withdrawals", {
    method: "POST", body: JSON.stringify({ amount })
  })
};
