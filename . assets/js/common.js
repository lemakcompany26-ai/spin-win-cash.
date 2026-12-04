
document.addEventListener("DOMContentLoaded", () => {
  // Automatically update the footer year.
  const year = document.getElementById("year");

  if (year) {
    year.textContent = new Date().getFullYear();
  }
});

// Format amounts in Nigerian Naira.
function formatNaira(value) {
  const amount = Number(value || 0);

  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2
  }).format(amount);
}

// Display success or error messages.
function showMessage(element, message, isError = false) {
  if (!element) return;

  element.textContent = message;
  element.style.color = isError ? "#ff8d8d" : "#ffc857";
}
