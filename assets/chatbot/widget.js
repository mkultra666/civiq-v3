/* Adaptado de plantilla-chatbot-sitio (Maravilla Rumipal).
   Widget de chat sin dependencias: ni React, ni librerías, ni build. Se carga con una sola línea
   (defer) desde cualquier HTML, trae su propio CSS y habla con /api/chat.

   Configurable sin tocar este archivo: antes del <script>, poné
     <script>window.CHAT_CONFIG = { nombre: "...", subtitulo: "...", ... }</script>

   Lo menos obvio y más importante de acá abajo: el texto que devuelve el modelo NUNCA se asigna
   con innerHTML. Se arma el DOM a mano con textNodes y enlaces validados uno por uno. Un modelo
   puede devolver cualquier cosa (o repetir algo que le pegó un visitante), así que su salida se
   trata como dato hostil. Ver appendRichLine() y buildLink(). */
(() => {
  if (window.__sitioChat) return;
  window.__sitioChat = true;

  const CFG = Object.assign({
    nombre: "Asistente",
    subtitulo: "",
    apiUrl: "/civiq-v3/api/chat",
    /** A dónde derivar cuando algo falla. Dejalo vacío para no mostrar contacto. */
    contactoNombre: "nuestro equipo",
    contactoUrl: "",
    /** Hosts propios: sus links se vuelven relativos y no abren pestaña nueva. */
    hosts: [location.hostname],
    /** Rutas internas que el modelo puede nombrar sin dominio, para convertirlas en links. */
    rutasInternas: [],
    bienvenida: "¡Hola! ¿En qué te puedo ayudar?",
    sugerencias: [],
    etiquetaBurbuja: "¿Te ayudo?",
    aclaracion: "Asistente automático. Confirmá los datos importantes antes de decidir.",
    maxCaracteres: 500,
    /** Cuántos mensajes se recuerdan entre páginas del sitio. */
    maxGuardados: 30,
    /** Subí la versión si cambiás la forma de lo guardado. */
    claveGuardado: "sitio-chat:v1",
  }, window.CHAT_CONFIG || {});

  const API_URL = CFG.apiUrl;
  const BASE_URL = currentBase();
  function currentBase() { return (document.currentScript && document.currentScript.src || "/civiq-v3/assets/chatbot/widget.js").replace(/widget\.js.*$/, ""); }
  const STORAGE_KEY = CFG.claveGuardado;
  const MAX_CHARS = CFG.maxCaracteres;
  const MAX_STORED = CFG.maxGuardados;
  const SUGGESTIONS = CFG.sugerencias;
  const WELCOME = CFG.bienvenida;
  const FALLBACK = CFG.contactoUrl
    ? "Ahora no puedo responderte. Escribile a " + CFG.contactoNombre + ", te ayudan con gusto: " + CFG.contactoUrl
    : "Ahora no puedo responderte. Probá de nuevo en un rato.";

  // El CSS vive al lado de este archivo; se carga solo para que cada página necesite una única línea.
  const currentScript = document.currentScript;
  if (currentScript && currentScript.src) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = currentScript.src.replace(/widget\.js/, "widget.css");
    document.head.appendChild(link);
  }

  const state = { messages: [], open: false };
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "null");
    if (saved && Array.isArray(saved.messages)) {
      state.messages = saved.messages
        .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content)
        .slice(-MAX_STORED);
      state.open = Boolean(saved.open);
    }
  } catch (error) {
    /* sessionStorage no disponible: el chat funciona igual, sin memoria entre páginas */
  }
  const save = () => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ messages: state.messages.slice(-MAX_STORED), open: state.open }));
    } catch (error) {
      /* sin almacenamiento */
    }
  };

  // Sin servidor o sin clave: respuestas preparadas, siempre avisadas en pantalla.
  let known = null;
  const plain = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const prepared = async (question) => {
    try {
      known = known || await (await fetch(BASE_URL + "conocimiento.json")).json();
      const words = " " + plain(question).replace(/[^a-z0-9]+/g, " ");
      let best = null;
      let score = 0;
      known.forEach((item) => {
        const points = item.k.reduce((sum, key) => {
          const k = plain(key);
          return sum + (words.includes(" " + k + (k.length < 3 ? " " : "")) || (k.length < 3 && words.endsWith(" " + k)) ? 1 : 0);
        }, 0);
        if (points > score) { best = item; score = points; }
      });
      if (best) return best.r;
      return "Eso no lo tengo preparado. Contanos por WhatsApp y lo vemos con vos: " + CFG.contactoUrl;
    } catch (error) {
      return FALLBACK;
    }
  };

  const el = (tag, className, attrs) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (attrs) Object.keys(attrs).forEach((key) => node.setAttribute(key, attrs[key]));
    return node;
  };

  // ---------- Texto del modelo -> DOM seguro (solo textNodes y enlaces validados) ----------
  const escaparRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rutas = CFG.rutasInternas.length ? "|\\/(?:" + CFG.rutasInternas.map(escaparRegex).join("|") + ")(?![\\w-])" : "";
  const LINK_PATTERN = new RegExp("(https?:\\/\\/[^\\s<>\"'\\])]+|mailto:[^\\s<>\"'\\])]+|tel:\\+?[\\d]+|[\\w.+-]+@[\\w-]+\\.[\\w.-]+" + rutas + ")", "g");
  const OWN_HOSTS = CFG.hosts;

  const buildLink = (raw) => {
    let url;
    try {
      if (raw.charAt(0) === "/") url = new URL(raw, location.origin);
      else if (/^[\w.+-]+@/.test(raw)) url = new URL("mailto:" + raw);
      else url = new URL(raw);
    } catch (error) {
      return null;
    }
    if (["https:", "http:", "tel:", "mailto:"].indexOf(url.protocol) === -1) return null;

    const anchor = el("a");
    let label = raw;
    if (url.protocol === "https:" || url.protocol === "http:") {
      if (OWN_HOSTS.indexOf(url.hostname) !== -1) {
        anchor.href = url.pathname + url.search + url.hash;
        label = url.hostname + (url.pathname === "/" ? "" : url.pathname);
      } else {
        anchor.href = url.href;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        if (url.hostname === "wa.me") label = "WhatsApp " + CFG.contactoNombre;
      }
    } else {
      anchor.href = url.href;
      label = url.protocol === "tel:" ? url.pathname : url.pathname || raw;
    }
    anchor.textContent = label.trim();
    return anchor;
  };

  const appendRichLine = (parent, line) => {
    let last = 0;
    line.replace(LINK_PATTERN, (match, _g, offset) => {
      let url = match;
      let trailing = "";
      while (/[.,;:!?]$/.test(url)) {
        trailing = url.slice(-1) + trailing;
        url = url.slice(0, -1);
      }
      const anchor = buildLink(url);
      if (!anchor) return match;
      if (offset > last) parent.appendChild(document.createTextNode(line.slice(last, offset)));
      parent.appendChild(anchor);
      last = offset + url.length;
      return match;
    });
    if (last < line.length) parent.appendChild(document.createTextNode(line.slice(last)));
  };

  const renderRichText = (container, text) => {
    const clean = text.replace(/\*\*/g, "").replace(/^\s*[*•]\s+/gm, "- ").replace(/^#+\s*/gm, "");
    clean.split(/\n+/).forEach((line) => {
      if (!line.trim()) return;
      const paragraph = el("p");
      appendRichLine(paragraph, line.trim());
      container.appendChild(paragraph);
    });
  };

  // ---------- Interfaz ----------
  const root = el("div", "sitio-chat");
  const fab = el("button", "sitio-chat__fab", {
    type: "button",
    "aria-label": CFG.etiquetaBurbuja + ": abrir el asistente",
    "aria-expanded": "false",
    "aria-controls": "sitio-chat-panel",
  });
  fab.innerHTML =
    '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 3C6.9 3 3 6.5 3 11c0 2.2 1 4.2 2.6 5.6L5 21l4.1-2c.9.3 1.9.4 2.9.4 5.1 0 9-3.5 9-8s-3.9-8.4-9-8.4Z"/></svg>' +
    '<span class="sitio-chat__fab-label"></span>';
  fab.querySelector(".sitio-chat__fab-label").textContent = CFG.etiquetaBurbuja;

  const panel = el("section", "sitio-chat__panel", {
    id: "sitio-chat-panel",
    role: "dialog",
    tabindex: "-1",
    "aria-label": CFG.nombre,
  });
  panel.hidden = true;

  const header = el("header", "sitio-chat__header");
  const titleBox = el("div");
  const title = el("strong");
  title.textContent = CFG.nombre;
  const subtitle = el("span");
  subtitle.textContent = CFG.subtitulo;
  titleBox.append(title, subtitle);
  const closeButton = el("button", "sitio-chat__close", { type: "button", "aria-label": "Cerrar el asistente" });
  closeButton.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M6 6l12 12M18 6 6 18"/></svg>';
  header.append(titleBox, closeButton);

  const log = el("div", "sitio-chat__log", { role: "log", "aria-live": "polite", "aria-label": "Conversación" });
  const chips = el("div", "sitio-chat__chips");
  SUGGESTIONS.forEach((text) => {
    const chip = el("button", "sitio-chat__chip", { type: "button" });
    chip.textContent = text;
    chip.addEventListener("click", () => send(text));
    chips.appendChild(chip);
  });

  const form = el("form", "sitio-chat__form", { autocomplete: "off" });
  const input = el("input", "sitio-chat__input", {
    type: "text",
    maxlength: String(MAX_CHARS),
    placeholder: "Escribí tu consulta…",
    "aria-label": "Tu consulta",
    enterkeyhint: "send",
  });
  const sendButton = el("button", "sitio-chat__send", { type: "submit", "aria-label": "Enviar consulta" });
  sendButton.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="currentColor" d="M3.4 20.4 21 12 3.4 3.6 3.3 10l12.6 2-12.6 2z"/></svg>';
  form.append(input, sendButton);

  const note = el("p", "sitio-chat__note");
  const setMode = (active) => {
    note.textContent = active ? CFG.aclaracion : CFG.aclaracionBasica;
    subtitle.textContent = active ? CFG.subtitulo : "Modo de prueba: respuestas preparadas";
  };
  setMode(false);
  let checked = false;
  const checkMode = () => {
    if (checked) return;
    checked = true;
    fetch(API_URL).then((r) => r.ok ? r.json() : null).then((d) => setMode(Boolean(d && d.activa))).catch(() => setMode(false));
  };

  panel.append(header, log, chips, form, note);
  root.append(panel, fab);

  const addMessage = (role, text) => {
    const bubble = el("div", "sitio-chat__msg sitio-chat__msg--" + (role === "user" ? "user" : "bot"));
    if (role === "user") bubble.textContent = text;
    else renderRichText(bubble, text);
    log.appendChild(bubble);
    return bubble;
  };
  const scrollDown = () => {
    log.scrollTop = log.scrollHeight;
  };

  let typingNode = null;
  const showTyping = () => {
    typingNode = el("div", "sitio-chat__msg sitio-chat__msg--bot sitio-chat__typing", { role: "status", "aria-label": "El asistente está escribiendo" });
    typingNode.innerHTML = "<i></i><i></i><i></i>";
    log.appendChild(typingNode);
    scrollDown();
  };
  const hideTyping = () => {
    if (typingNode) typingNode.remove();
    typingNode = null;
  };

  const renderAll = () => {
    log.textContent = "";
    addMessage("assistant", WELCOME);
    state.messages.forEach((m) => addMessage(m.role, m.content));
    chips.hidden = state.messages.some((m) => m.role === "user");
    scrollDown();
  };

  let busy = false;
  const setBusy = (value) => {
    busy = value;
    input.disabled = value;
    sendButton.disabled = value;
    root.classList.toggle("is-busy", value);
  };

  async function send(rawText) {
    const text = String(rawText || "").trim().slice(0, MAX_CHARS);
    if (!text || busy) return;
    state.messages.push({ role: "user", content: text });
    state.messages = state.messages.slice(-MAX_STORED);
    addMessage("user", text);
    const inputHadFocus = document.activeElement === input;
    chips.hidden = true;
    input.value = "";
    save();
    setBusy(true);
    showTyping();

    let reply = FALLBACK;
    let sig;
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: state.messages.slice(-10) }),
        signal: AbortSignal.timeout(25000),
      });
      const data = await response.json().catch(() => null);
      if (data && typeof data.reply === "string" && data.reply.trim()) {
        reply = data.reply;
        sig = typeof data.sig === "string" ? data.sig : undefined;
        setMode(true);
      } else {
        reply = await prepared(text);
        setMode(false);
      }
    } catch (error) {
      reply = await prepared(text);
      setMode(false);
    }

    hideTyping();
    state.messages.push({ role: "assistant", content: reply, sig });
    state.messages = state.messages.slice(-MAX_STORED);
    addMessage("assistant", reply);
    save();
    setBusy(false);
    scrollDown();
    if (inputHadFocus || !mobileQuery.matches) input.focus();
  }

  // ---------- Abrir / cerrar ----------
  const mobileQuery = window.matchMedia("(max-width: 700px)");

  // En iPhone el teclado tapa la pantalla sin cambiar su tamaño: se ajusta el panel al área visible real.
  const viewport = window.visualViewport;
  const syncViewport = () => {
    if (!state.open || !mobileQuery.matches || !viewport) {
      ["--rc-vh", "--rc-top", "--rc-safe"].forEach((name) => panel.style.removeProperty(name));
      return;
    }
    const keyboardOpen = viewport.height < window.innerHeight - 120;
    panel.style.setProperty("--rc-vh", viewport.height + "px");
    panel.style.setProperty("--rc-top", viewport.offsetTop + "px");
    panel.style.setProperty("--rc-safe", keyboardOpen ? "0px" : "env(safe-area-inset-bottom)");
    scrollDown();
  };
  if (viewport) {
    viewport.addEventListener("resize", syncViewport);
    viewport.addEventListener("scroll", syncViewport);
  }
  input.addEventListener("focus", () => window.setTimeout(syncViewport, 250));
  const setOpen = (open, options) => {
    state.open = open;
    panel.hidden = !open;
    root.classList.toggle("is-open", open);
    fab.setAttribute("aria-expanded", String(open));
    fab.setAttribute("aria-label", CFG.etiquetaBurbuja + (open ? ": cerrar el asistente" : ": abrir el asistente"));
    document.documentElement.classList.toggle("sitio-chat-lock", open && mobileQuery.matches);
    syncViewport();
    if (open) {
      checkMode();
      scrollDown();
      // En celular el teclado no se abre solo: tapaba la conversación. Se abre cuando la persona toca el campo.
      if (!options || options.focus !== false) {
        if (mobileQuery.matches) panel.focus({ preventScroll: true });
        else input.focus();
      }
    } else if (options && options.returnFocus) {
      fab.focus();
    }
    save();
  };

  fab.addEventListener("click", () => setOpen(!state.open, { returnFocus: true }));
  closeButton.addEventListener("click", () => setOpen(false, { returnFocus: true }));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.open) setOpen(false, { returnFocus: true });
  });
  // Al tocar un link del sitio el asistente se cierra, para que se vea la página sugerida (y no se reabra al llegar).
  // Los links externos (WhatsApp, redes) abren en otra pestaña y el chat queda como estaba.
  log.addEventListener("click", (event) => {
    const anchor = event.target instanceof Element ? event.target.closest("a") : null;
    if (anchor && anchor.target !== "_blank") setOpen(false);
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    send(input.value);
  });

  renderAll();
  document.body.appendChild(root);
  // Cajas y botones de la página que abren el asistente.
  document.querySelectorAll("[data-chat-form]").forEach((box) => {
    box.hidden = false;
    box.addEventListener("submit", (event) => {
      event.preventDefault();
      const field = box.querySelector("input");
      if (!field.value.trim()) { field.focus(); return; }
      setOpen(true);
      send(field.value);
      field.value = "";
    });
  });
  document.querySelectorAll("[data-chat-open]").forEach((button) => {
    button.hidden = false;
    button.addEventListener("click", () => { setOpen(true); if (button.dataset.chatOpen) send(button.dataset.chatOpen); });
  });
  if (state.open) setOpen(true, { focus: false });
})();
