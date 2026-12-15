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

/** Aceita "#rrggbb", "rrggbb" ou "rgb(r, g, b)". */
function parseColor(value) {
  const rgb = String(value ?? "").match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) return `#${rgb.slice(1, 4).map((c) => Number(c).toString(16).padStart(2, "0")).join("")}`;
  return normalizeColor(value);
}

/** Mantém o campo HEX, o seletor de cor nativo e a barra de intensidade em sincronia. */
function activateColorPicker(root) {
  const text = root.querySelector('input[name="color"]');
  const picker = root.querySelector(".fiat-lux-color-picker");
  const alpha = root.querySelector('input[name="alpha"]');
  const alphaOut = root.querySelector(".fiat-lux-alpha-value");
  if (!text || !picker) return;

  // Digitar um HEX válido atualiza o seletor; campo vazio = luz sem cor.
  const fromText = () => {
    const hex = parseColor(text.value);
    if (hex) picker.value = hex;
    picker.classList.toggle("empty", !text.value.trim());
  };
  text.addEventListener("input", fromText);
  text.addEventListener("change", () => {
    const hex = parseColor(text.value);
    if (hex) text.value = hex;
    fromText();
  });

  // Escolher no seletor preenche o HEX.
  picker.addEventListener("input", () => {
    text.value = picker.value;
    picker.classList.remove("empty");
  });
  fromText();

  if (alpha && alphaOut) {
    const updateAlpha = () => (alphaOut.textContent = `${Math.round(Number(alpha.value) * 100)}%`);
    alpha.addEventListener("input", updateAlpha);
    updateAlpha();
  }
}

async function openRadiusDialog(tokenDoc) {
  const { bright, dim, color, alpha } = getConfig(tokenDoc);
  const units = tokenDoc.parent?.grid?.units || "";
  const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
  const esc = foundry.utils.escapeHTML ?? ((s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`));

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
          <input type="text" name="color" value="${esc(color ?? "")}" placeholder="#ffb347" spellcheck="false">
          <input type="color" class="fiat-lux-color-picker" value="${normalizeColor(color) ?? "#ffb347"}"
            data-tooltip="${t("FIAT-LUX.Dialog.Picker")}" aria-label="${t("FIAT-LUX.Dialog.Picker")}">
        </div>
      </div>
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
    render: (event, arg) => activateColorPicker(arg instanceof HTMLElement ? arg : arg.element),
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
