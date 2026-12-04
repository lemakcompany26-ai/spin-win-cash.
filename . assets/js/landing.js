
document.addEventListener("DOMContentLoaded", () => {
  // Update the homepage footer year.
  const year = document.getElementById("year");

  if (year) {
    year.textContent = new Date().getFullYear();
  }

  // Smooth scrolling for homepage navigation.
  document.querySelectorAll('a[href^="#"]').forEach(link => {
    link.addEventListener("click", event => {
      const targetId = link.getAttribute("href");

      if (!targetId || targetId === "#") return;

      const target = document.querySelector(targetId);

      if (target) {
        event.preventDefault();

        target.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
      }
    });
  });

  // Homepage play buttons.
  document.querySelectorAll('[data-play-game]').forEach(button => {
    button.addEventListener("click", () => {
      window.location.href = "spin.html";
    });
  });

  // Ensure homepage navigation works without authentication.
  document.querySelectorAll('a[href="account.html"]').forEach(link => {
    link.remove();
  });
});
