
document.addEventListener("DOMContentLoaded", () => {
  const modal = document.getElementById("authModal");
  const openButton = document.getElementById("openAuth");
  const closeButton = document.getElementById("closeAuth");
  const loginForm = document.getElementById("loginForm");
  const registerForm = document.getElementById("registerForm");
  const message = document.getElementById("authMessage");
  const tabs = document.querySelectorAll("[data-auth-tab]");

  if (!modal) return;

  function openModal(tab = "login") {
    modal.classList.remove("hidden");
    selectTab(tab);
  }

  function closeModal() {
    modal.classList.add("hidden");
    showMessage(message, "");
  }

  function selectTab(tab) {
    const isLogin = tab === "login";
    loginForm.classList.toggle("hidden", !isLogin);
    registerForm.classList.toggle("hidden", isLogin);
    tabs.forEach(button => button.classList.toggle("active", button.dataset.authTab === tab));
    document.getElementById("authTitle").textContent = isLogin ? "Welcome Back" : "Create Account";
    showMessage(message, "");
  }

  openButton?.addEventListener("click", () => openModal());
  closeButton?.addEventListener("click", closeModal);
  modal.addEventListener("click", event => {
    if (event.target === modal) closeModal();
  });

  tabs.forEach(button => {
    button.addEventListener("click", () => selectTab(button.dataset.authTab));
  });

  loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    const button = loginForm.querySelector("button[type=submit]");
    button.disabled = true;
    showMessage(message, "Signing in...");

    try {
      const payload = Object.fromEntries(new FormData(loginForm));
      await API.login(payload);
      window.location.href = "account.html";
    } catch (error) {
      showMessage(message, error.message || "Sign in failed.", true);
    } finally {
      button.disabled = false;
    }
  });

  registerForm.addEventListener("submit", async event => {
    event.preventDefault();
    const button = registerForm.querySelector("button[type=submit]");
    button.disabled = true;
    showMessage(message, "Creating your account...");

    try {
      const payload = Object.fromEntries(new FormData(registerForm));
      await API.register(payload);
      showMessage(message, "Account created. You can now sign in.");
      registerForm.reset();
      selectTab("login");
    } catch (error) {
      showMessage(message, error.message || "Registration failed.", true);
    } finally {
      button.disabled = false;
    }
  });
});
