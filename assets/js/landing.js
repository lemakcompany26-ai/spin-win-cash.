
document.addEventListener("DOMContentLoaded", () => {
  // ==========================================
  // 1. AUTOMATIC FOOTER YEAR
  // ==========================================

  const currentYear = new Date().getFullYear();

  document.querySelectorAll("[data-year], #year").forEach(element => {
    element.textContent = currentYear;
  });


  // ==========================================
  // 2. RESPONSIVE MOBILE NAVIGATION
  // ==========================================

  const menuToggle = document.querySelector(".menu-toggle");
  const navLinks = document.querySelector(".nav-links");

  if (menuToggle && navLinks) {
    menuToggle.setAttribute("aria-expanded", "false");

    menuToggle.addEventListener("click", () => {
      const isOpen = navLinks.classList.toggle("active");

      menuToggle.classList.toggle("active", isOpen);
      menuToggle.setAttribute("aria-expanded", String(isOpen));
      menuToggle.textContent = isOpen ? "✕" : "☰";
    });

    // Close menu when a navigation link is selected.
    navLinks.querySelectorAll("a").forEach(link => {
      link.addEventListener("click", () => {
        navLinks.classList.remove("active");
        menuToggle.classList.remove("active");
        menuToggle.setAttribute("aria-expanded", "false");
        menuToggle.textContent = "☰";
      });
    });

    // Close menu when user taps outside it.
    document.addEventListener("click", event => {
      const clickedInside =
        menuToggle.contains(event.target) ||
        navLinks.contains(event.target);

      if (!clickedInside) {
        navLinks.classList.remove("active");
        menuToggle.classList.remove("active");
        menuToggle.setAttribute("aria-expanded", "false");
        menuToggle.textContent = "☰";
      }
    });

    // Reset mobile menu when returning to desktop width.
    window.addEventListener("resize", () => {
      if (window.innerWidth > 760) {
        navLinks.classList.remove("active");
        menuToggle.classList.remove("active");
        menuToggle.setAttribute("aria-expanded", "false");
        menuToggle.textContent = "☰";
      }
    });
  }


  // ==========================================
  // 3. SMOOTH SECTION NAVIGATION
  // ==========================================

  document.querySelectorAll('a[href^="#"]').forEach(link => {
    link.addEventListener("click", event => {
      const targetId = link.getAttribute("href");

      if (!targetId || targetId === "#") return;

      const target = document.querySelector(targetId);

      if (target) {
        event.preventDefault();

        target.scrollIntoView({
          behavior: window.matchMedia(
            "(prefers-reduced-motion: reduce)"
          ).matches ? "auto" : "smooth",
          block: "start"
        });

        // Update the URL without a page reload.
        if (history.replaceState) {
          history.replaceState(null, "", targetId);
        }
      }
    });
  });


  // ==========================================
  // 4. ALL PLAY BUTTONS
  // ==========================================

  document.querySelectorAll("[data-play-game]").forEach(button => {
    button.addEventListener("click", event => {
      event.preventDefault();
      window.location.href = "spin.html";
    });
  });


  // ==========================================
  // 5. HERO VIDEO FALLBACK
  // ==========================================

  const heroVideo = document.querySelector(".hero-video");

  if (heroVideo) {
    heroVideo.muted = true;

    const playVideo = () => {
      const playPromise = heroVideo.play();

      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          // Browser may block autoplay.
          // The poster image remains available.
        });
      }
    };

    if (document.visibilityState === "visible") {
      playVideo();
    }

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        playVideo();
      } else {
        heroVideo.pause();
      }
    });
  }


  // ==========================================
  // 6. FAQ ACCESSIBILITY
  // ==========================================

  const faqItems = document.querySelectorAll(".faq-item");

  faqItems.forEach(item => {
    const summary = item.querySelector("summary");

    if (summary) {
      summary.setAttribute("aria-label", summary.textContent.trim());
    }
  });


  // ==========================================
  // 7. REMOVE ACCOUNT LINKS
  // ==========================================

  // The free game does not require account registration.
  document.querySelectorAll('a[href="account.html"]').forEach(link => {
    link.remove();
  });


  // ==========================================
  // 8. FOUNDER IMAGE FALLBACK
  // ==========================================

  const founderImage = document.querySelector(".founder-photo");

  if (founderImage) {
    founderImage.addEventListener("error", () => {
      founderImage.classList.add("image-unavailable");
      founderImage.alt = "Founder photograph is currently unavailable";
    });
  }


  // ==========================================
  // 9. PREVENT EMPTY INTERNAL LINKS
  // ==========================================

  document.querySelectorAll('a[href="#"]').forEach(link => {
    link.addEventListener("click", event => {
      event.preventDefault();
    });
  });

});
