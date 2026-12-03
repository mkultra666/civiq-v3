(function () {
  "use strict";
  const S = window.SITIO;
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  if (S) {
    $$("[data-marca]").forEach((e) => { e.textContent = S.marca; });
    if (S.marca !== "civIQ") document.title = document.title.replaceAll("civIQ", S.marca);
    $$("[data-mail]").forEach((e) => {
      e.textContent = S.mail;
      if (e.tagName === "A" && S.mail.includes("@")) e.href = `mailto:${S.mail}`;
    });
    $$("[data-wa]").forEach((e) => {
      const texto = e.lang === "en" ? `Hello, I would like to know more about ${S.marca}` : S.mensaje.replace("civIQ", S.marca);
      e.href = `https://wa.me/${S.whatsapp}?text=${encodeURIComponent(texto)}`;
    });
  }
  const boton = document.querySelector("[data-menu]");
  const menu = document.querySelector("[data-nav]");
  const abrir = (si) => { menu.classList.toggle("abierto", si); boton.setAttribute("aria-expanded", String(si)); };
  boton?.addEventListener("click", () => abrir(boton.getAttribute("aria-expanded") !== "true"));
  menu?.addEventListener("click", (e) => { if (e.target.closest("a")) abrir(false); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menu?.classList.contains("abierto")) { abrir(false); boton.focus(); }
  });
  document.querySelector("[data-print]")?.addEventListener("click", () => window.print());
})();
