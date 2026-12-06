
const $ = id => document.getElementById(id);

const MAX_RECEIPT_SIZE = 5 * 1024 * 1024;

const ALLOWED_RECEIPT_TYPES = [
  "image/jpeg",
  "image/png",
  "application/pdf"
];

let receiptPreviewUrl = null;

/* REQUEST HELPER */

async function request(url, options = {}) {
  const headers = { ...(options.headers || {}) };

  // FormData must set its own multipart Content-Type boundary.
  if (!(options.body instanceof FormData) && options.body !== undefined) {
    headers["Content-Type"] =
      headers["Content-Type"] || "application/json";
  }

  const response = await fetch(url, {
    credentials: "same-origin",
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || data.message || "Request failed.");
  }

  return data;
}

/* SAFE TEXT */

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

/* SESSION */

async function initializeSession() {
  const data = await request("/api/session");
  const session = data.session || {};

  if ($("selectedCountry")) {
    $("selectedCountry").textContent =
      session.countryName || "Not selected";
  }

  if ($("selectedCurrency")) {
    $("selectedCurrency").textContent =
      session.currency
        ? `${session.currencySymbol || ""} ${session.currency}`
        : "Not selected";
  }

  return data;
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

/* QUIZ SKIP PAYMENT METHOD */

function updateDepositMethod() {
  const method = $("depositMethod");

  if (!method) return;

  $("wemaDetails").hidden = method.value !== "wema_bank";
  $("paypalDetails").hidden = method.value !== "paypal";
}

/* PAYOUT DESTINATION */

function updatePayoutMethod() {
  const select = $("payoutMethod");
  if (!select) return;

  const method = select.value;

  $("bankFields").hidden = method !== "bank_transfer";
  $("paypalFields").hidden = method !== "paypal";
  $("cryptoFields").hidden = method !== "crypto";
  $("otherFields").hidden = method !== "other";

  setRequired(
    ["bankSelect", "accountHolder", "accountNumber"],
    method === "bank_transfer"
  );

  setRequired(["paypalEmail"], method === "paypal");

  setRequired(["bitcoinAddress"], method === "crypto");

  setRequired(
    ["otherDestination", "otherDetails"],
    method === "other"
  );
}

/* RECEIPT UPLOAD CONTROL */

function createReceiptControl() {
  const form = $("depositForm");

  if (!form || $("receiptFile")) return;

  const wrapper = document.createElement("div");
  wrapper.id = "receiptUploadWrapper";
  wrapper.className = "form-group";

  const label = document.createElement("label");
  label.htmlFor = "receiptFile";
  label.textContent = "Upload payment receipt (required)";

  const input = document.createElement("input");
  input.type = "file";
  input.id = "receiptFile";
  input.name = "receipt";
  input.accept = ".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf";
  input.required = true;

  const help = document.createElement("small");
  help.textContent = "Accepted: JPG, PNG or PDF. Maximum size: 5 MB.";

  const preview = document.createElement("div");
  preview.id = "receiptPreview";
  preview.style.marginTop = "10px";

  wrapper.append(label, input, help, preview);

  const submitButton = form.querySelector('button[type="submit"]');

  if (submitButton) {
    form.insertBefore(wrapper, submitButton);
  } else {
    form.appendChild(wrapper);
  }

  input.addEventListener("change", handleReceiptSelection);
}

function clearReceiptPreview() {
  if (receiptPreviewUrl) {
    URL.revokeObjectURL(receiptPreviewUrl);
    receiptPreviewUrl = null;
  }

  const preview = $("receiptPreview");

  if (preview) {
    preview.replaceChildren();
  }
}

function handleReceiptSelection() {
  const input = $("receiptFile");
  const preview = $("receiptPreview");

  if (!input || !preview) return;

  clearReceiptPreview();

  const file = input.files?.[0];

  if (!file) return;

  if (!ALLOWED_RECEIPT_TYPES.includes(file.type)) {
    input.value = "";
    feedback(
      "depositFeedback",
      "Invalid receipt format. Choose JPG, PNG or PDF."
    );
    return;
  }

  if (file.size > MAX_RECEIPT_SIZE) {
    input.value = "";
    feedback(
      "depositFeedback",
      "Receipt is too large. Maximum allowed size is 5 MB."
    );
    return;
  }

  const fileInfo = document.createElement("p");
  fileInfo.textContent =
    `Selected: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`;

  preview.appendChild(fileInfo);

  if (file.type.startsWith("image/")) {
    receiptPreviewUrl = URL.createObjectURL(file);

    const image = document.createElement("img");
    image.src = receiptPreviewUrl;
    image.alt = "Selected payment receipt preview";
    image.style.maxWidth = "100%";
    image.style.maxHeight = "220px";
    image.style.objectFit = "contain";
    image.style.borderRadius = "8px";

    preview.appendChild(image);
  } else {
    const pdfLabel = document.createElement("p");
    pdfLabel.textContent = "PDF receipt selected.";
    preview.appendChild(pdfLabel);
  }

  feedback("depositFeedback", "");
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
      alert(
        "Copy is unavailable. Please copy the displayed details manually."
      );
    }
  });
});

