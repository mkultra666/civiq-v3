// Prueba de civIQ Placas: todo pasa en el navegador. No guarda ni envía datos.
(function () {
  "use strict";
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const maker = $("[data-maker]");
  if (maker) {
    const canvas = $("[data-mk-canvas]", maker);
    const ctx = canvas.getContext("2d");
    const status = $("[data-mk-status]", maker);
    const styles = {
      urgente: { main: "#c8102e", dark: "#111418", accent: "#ffd21f", ink: "#ffffff", tag: "ÚLTIMO MOMENTO" },
      acto: { main: "#0a4a8f", dark: "#082c55", accent: "#8fd0f5", ink: "#ffffff", tag: "ACTO OFICIAL" },
      obra: { main: "#ffc61a", dark: "#111418", accent: "#111418", ink: "#111418", tag: "OBRA EN MARCHA" },
      servicio: { main: "#00756a", dark: "#003f3a", accent: "#8ff0d0", ink: "#ffffff", tag: "SERVICIO" },
      evento: { main: "#5a1fc0", dark: "#2c0b6b", accent: "#ff5c9e", ink: "#ffffff", tag: "AGENDA" }
    };
    let style = "urgente";
    let photo = null;

    const wrap = (text, width) => {
      const lines = [""];
      text.split(/\s+/).filter(Boolean).forEach((word) => {
        let rest = word;
        while (ctx.measureText(rest).width > width && rest.length > 1) {
          let cut = rest.length;
          while (cut > 1 && ctx.measureText(rest.slice(0, cut)).width > width) cut -= 1;
          if (lines[lines.length - 1]) lines.push("");
          lines[lines.length - 1] = rest.slice(0, cut);
          lines.push("");
          rest = rest.slice(cut);
        }
        const last = lines[lines.length - 1];
        const next = last ? `${last} ${rest}` : rest;
        if (ctx.measureText(next).width > width && last) lines.push(rest);
        else lines[lines.length - 1] = next;
      });
      return lines;
    };
    const shape = (color, points) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      points.forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.fill();
    };

    const paint = () => {
      const { width: W, height: H } = canvas;
      const c = styles[style];
      // En historias, las redes tapan la parte de arriba y la de abajo.
      const top = H > 1400 ? 230 : 0;
      const bottom = H > 1400 ? H - 220 : H;
      ctx.fillStyle = c.dark;
      ctx.fillRect(0, 0, W, H);

      let size = 128;
      let title;
      do {
        ctx.font = `700 ${size}px "Space Grotesk", sans-serif`;
        title = wrap($("[data-mk-title]", maker).value || "Escribí qué pasa", W - 128);
        size -= 8;
      } while (title.length > 3 && size > 64);
      size += 8;
      ctx.font = "600 40px Inter, sans-serif";
      const detail = wrap($("[data-mk-detail]", maker).value || "Día, hora y lugar", W - 128);
      const detailY = bottom - 120 - detail.length * 52;
      const titleY = detailY - 60 - title.length * size * 0.98;
      const edge = titleY - 60;

      if (photo) {
        const h = edge + 130;
        const scale = Math.max(W / photo.width, h / photo.height);
        const pw = photo.width * scale;
        const ph = photo.height * scale;
        ctx.drawImage(photo, (W - pw) / 2, (h - ph) / 2, pw, ph);
      }
      shape(c.main, [[0, edge + 40], [W, edge - 70], [W, H], [0, H]]);
      shape(c.dark, [[0, detailY - 34], [W, detailY - 64], [W, H], [0, H]]);
      shape(c.accent, [[0, edge + 40], [W, edge - 70], [W, edge - 52], [0, edge + 58]]);

      ctx.font = '700 44px "Space Grotesk", sans-serif';
      const tagW = ctx.measureText(c.tag).width;
      shape(c.main, [[0, top], [tagW + 150, top], [tagW + 100, top + 104], [0, top + 104]]);
      ctx.fillStyle = c.ink;
      ctx.fillText(c.tag, 64, top + 69);

      ctx.font = `700 ${size}px "Space Grotesk", sans-serif`;
      title.forEach((line, i) => ctx.fillText(line, 60, titleY + (i + 0.82) * size * 0.98));
      ctx.fillStyle = "#ffffff";
      ctx.font = "600 40px Inter, sans-serif";
      detail.forEach((line, i) => ctx.fillText(line, 64, detailY + 40 + i * 52));
      let nameSize = 36;
      do { ctx.font = `700 ${nameSize}px "Space Grotesk", sans-serif`; nameSize -= 2; }
      while (ctx.measureText($("[data-mk-name]", maker).value).width > 700 && nameSize > 18);
      ctx.fillStyle = style === "obra" ? c.main : c.accent;
      ctx.fillText($("[data-mk-name]", maker).value, 64, bottom - 42);
      ctx.fillStyle = "#ffffff";
      ctx.font = "500 24px Inter, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText("Ejemplo de civIQ Placas", W - 64, bottom - 42);
      ctx.textAlign = "left";
    };

    const loadPhoto = (source, revoke) => {
      const image = new Image();
      image.onload = () => { photo = image; status.textContent = ""; paint(); if (revoke) URL.revokeObjectURL(source); };
      image.onerror = () => { status.textContent = "No pudimos abrir esa imagen. Probá con una foto JPG o PNG."; if (revoke) URL.revokeObjectURL(source); };
      image.src = source;
    };
    $("[data-mk-photo]", maker).addEventListener("change", (event) => {
      const file = event.target.files[0];
      if (!file) return;
      if (file.size > 20 * 1024 * 1024) { status.textContent = "La foto es muy pesada. Elegí una de menos de 20 MB."; return; }
      loadPhoto(URL.createObjectURL(file), true);
    });
    $$("[data-mk-title], [data-mk-detail], [data-mk-name]", maker).forEach((input) => input.addEventListener("input", paint));
    const choose = (selector, action) => $$(selector, maker).forEach((button, _, all) => button.addEventListener("click", () => {
      all.forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
      action(button);
      paint();
    }));
    choose("[data-mk-style]", (button) => { style = button.dataset.mkStyle; });
    choose("[data-mk-format]", (button) => { canvas.height = Number(button.dataset.mkFormat); });
    $("[data-mk-download]", maker).addEventListener("click", (event) => { event.currentTarget.href = canvas.toDataURL("image/png"); });
    maker.hidden = false;
    paint();
    loadPhoto("/civiq-v3/assets/v3/ruta.webp", false);
    if (document.fonts) Promise.all([document.fonts.load('700 40px "Space Grotesk"'), document.fonts.load("600 40px Inter")]).then(paint).catch(() => {});
  }
})();
