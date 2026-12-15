const MODULE_ID = "fiat-lux";

/* -------------------------------------------- */
/*  Configurações                               */
/* -------------------------------------------- */

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "bright", {
    name: "FIAT-LUX.Settings.Bright.Name",
    hint: "FIAT-LUX.Settings.Bright.Hint",
    scope: "world",
    config: true,
    type: Number,
    default: 6
  });

  game.settings.register(MODULE_ID, "dim", {
    name: "FIAT-LUX.Settings.Dim.Name",
    hint: "FIAT-LUX.Settings.Dim.Hint",
    scope: "world",
    config: true,
    type: Number,
    default: 12
  });

  game.settings.register(MODULE_ID, "color", {
    name: "FIAT-LUX.Settings.Color.Name",
    hint: "FIAT-LUX.Settings.Color.Hint",
    scope: "world",
    config: true,
    type: String,
    default: "#ffb347"
  });

  game.settings.register(MODULE_ID, "alpha", {
    name: "FIAT-LUX.Settings.Alpha.Name",
    hint: "FIAT-LUX.Settings.Alpha.Hint",
    scope: "world",
    config: true,
    type: Number,
    range: { min: 0, max: 1, step: 0.05 },
    default: 0.5
  });

  game.settings.register(MODULE_ID, "animation", {
    name: "FIAT-LUX.Settings.Animation.Name",
    hint: "FIAT-LUX.Settings.Animation.Hint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      none: "FIAT-LUX.Settings.Animation.None",
      torch: "FIAT-LUX.Settings.Animation.Torch",
      pulse: "FIAT-LUX.Settings.Animation.Pulse",
      flame: "FIAT-LUX.Settings.Animation.Flame"
    },
    default: "torch"
  });

  game.settings.register(MODULE_ID, "playersCanUse", {
    name: "FIAT-LUX.Settings.PlayersCanUse.Name",
    hint: "FIAT-LUX.Settings.PlayersCanUse.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  // v13+ entrega um HTMLElement; v12 entrega jQuery.
  Hooks.on("renderTokenHUD", (hud, html) => addHudButton(hud, html instanceof HTMLElement ? html : html[0]));

  // API para macros: game.modules.get("fiat-lux").api.toggle(token, { bright, dim })
  game.modules.get(MODULE_ID).api = { toggle: toggleLight, setRadius: saveRadius, isLit };
});

/* -------------------------------------------- */
/*  Estado guardado nas flags do token          */
/* -------------------------------------------- */

function getState(tokenDoc) {
  return tokenDoc.getFlag(MODULE_ID, "state") ?? {};
}

function isLit(tokenDoc) {
  return !!getState(tokenDoc).active;
}

/** Raio/cor configurados para este token, ou os padrões do mundo. */
function getConfig(tokenDoc) {
  const saved = getState(tokenDoc).config ?? {};
  return {
    bright: saved.bright ?? game.settings.get(MODULE_ID, "bright"),
    dim: saved.dim ?? game.settings.get(MODULE_ID, "dim"),
    color: saved.color ?? game.settings.get(MODULE_ID, "color"),
    alpha: saved.alpha ?? game.settings.get(MODULE_ID, "alpha")
  };
}

function normalizeColor(value) {
  const color = String(value ?? "").trim();
  if (!color) return null;
  const hex = color.startsWith("#") ? color : `#${color}`;
  return /^#[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : null;
}

function clampAlpha(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), 1) : game.settings.get(MODULE_ID, "alpha");
}

function buildLight({ bright, dim, color, alpha }) {
  const animation = game.settings.get(MODULE_ID, "animation");
  return {
    bright,
    dim: Math.max(dim, bright),
    angle: 360,
    color: normalizeColor(color),
    alpha: clampAlpha(alpha ?? game.settings.get(MODULE_ID, "alpha")),
    animation: { type: animation === "none" ? null : animation, speed: 3, intensity: 3 }
  };
}

/* -------------------------------------------- */
/*  Ações                                       */
/* -------------------------------------------- */

/** Tokens afetados: o do HUD mais os demais controlados que o usuário possui. */
function targetTokens(tokenDoc) {
  const docs = new Map([[tokenDoc.id, tokenDoc]]);
  for (const t of canvas.tokens.controlled) {
    if (t.document.isOwner && t.document.parent === tokenDoc.parent) docs.set(t.document.id, t.document);
  }
  return [...docs.values()];
}