/* DEPOSIT SUBMISSION WITH RECEIPT */

if ($("depositMethod")) {
  $("depositMethod").addEventListener("change", updateDepositMethod);
}

if ($("depositForm")) {
  $("depositForm").addEventListener("submit", async event => {
    event.preventDefault();

    const form = $("depositForm");
    const submitButton = form.querySelector('button[type="submit"]');
    const receipt = $("receiptFile")?.files?.[0];

    if (!receipt) {
      feedback("depositFeedback", "Please select your payment receipt.");
      $("receiptFile")?.focus();
      return;
    }

    if (!ALLOWED_RECEIPT_TYPES.includes(receipt.type)) {
      feedback("depositFeedback", "Only JPG, PNG and PDF receipts are accepted.");
      return;
    }

    if (receipt.size > MAX_RECEIPT_SIZE) {
      feedback("depositFeedback", "Receipt must not exceed 5 MB.");
      return;
    }

    const formData = new FormData();

    formData.append("paymentMethod", $("depositMethod").value);
    formData.append("payerName", $("payerName").value.trim());
    formData.append(
      "paymentReference",
      $("paymentReference").value.trim()
    );
    formData.append("transferDate", $("transferDate").value);
    formData.append("receipt", receipt);

    submitButton.disabled = true;
    feedback(
      "depositFeedback",
      "Uploading receipt and submitting payment for review..."
    );

    try {
      const data = await request("/api/deposit/submit", {
        method: "POST",
        body: formData
      });

      feedback(
        "depositFeedback",
        data.message ||
          "Receipt submitted successfully. Awaiting administrator review."
      );

      form.reset();
      clearReceiptPreview();
      updateDepositMethod();

      await loadHistory();

    } catch (error) {
      feedback("depositFeedback", error.message);
    } finally {
      submitButton.disabled = false;
    }
  });
}

/* PAYOUT SUBMISSION */

if ($("payoutMethod")) {
  $("payoutMethod").addEventListener("change", updatePayoutMethod);
}

if ($("payoutForm")) {
  $("payoutForm").addEventListener("submit", async event => {
    event.preventDefault();

    const form = $("payoutForm");
    const submitButton = form.querySelector('button[type="submit"]');

    submitButton.disabled = true;

    feedback(
      "payoutFeedback",
      "Submitting your payout request..."
    );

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

      form.reset();
      updatePayoutMethod();

      await loadHistory();

    } catch (error) {
      feedback("payoutFeedback", error.message);
    } finally {
      submitButton.disabled = false;
    }
  });
}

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
      ${item.receipt_filename
        ? `<p>Receipt submitted: ${safe(item.receipt_filename)}</p>`
        : ""}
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

    if ($("history")) {
      $("history").innerHTML = items.length
        ? items.join("")
        : '<p class="muted">You have no payment requests yet.</p>';
    }

    const messages = data.messages || [];

    if ($("userMessages")) {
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
    }

  } catch (error) {
    if ($("history")) {
      $("history").textContent = error.message;
    }
  }
}

/* REFRESH */

if ($("refreshStatus")) {
  $("refreshStatus").addEventListener("click", loadHistory);
}

/* PAGE INITIALIZATION */

async function start() {
  updateDepositMethod();
  updatePayoutMethod();
  createReceiptControl();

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
