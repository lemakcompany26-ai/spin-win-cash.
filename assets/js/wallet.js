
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
  $(id).textContent = message;
}

async function initializeSession() {
  await request("/api/session");
}

async function loadBanks() {
  const select = $("bankSelect");

  try {
    const data = await request("/api/banks");

    select.innerHTML = '<option value="">Select your bank</option>';

    data.banks.forEach(bank => {
      const option = document.createElement("option");
      option.value = bank.code;
      option.textContent = bank.name;
      option.dataset.name = bank.name;
      select.appendChild(option);
    });
  } catch (error) {
    select.innerHTML = '<option value="">Bank list unavailable - try again</option>';
    feedback("payoutFeedback", error.message);
  }
}

function updateDepositMethod() {
  const method = $("depositMethod").value;
  $("wemaDetails").hidden = method !== "wema_bank";
  $("paypalDetails").hidden = method !== "paypal";
}

function updatePayoutCountry() {
  const nigeria = $("country").value === "Nigeria";

  $("bankFields").hidden = !nigeria;
  $("paypalFields").hidden = nigeria;

  $("bankSelect").required = nigeria;
  $("accountHolder").required = nigeria;
  $("accountNumber").required = nigeria;
  $("paypalEmail").required = !nigeria;
}

$("depositMethod").addEventListener("change", updateDepositMethod);
$("country").addEventListener("change", updatePayoutCountry);

document.querySelectorAll("[data-copy]").forEach(button => {
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      button.textContent = "Copied";
      setTimeout(() => {
        button.textContent = button.dataset.copy === "0440877006"
          ? "Copy account number"
          : "Copy PayPal email";
      }, 1500);
    } catch {
      alert("Copy is unavailable. Please copy the displayed details manually.");
    }
  });
});

$("depositForm").addEventListener("submit", async event => {
  event.preventDefault();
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

    feedback("depositFeedback", data.message);
    $("depositForm").reset();
    updateDepositMethod();
    await loadHistory();
  } catch (error) {
    feedback("depositFeedback", error.message);
  }
});

$("payoutForm").addEventListener("submit", async event => {
  event.preventDefault();
  feedback("payoutFeedback", "Submitting your payout request...");

  const country = $("country").value;
  const nigeria = country === "Nigeria";
  const selectedBank = $("bankSelect").selectedOptions[0];

  const payload = {
    fullName: $("fullName").value.trim(),
    email: $("email").value.trim(),
    whatsapp: $("whatsapp").value.trim(),
    country,
    payoutMethod: nigeria ? "bank_transfer" : "paypal"
  };

  if (nigeria) {
    payload.bankCode = $("bankSelect").value;
    payload.bankName = selectedBank?.dataset.name || "";
    payload.accountHolder = $("accountHolder").value.trim();
    payload.accountNumber = $("accountNumber").value.trim();
  } else {
    payload.paypalEmail = $("paypalEmail").value.trim();
  }

  try {
    const data = await request("/api/payout/submit", {
      method: "POST",
      body: JSON.stringify(payload)
    });

    feedback(
      "payoutFeedback",
      `${data.message} Request ID: ${data.payout.id}`
    );

    $("payoutForm").reset();
    updatePayoutCountry();
    await loadHistory();
  } catch (error) {
    feedback("payoutFeedback", error.message);
  }
});

function historyCard(title, item, extra = "") {
  return `
    <article class="history-item">
      <h3>${safe(title)}</h3>
      <p>Amount: ${safe(item.currency)} ${safe(item.amount)}</p>
      <p class="status">Status: ${safe(item.status)}</p>
      <p>Submitted: ${safe(new Date(item.created_at).toLocaleString())}</p>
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

    data.deposits.forEach(item => {
      items.push(historyCard(
        `Deposit - ${item.payment_method}`,
        item
      ));
    });

    data.payouts.forEach(item => {
      const reference = item.transfer_reference
        ? `<p>Transfer reference: ${safe(item.transfer_reference)}</p>`
        : "";

      items.push(historyCard(
        `Payout - ${item.payout_method}`,
        item,
        reference
      ));
    });

    $("history").innerHTML = items.length
      ? items.join("")
      : '<p class="muted">You have no payment requests yet.</p>';

    $("userMessages").innerHTML = data.messages.length
      ? data.messages.map(message => `
          <article class="history-item">
            <h3>${safe(message.subject)}</h3>
            <p>${safe(message.message)}</p>
            <p class="status">${safe(message.status)}</p>
            <p>${safe(new Date(message.created_at).toLocaleString())}</p>
          </article>
        `).join("")
      : '<p class="muted">No administrator messages yet.</p>';
  } catch (error) {
    $("history").textContent = error.message;
  }
}

$("refreshStatus").addEventListener("click", loadHistory);

async function start() {
  updateDepositMethod();
  updatePayoutCountry();

  try {
    await initializeSession();
    await Promise.all([loadBanks(), loadHistory()]);
  } catch (error) {
    feedback("payoutFeedback", error.message);
    feedback("depositFeedback", "Could not initialize your session. Refresh the page.");
  }
}

start();