function lightOnUpdate(tokenDoc, config) {
  const state = getState(tokenDoc);
  // Guarda a luz original só na primeira vez, para restaurar ao apagar.
  const previousLight = state.active ? state.previousLight : tokenDoc.light.toObject();
  return {
    _id: tokenDoc.id,
    light: buildLight(config),
    [`flags.${MODULE_ID}.state`]: { active: true, previousLight, config }
  };
}

function lightOffUpdate(tokenDoc) {
  const state = getState(tokenDoc);
  return {
    _id: tokenDoc.id,
    light: state.previousLight ?? { bright: 0, dim: 0 },
    [`flags.${MODULE_ID}.state`]: { active: false, previousLight: null, config: state.config ?? null }
  };
}

/**
 * Acende ou apaga a luz. Se `force` for informado, define o estado em vez de alternar.
 * `config` sobrescreve raio/cor (senão usa o salvo no token ou o padrão do mundo).
 */
async function toggleLight(tokenOrDoc, { force, config } = {}) {
  const tokenDoc = tokenOrDoc?.document ?? tokenOrDoc;
  if (!tokenDoc) return;
  const turnOn = force ?? !isLit(tokenDoc);
  const updates = targetTokens(tokenDoc).map((doc) =>
    turnOn ? lightOnUpdate(doc, { ...getConfig(doc), ...config }) : lightOffUpdate(doc)
  );
  await tokenDoc.parent.updateEmbeddedDocuments("Token", updates);
  return turnOn;
}

/** Salva o raio no token; se a luz estiver acesa (ou `light` for true), aplica na hora. */
async function saveRadius(tokenOrDoc, config, { light = false } = {}) {
  const tokenDoc = tokenOrDoc?.document ?? tokenOrDoc;
  const docs = targetTokens(tokenDoc);
  const updates = docs.map((doc) => {
    if (light || isLit(doc)) return lightOnUpdate(doc, config);
    return { _id: doc.id, [`flags.${MODULE_ID}.state`]: { ...getState(doc), config } };
  });
  await tokenDoc.parent.updateEmbeddedDocuments("Token", updates);
}

/* -------------------------------------------- */
/*  Diálogo de raio                             */
/* -------------------------------------------- */

/** Cores prontas para os casos mais comuns. */
const SWATCHES = [
  { color: "#ffb347", label: "FIAT-LUX.Swatch.Torch" },
  { color: "#ffd27f", label: "FIAT-LUX.Swatch.Candle" },
  { color: "#fff4d6", label: "FIAT-LUX.Swatch.Lantern" },
  { color: "#ff6a2b", label: "FIAT-LUX.Swatch.Fire" },
  { color: "#a8c8ff", label: "FIAT-LUX.Swatch.Moonlight" },
  { color: "#6ad7ff", label: "FIAT-LUX.Swatch.Arcane" },
  { color: "#8dff8a", label: "FIAT-LUX.Swatch.WillOWisp" },
  { color: "#c77dff", label: "FIAT-LUX.Swatch.Shadow" },
  { color: "#ff4d4d", label: "FIAT-LUX.Swatch.Infernal" }
];

function hsvToHex(h, s, v) {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return `#${[f(5), f(3), f(1)].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

function hexToHsv(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => c / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max };
}

/** Aceita "#rrggbb", "rrggbb" ou "rgb(r, g, b)" (formato que alguns navegadores devolvem no conta-gotas). */
function parseColor(value) {
  const rgb = String(value ?? "").match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) return `#${rgb.slice(1, 4).map((c) => Number(c).toString(16).padStart(2, "0")).join("")}`;
  return normalizeColor(value);
}

