(() => {
  const storageKey = "zerobooks-site-theme";
  let currentTheme = "dark";

  try {
    const storedTheme = localStorage.getItem(storageKey);
    if (storedTheme === "light" || storedTheme === "dark") {
      currentTheme = storedTheme;
    }
  } catch (error) {
    console.error("Не удалось прочитать сохранённую тему сайта", error);
  }

  function updateThemeButtons() {
    const isDark = currentTheme === "dark";
    document.querySelectorAll("[data-site-theme-toggle]").forEach((button) => {
      const icon = button.querySelector("[data-theme-icon]");
      if (!icon) {
        console.error("У переключателя темы отсутствует значок.");
        return;
      }

      button.setAttribute("aria-pressed", String(isDark));
      const label = isDark ? "Переключить на светлую тему" : "Переключить на тёмную тему";
      button.setAttribute("aria-label", label);
      button.title = label;
      icon.textContent = isDark ? "☀" : "☾";
    });
  }

  function setTheme(theme) {
    currentTheme = theme;
    document.documentElement.dataset.siteTheme = theme;
    updateThemeButtons();

    try {
      localStorage.setItem(storageKey, theme);
    } catch (error) {
      console.error("Не удалось сохранить тему сайта", error);
    }
  }

  document.documentElement.dataset.siteTheme = currentTheme;

  function initializeThemeButtons() {
    document.querySelectorAll("[data-site-theme-toggle]").forEach((button) => {
      button.addEventListener("click", () => {
        setTheme(currentTheme === "light" ? "dark" : "light");
      });
    });
    updateThemeButtons();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeThemeButtons, { once: true });
  } else {
    initializeThemeButtons();
  }
})();
