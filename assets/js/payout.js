
const $ = id => document.getElementById(id);

async function request(url, options = {}) {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || data.message || "Request failed.");
  }

  return data;
}

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}

function feedback(id, message) {
  const element = $(id);
  if (element) element.textContent = message;
}

function setRequired(ids, required) {
  ids.forEach(id => {
    const element = $(id);
    if (element) element.required = required;
  });
}

async function initializeSession() {
  return request("/api/session");
}

/* BANK LIST */

async function loadBanks() {
  const select = $("bankSelect");
  if (!select) return;

  try {
    const data = await request("/api/banks");

    if (!Array.isArray(data.banks) || !data.banks.length) {
      throw new Error("No banks are currently available.");
    }

    select.innerHTML = '<option value="">Select your bank</option>';

    data.banks.forEach(bank => {
      const option = document.createElement("option");
      option.value = bank.code;
      option.textContent = bank.name;
      option.dataset.name = bank.name;
      select.appendChild(option);
    });
  } catch (error) {
    select.innerHTML =
      '<option value="">Bank list unavailable - try again</option>';
    feedback("payoutFeedback", error.message);
  }
}

/* QUIZ SKIP PAYMENT */

function updateDepositMethod() {
  const method = $("depositMethod").value;

  $("wemaDetails").hidden = method !== "wema_bank";
  $("paypalDetails").hidden = method !== "paypal";
}

/* PAYOUT DESTINATION */

function updatePayoutMethod() {
  const method = $("payoutMethod").value;

  $("bankFields").hidden = method !== "bank_transfer";
  $("paypalFields").hidden = method !== "paypal";
  $("cryptoFields").hidden = method !== "crypto";
  $("otherFields").hidden = method !== "other";

  setRequired(
    ["bankSelect", "accountHolder", "accountNumber"],
    method === "bank_transfer"
  );

  setRequired(
    ["paypalEmail"],
    method === "paypal"
  );

  setRequired(
    ["bitcoinAddress"],
    method === "crypto"
  );

  setRequired(
    ["otherDestination", "otherDetails"],
    method === "other"
  );
}

/* COPY PAYMENT DETAILS */

document.querySelectorAll("[data-copy]").forEach(button => {
  button.addEventListener("click", async () => {
    const originalText = button.textContent;

    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      button.textContent = "Copied";

      setTimeout(() => {
        button.textContent = originalText;
      }, 1500);
    } catch {
      alert("Copy is unavailable. Please copy the displayed details manually.");
    }
  });
});

/* DEPOSIT SUBMISSION */

$("depositMethod").addEventListener("change", updateDepositMethod);

$("depositForm").addEventListener("submit", async event => {
  event.preventDefault();

  const submitButton = $("depositForm").querySelector(
    'button[type="submit"]'
  );

  submitButton.disabled = true;
  feedback("depositFeedback", "Submitting payment reference...");

  try {
    const data = await request("/api/deposit/submit", {
      method: "POST",
      body: JSON.stringify({
        paymentMethod: $("depositMethod").value,
        payerName: $("payerName").value.trim(),
        paymentReference: $("paymentReference").value.trim(),
        transferDate: $("transferDate").value
      })
    });

    feedback("depositFeedback", data.message || "Payment submitted.");

    $("depositForm").reset();
    updateDepositMethod();

    await loadHistory();
  } catch (error) {
    feedback("depositFeedback", error.message);
  } finally {
    submitButton.disabled = false;
  }
});

/* PAYOUT SUBMISSION */

$("payoutMethod").addEventListener("change", updatePayoutMethod);

$("payoutForm").addEventListener("submit", async event => {
  event.preventDefault();

  const submitButton = $("payoutForm").querySelector(
    'button[type="submit"]'
  );

  submitButton.disabled = true;
  feedback("payoutFeedback", "Submitting your payout request...");

  const method = $("payoutMethod").value;

  const payload = {
    fullName: $("fullName").value.trim(),
    email: $("email").value.trim(),
    whatsapp: $("whatsapp").value.trim(),
    payoutMethod: method
  };

  if (method === "bank_transfer") {
    const selectedBank = $("bankSelect").selectedOptions[0];

    payload.bankCode = $("bankSelect").value;
    payload.bankName = selectedBank?.dataset.name || "";
    payload.accountHolder = $("accountHolder").value.trim();
    payload.accountNumber = $("accountNumber").value.trim();
  }

  if (method === "paypal") {
    payload.paypalEmail = $("paypalEmail").value.trim();
  }

  if (method === "crypto") {
    payload.bitcoinAddress = $("bitcoinAddress").value.trim();
    payload.cryptoNetwork = $("cryptoNetwork").value;
  }

  if (method === "other") {
    payload.otherDestination = $("otherDestination").value.trim();
    payload.otherDetails = $("otherDetails").value.trim();
  }

  try {
    const data = await request("/api/payout/submit", {
      method: "POST",
      body: JSON.stringify(payload)
    });

    const requestId = data.payout?.id || data.claimId || "";

    feedback(
      "payoutFeedback",
      `${data.message || "Payout request submitted."} Request ID: ${requestId}`
    );

    $("payoutForm").reset();
    updatePayoutMethod();

    await loadHistory();
  } catch (error) {
    feedback("payoutFeedback", error.message);
  } finally {
    submitButton.disabled = false;
  }
});

/* HISTORY DISPLAY */

function historyCard(title, item, extra = "") {
  return `
    <article class="history-item">
      <h3>${safe(title)}</h3>
      <p>Amount: ${safe(item.currency)} ${safe(item.amount)}</p>
      <p class="status">Status: ${safe(item.status)}</p>
      <p>Submitted: ${safe(
        item.created_at
          ? new Date(item.created_at).toLocaleString()
          : "Not available"
      )}</p>
      ${item.admin_notes
        ? `<p>Admin note: ${safe(item.admin_notes)}</p>`
        : ""}
      ${extra}
    </article>
  `;
}

async function loadHistory() {
  try {
    const data = await request("/api/account/status");
    const items = [];

    (data.deposits || []).forEach(item => {
      items.push(
        historyCard(`Deposit - ${item.payment_method}`, item)
      );
    });

    (data.payouts || []).forEach(item => {
      const reference = item.transfer_reference
        ? `<p>Transfer reference: ${safe(item.transfer_reference)}</p>`
        : "";

      items.push(
        historyCard(`Payout - ${item.payout_method}`, item, reference)
      );
    });

    $("history").innerHTML = items.length
      ? items.join("")
      : '<p class="muted">You have no payment requests yet.</p>';

    const messages = data.messages || [];

    $("userMessages").innerHTML = messages.length
      ? messages.map(message => `
          <article class="history-item">
            <h3>${safe(message.subject)}</h3>
            <p>${safe(message.message)}</p>
            <p class="status">${safe(message.status)}</p>
            <p>${safe(
              new Date(message.created_at).toLocaleString()
            )}</p>
          </article>
        `).join("")
      : '<p class="muted">No administrator messages yet.</p>';

  } catch (error) {
    $("history").textContent = error.message;
  }
}

/* REFRESH */

$("refreshStatus").addEventListener("click", loadHistory);

/* PAGE INITIALIZATION */

async function start() {
  updateDepositMethod();
  updatePayoutMethod();

  try {
    await initializeSession();

    await Promise.all([
      loadBanks(),
      loadHistory()
    ]);
  } catch (error) {
    feedback("payoutFeedback", error.message);
    feedback(
      "depositFeedback",
      "Could not initialize your session. Refresh the page."
    );
  }
}

start();