/** Desenha a roda: matiz no ângulo, saturação no raio, brilho máximo. */
function drawWheel(canvas) {
  const size = canvas.width;
  const r = size / 2;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - r;
      const dy = y + 0.5 - r;
      const d = Math.hypot(dx, dy);
      if (d > r) continue;
      const hex = hsvToHex((Math.atan2(dy, dx) * 180) / Math.PI + 360, d / r, 1);
      const n = parseInt(hex.slice(1), 16);
      const i = (y * size + x) * 4;
      img.data[i] = (n >> 16) & 255;
      img.data[i + 1] = (n >> 8) & 255;
      img.data[i + 2] = n & 255;
      img.data[i + 3] = Math.round(255 * Math.min(1, r - d)); // borda suave
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Liga a roda, o conta-gotas, as amostras e a barra de intensidade aos campos do formulário. */
function activateColorPicker(root, onResize) {
  const input = root.querySelector('input[name="color"]');
  const preview = root.querySelector(".fiat-lux-preview");
  const wheel = root.querySelector(".fiat-lux-wheel canvas");
  const marker = root.querySelector(".fiat-lux-wheel .marker");
  const alpha = root.querySelector('input[name="alpha"]');
  const alphaOut = root.querySelector(".fiat-lux-alpha-value");
  if (!input || !wheel) return;

  drawWheel(wheel);

  const sync = () => {
    const hex = parseColor(input.value);
    preview.style.backgroundColor = hex ?? "transparent";
    preview.classList.toggle("empty", !hex);
    preview.style.opacity = hex ? 0.35 + 0.65 * Number(alpha.value) : 1;
    marker.hidden = !hex;
    if (!hex) return;
    const { h, s } = hexToHsv(hex);
    const rad = (h * Math.PI) / 180;
    marker.style.left = `${50 + 50 * s * Math.cos(rad)}%`;
    marker.style.top = `${50 + 50 * s * Math.sin(rad)}%`;
    marker.style.backgroundColor = hex;
  };

  const setColor = (hex) => {
    input.value = hex;
    sync();
  };

  const pickAt = (event) => {
    const rect = wheel.getBoundingClientRect();
    const r = rect.width / 2;
    const dx = event.clientX - rect.left - r;
    const dy = event.clientY - rect.top - r;
    const s = Math.min(1, Math.hypot(dx, dy) / r);
    setColor(hsvToHex((Math.atan2(dy, dx) * 180) / Math.PI + 360, s, 1));
  };

  wheel.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    wheel.setPointerCapture(event.pointerId);
    pickAt(event);
  });
  wheel.addEventListener("pointermove", (event) => {
    if (wheel.hasPointerCapture(event.pointerId)) pickAt(event);
  });

  input.addEventListener("input", sync);
  input.addEventListener("change", () => {
    const hex = parseColor(input.value);
    if (hex) input.value = hex;
    sync();
  });

  root.querySelectorAll(".fiat-lux-swatch").forEach((swatch) =>
    swatch.addEventListener("click", () => setColor(swatch.dataset.color))
  );

  const dropper = root.querySelector(".fiat-lux-eyedropper");
  if (dropper) {
    if (!("EyeDropper" in window)) dropper.hidden = true;
    dropper.addEventListener("click", async () => {
      try {
        const { sRGBHex } = await new window.EyeDropper().open();
        const hex = parseColor(sRGBHex);
        if (hex) setColor(hex);
      } catch {
        // Usuário cancelou com Esc.
      }
    });
  }

  const updateAlpha = () => {
    alphaOut.textContent = `${Math.round(Number(alpha.value) * 100)}%`;
    sync();
  };
  alpha.addEventListener("input", updateAlpha);
  updateAlpha();

  root.querySelector(".fiat-lux-picker")?.addEventListener("toggle", () => onResize?.());
}

