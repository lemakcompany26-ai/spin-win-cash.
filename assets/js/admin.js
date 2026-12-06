
const $ = id => document.getElementById(id);

async function api(url, options = {}) {
  const headers = { ...(options.headers || {}) };

  if (!(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(url, {
    credentials: "same-origin",
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || data.error || "Request failed.");
  }

  return data;
}

function showMessage(message) {
  $("dashboardMessage").textContent = message;
}

function recordCard(title, fields, actions = "") {
  return `
    <article class="record">
      <h3>${escapeHtml(title)}</h3>
      ${fields}
      ${actions}
    </article>
  `;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

async function checkLogin() {
  try {
    const data = await api("/api/admin/me");
    $("loginPanel").hidden = true;
    $("dashboardPanel").hidden = false;
    $("adminIdentity").textContent = data.admin.email;
    await refreshDashboard();
  } catch {
    $("loginPanel").hidden = false;
    $("dashboardPanel").hidden = true;
  }
}

$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  $("loginError").textContent = "";

  try {
    const result = await api("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({
        email: $("adminEmail").value,
        password: $("adminPassword").value
      })
    });

    $("adminPassword").value = "";
    $("loginPanel").hidden = true;
    $("dashboardPanel").hidden = false;
    $("adminIdentity").textContent = result.admin.email;

    await refreshDashboard();
  } catch (error) {
    $("loginError").textContent = error.message;
  }
});

$("logoutButton").addEventListener("click", async () => {
  try {
    await api("/api/admin/logout", { method: "POST" });
  } finally {
    $("dashboardPanel").hidden = true;
    $("loginPanel").hidden = false;
  }
});

async function refreshDashboard() {
  try {
    const data = await api("/api/admin/dashboard");
    const s = data.statistics;

    $("pendingDeposits").textContent = s.deposits.pending;
    $("pendingPayouts").textContent = s.payouts.pending;
    $("totalSpins").textContent = s.spins.total;
    $("totalWinners").textContent = s.spins.winners;

    await Promise.all([
      loadDeposits(),
      loadPayouts(),
      loadComments()
    ]);
  } catch (error) {
    showMessage(error.message);
  }
}

async function loadDeposits() {
  const data = await api("/api/admin/deposits");

  $("depositList").innerHTML = data.deposits.length
    ? data.deposits.map(item => {
        const receipt = item.receipt?.available
          ? `
            <p>
              Receipt: ${escapeHtml(item.receipt.filename)}
              (${escapeHtml(item.receipt.mimeType || "File")})
            </p>
            <p>
              Size: ${(
                Number(item.receipt.sizeBytes || 0) / 1024
              ).toFixed(1)} KB
            </p>
            <button type="button"
              onclick="viewReceipt('${item.id}')">
              View payment receipt
            </button>
          `
          : "<p>No receipt uploaded.</p>";

        return recordCard(
          `${item.currency} ${item.amount} — ${item.payment_method}`,
          `
            <p>Name: ${escapeHtml(item.depositor_name)}</p>
            <p>Reference: ${escapeHtml(item.transfer_reference)}</p>
            <p>Date: ${escapeHtml(item.transfer_date || "Not supplied")}</p>
            <p>Status: ${escapeHtml(item.status)}</p>
            <p>ID: ${escapeHtml(item.id)}</p>
            ${receipt}
          `,
          item.status === "pending_review" ? `
            <button class="success"
              onclick="reviewDeposit('${item.id}','approved')">
              Approve after bank verification
            </button>
            <button class="danger"
              onclick="reviewDeposit('${item.id}','rejected')">
              Reject
            </button>
          ` : ""
        );
      }).join("")
    : "<p>No deposit requests yet.</p>";
}

window.viewReceipt = async id => {
  try {
    showMessage("Opening secure receipt...");

    const data = await api(
      `/api/admin/receipt-view?id=${encodeURIComponent(id)}`
    );

    if (!data.success || !data.receipt?.url) {
      throw new Error("Receipt link could not be generated.");
    }

    const opened = window.open(
      data.receipt.url,
      "_blank",
      "noopener,noreferrer"
    );

    if (!opened) {
      await navigator.clipboard.writeText(data.receipt.url);
      showMessage("Popup blocked. Temporary receipt link copied.");
      return;
    }

    showMessage("Receipt opened. Its secure link expires in 5 minutes.");
  } catch (error) {
    showMessage(error.message);
  }
};

