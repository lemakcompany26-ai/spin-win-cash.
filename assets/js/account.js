
document.addEventListener("DOMContentLoaded", () => {
  const profileForm = document.getElementById("profileForm");
  const bankForm = document.getElementById("bankForm");
  const withdrawalForm = document.getElementById("withdrawalForm");
  const message = document.getElementById("accountMessage");
  const withdrawalRows = document.getElementById("withdrawalRows");

  function setValue(id, value) {
    const element = document.getElementById(id);
    if (element) element.value = value || "";
  }

  async function loadAccount() {
    try {
      const account = await API.account();

      setValue("fullName", account.fullName);
      setValue("email", account.email);
      setValue("phone", account.phone);
      setValue("bankName", account.bank?.bankName);
      setValue("accountName", account.bank?.accountName);

      document.getElementById("walletBalance").textContent =
        formatNaira(account.walletBalance);
      document.getElementById("totalRewards").textContent =
        formatNaira(account.totalConfirmedRewards);
      document.getElementById("pendingWithdrawals").textContent =
        formatNaira(account.pendingWithdrawals);

      withdrawalRows.replaceChildren();

      const records = account.withdrawals || [];
      if (!records.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 4;
        cell.textContent = "No withdrawal requests yet.";
        row.appendChild(cell);
        withdrawalRows.appendChild(row);
        return;
      }

      records.forEach(record => {
        const row = document.createElement("tr");
        const values = [
          record.createdAt ? new Date(record.createdAt).toLocaleDateString() : "—",
          formatNaira(record.amount),
          record.status || "Pending",
          record.reference || "—"
        ];

        values.forEach((value, index) => {
          const cell = document.createElement("td");
          cell.textContent = value;

          if (index === 2) {
            const badge = document.createElement("span");
            badge.className = "status";
            badge.textContent = value;
            cell.replaceChildren(badge);
          }

          row.appendChild(cell);
        });

        withdrawalRows.appendChild(row);
      });
    } catch (error) {
      showMessage(message, error.message || "Please sign in to view your account.", true);
    }
  }

  profileForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const button = profileForm.querySelector("button");
    button.disabled = true;

    try {
      const payload = {
        fullName: profileForm.fullName.value.trim(),
        phone: profileForm.phone.value.trim()
      };
      await API.updateProfile(payload);
      showMessage(message, "Profile updated successfully.");
    } catch (error) {
      showMessage(message, error.message || "Could not update profile.", true);
    } finally {
      button.disabled = false;
    }
  });

  bankForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const button = bankForm.querySelector("button");
    button.disabled = true;

    try {
      const payload = {
        bankName: bankForm.bankName.value.trim(),
        accountName: bankForm.accountName.value.trim(),
        accountNumber: bankForm.accountNumber.value.trim()
      };
      await API.updateBank(payload);
      bankForm.accountNumber.value = "";
      showMessage(message, "Bank details saved securely.");
    } catch (error) {
      showMessage(message, error.message || "Could not save bank details.", true);
    } finally {
      button.disabled = false;
    }
  });

  withdrawalForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const amount = Number(withdrawalForm.amount.value);

    if (!Number.isFinite(amount) || amount <= 0) {
      showMessage(message, "Enter a valid withdrawal amount.", true);
      return;
    }

    const button = withdrawalForm.querySelector("button");
    button.disabled = true;

    try {
      const result = await API.requestWithdrawal(amount);
      showMessage(message, result.message || "Withdrawal request submitted.");
      withdrawalForm.reset();
      await loadAccount();
    } catch (error) {
      showMessage(message, error.message || "Withdrawal request failed.", true);
    } finally {
      button.disabled = false;
    }
  });

  loadAccount();
});