async function openRadiusDialog(tokenDoc) {
  const { bright, dim, color, alpha } = getConfig(tokenDoc);
  const units = tokenDoc.parent?.grid?.units || "";
  const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
  const esc = foundry.utils.escapeHTML ?? ((s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`));

  const swatches = SWATCHES.map(({ color: c, label }) => ({ c, label: esc(t(label)) })).map(
    (s) => `<button type="button" class="fiat-lux-swatch" data-color="${s.c}" data-tooltip="${s.label}"
      style="background-color: ${s.c}" aria-label="${s.label}"></button>`
  ).join("");

  const content = `
    <div class="fiat-lux-dialog">
      <div class="form-group">
        <label>${t("FIAT-LUX.Dialog.Bright")}</label>
        <input type="number" name="bright" value="${bright}" min="0" step="any" autofocus>
      </div>
      <div class="form-group">
        <label>${t("FIAT-LUX.Dialog.Dim")}</label>
        <input type="number" name="dim" value="${dim}" min="0" step="any">
      </div>
      <p class="hint">${t("FIAT-LUX.Dialog.Units", { units: esc(units) })}</p>
      <div class="form-group">
        <label>${t("FIAT-LUX.Dialog.Color")}</label>
        <div class="fiat-lux-color-row">
          <span class="fiat-lux-preview"></span>
          <input type="text" name="color" value="${esc(color ?? "")}" placeholder="#ffb347" spellcheck="false">
          <button type="button" class="fiat-lux-eyedropper" data-tooltip="${t("FIAT-LUX.Dialog.Eyedropper")}"
            aria-label="${t("FIAT-LUX.Dialog.Eyedropper")}"><i class="fas fa-eye-dropper"></i></button>
        </div>
      </div>
      <details class="fiat-lux-picker">
        <summary>${t("FIAT-LUX.Dialog.Wheel")}</summary>
        <div class="fiat-lux-picker-body">
          <div class="fiat-lux-wheel">
            <canvas width="180" height="180"></canvas>
            <span class="marker"></span>
          </div>
          <div class="fiat-lux-swatches">${swatches}</div>
        </div>
      </details>
      <div class="form-group">
        <label>${t("FIAT-LUX.Dialog.Alpha")}</label>
        <div class="fiat-lux-alpha-row">
          <input type="range" name="alpha" value="${alpha}" min="0" max="1" step="0.05">
          <span class="fiat-lux-alpha-value"></span>
        </div>
      </div>
    </div>`;

  const read = (button) => {
    const form = button.form;
    return {
      bright: Number(form.elements.bright.value),
      dim: Number(form.elements.dim.value),
      color: parseColor(form.elements.color.value) ?? "",
      alpha: clampAlpha(form.elements.alpha.value)
    };
  };

  const result = await foundry.applications.api.DialogV2.wait({
    window: { title: t("FIAT-LUX.Dialog.Title"), icon: "fas fa-lightbulb" },
    content,
    rejectClose: false,
    // v13 passa o diálogo; v12 passa o elemento.
    render: (event, arg) => {
      const app = arg instanceof HTMLElement ? null : arg;
      const root = app?.element ?? arg;
      activateColorPicker(root, () => app?.setPosition({ height: "auto" }));
    },
    buttons: [
      { action: "light", label: t("FIAT-LUX.Dialog.Apply"), icon: "fas fa-lightbulb", default: true,
        callback: (event, button) => ({ action: "light", config: read(button) }) },
      { action: "save", label: t("FIAT-LUX.Dialog.Save"), icon: "fas fa-save",
        callback: (event, button) => ({ action: "save", config: read(button) }) }
    ]
  });
  if (!result?.config) return;

  const { config } = result;
  if (![config.bright, config.dim].every((n) => Number.isFinite(n) && n >= 0)) {
    ui.notifications.warn(t("FIAT-LUX.InvalidRadius"));
    return;
  }
  await saveRadius(tokenDoc, config, { light: result.action === "light" });
}

/* -------------------------------------------- */
/*  Botão no HUD                                */
/* -------------------------------------------- */

function addHudButton(hud, html) {
  const tokenDoc = hud.object?.document;
  if (!html || !tokenDoc?.isOwner) return;
  if (!game.user.isGM && !game.settings.get(MODULE_ID, "playersCanUse")) return;

  const column = html.querySelector(".col.left") ?? html.querySelector(".col.right");
  if (!column || column.querySelector(".fiat-lux-toggle")) return;

  const isV13 = (game.release?.generation ?? 12) >= 13;
  const button = document.createElement(isV13 ? "button" : "div");
  if (isV13) button.type = "button";
  button.className = "control-icon fiat-lux-toggle";
  button.classList.toggle("active", isLit(tokenDoc));
  button.dataset.tooltip = game.i18n.localize("FIAT-LUX.Button");
  button.innerHTML = `<i class="fas fa-lightbulb"></i>`;

  button.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopPropagation();
    const lit = await toggleLight(tokenDoc);
    button.classList.toggle("active", !!lit);
  });

  button.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    event.stopPropagation();
    openRadiusDialog(tokenDoc);
  });

  column.append(button);
}