window.reviewDeposit = async (id, decision) => {
  let bankVerified = false;

  if (decision === "approved") {
    bankVerified = confirm(
      "Have you checked the actual Wema or PayPal account and confirmed the funds were received?"
    );

    if (!bankVerified) {
      return alert("Verify the actual payment before approving.");
    }
  }

  const notes = prompt("Admin notes (optional):") || "";

  try {
    await api("/api/admin/deposit-review", {
      method: "POST",
      body: JSON.stringify({
        id,
        decision,
        bankVerified,
        notes
      })
    });

    showMessage("Deposit review saved.");
    await refreshDashboard();
  } catch (error) {
    showMessage(error.message);
  }
};

async function loadPayouts() {
  const data = await api("/api/admin/payouts");

  $("payoutList").innerHTML = data.payouts.length
    ? data.payouts.map(item => recordCard(
        `${item.full_name} — ${item.amount}`,
        `
          <p>Email: ${escapeHtml(item.email)}</p>
          <p>WhatsApp: ${escapeHtml(item.whatsapp)}</p>
          <p>Current status: ${escapeHtml(item.status)}</p>
          <p>Claim ID: ${escapeHtml(item.id)}</p>
          <p>Session ID: ${escapeHtml(item.session_id)}</p>
          <p>Bank details: protected; secure detail-review endpoint still needs to be added.</p>
        `,
        item.status !== "paid" ? `
          <button onclick="updatePayout('${item.id}','processing')">
            Mark processing
          </button>
          <button class="success"
            onclick="updatePayout('${item.id}','paid')">
            Record completed transfer
          </button>
          <button class="danger"
            onclick="updatePayout('${item.id}','rejected')">
            Reject
          </button>
        ` : "<strong>Completed</strong>"
      )).join("")
    : "<p>No withdrawal requests yet.</p>";
}

window.updatePayout = async (id, status) => {
  let transferReference = "";

  if (status === "paid") {
    transferReference = prompt(
      "Enter the actual bank transfer reference:"
    ) || "";

    if (transferReference.trim().length < 4) {
      return alert("A valid transfer reference is required.");
    }

    if (!confirm(
      "Confirm that the transfer has actually been completed?"
    )) return;
  }

  const notes = prompt("Admin notes (optional):") || "";

  try {
    await api("/api/admin/payout-update", {
      method: "POST",
      body: JSON.stringify({
        id,
        status,
        transferReference,
        notes
      })
    });

    showMessage("Withdrawal updated.");
    await refreshDashboard();
  } catch (error) {
    showMessage(error.message);
  }
};

async function loadComments() {
  const data = await api("/api/admin/comments");

  $("commentList").innerHTML = data.comments.length
    ? data.comments.map(item => recordCard(
        item.display_name,
        `
          <p>${escapeHtml(item.message)}</p>
          <p>Status: ${escapeHtml(item.status)}</p>
          <p>ID: ${escapeHtml(item.id)}</p>
        `,
        item.status === "pending" ? `
          <button class="success"
            onclick="moderateComment('${item.id}','approved')">
            Approve
          </button>
          <button class="danger"
            onclick="moderateComment('${item.id}','rejected')">
            Reject
          </button>
        ` : ""
      )).join("")
    : "<p>No community comments.</p>";
}

window.moderateComment = async (id, status) => {
  try {
    await api("/api/admin/comments", {
      method: "POST",
      body: JSON.stringify({ id, status })
    });

    showMessage("Comment moderation updated.");
    await loadComments();
  } catch (error) {
    showMessage(error.message);
  }
};

document.querySelectorAll("[data-tab]").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tab-panel").forEach(panel => {
      panel.hidden = true;
    });

    $(button.dataset.tab).hidden = false;
  });
});

checkLogin();
