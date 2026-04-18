// Prevent duplicate injection
if (!document.getElementById("eno-assistant-banner")) {

  // =========================
  // FIREFOX / CHROME COMPAT
  // =========================
  function storageGet(keys) {
    return new Promise(resolve => {
      if (typeof browser !== "undefined" && browser.storage)
        browser.storage.local.get(keys).then(resolve);
      else
        chrome.storage.local.get(keys, resolve);
    });
  }
  function storageSet(obj) {
    return new Promise(resolve => {
      if (typeof browser !== "undefined" && browser.storage)
        browser.storage.local.set(obj).then(resolve);
      else
        chrome.storage.local.set(obj, resolve);
    });
  }

  // =========================
  // CONSTANTS
  // =========================
  const MAX_RETRIES = 3;
  const IDLE_TIMEOUT = 30000; // 30s — watchdog triggers reload if stuck
  const RESUME_DELAY = 1500;  // 1.5s grace after page reload before resuming

  // =========================
  // UI INJECTION
  // =========================
  const banner = document.createElement("div");
  banner.id = "eno-assistant-banner";
  Object.assign(banner.style, {
    position: "fixed", top: "0", left: "0", width: "100%",
    background: "linear-gradient(90deg,#0055aa,#0072CE)",
    color: "white", zIndex: "9999", padding: "7px 10px",
    textAlign: "center", fontFamily: "Arial,sans-serif", fontSize: "13px",
    letterSpacing: "0.3px", userSelect: "none"
  });
  banner.innerHTML = `<b>⚡ Eno Assistant</b> <span id="runningDot" style="display:none;margin-left:8px;">
    <span style="display:inline-block;width:8px;height:8px;border-radius:50%;
      background:#4cff91;box-shadow:0 0 6px #4cff91;animation:enoPulse 1s infinite alternate;
      vertical-align:middle;"></span> Running
  </span>`;
  document.body.appendChild(banner);

  // Pulse animation
  const styleEl = document.createElement("style");
  styleEl.textContent = `
    @keyframes enoPulse { from{opacity:1} to{opacity:0.3} }
    #eno-assistant-popup input[type=range] { accent-color:#0072CE; }
    .eno-btn {
      border:none;border-radius:7px;padding:7px 10px;cursor:pointer;
      font-size:12px;font-weight:bold;transition:opacity .15s;
    }
    .eno-btn:hover { opacity:0.85; }
    .eno-btn:active { opacity:0.7; }
  `;
  document.head.appendChild(styleEl);

  const panel = document.createElement("div");
  panel.id = "eno-assistant-popup";
  Object.assign(panel.style, {
    position: "fixed", top: "42px", right: "20px",
    background: "white", border: "2px solid #0072CE",
    borderRadius: "12px", boxShadow: "0 4px 18px rgba(0,100,200,0.18)",
    zIndex: "10000", width: "320px", padding: "12px",
    fontFamily: "Arial,sans-serif", fontSize: "13px",
    transition: "height .2s ease", overflow: "hidden"
  });

  panel.innerHTML = `
    <!-- DRAG HANDLE + MINIMIZE -->
    <div id="enoHandle" style="
      display:flex;align-items:center;justify-content:space-between;
      cursor:grab;padding:2px 0 8px;user-select:none;
    ">
      <span style="font-size:11px;color:#aaa;">⠿ drag to move</span>
      <button id="enoMinimize" class="eno-btn" style="
        background:#f0f4ff;color:#0072CE;padding:3px 10px;font-size:11px;font-weight:normal;
      ">▲ Minimize</button>
    </div>

    <!-- COLLAPSIBLE BODY -->
    <div id="enoBody">

      <!-- STATUS BAR -->
      <div id="statusBar" style="
        background:#f0f7ff;border:1px solid #b3d4f5;border-radius:7px;
        padding:7px 10px;margin-bottom:8px;font-size:12px;color:#0055aa;
        min-height:30px;word-break:break-word;line-height:1.5;
        transition:background .3s,border-color .3s,color .3s;
      ">Ready</div>

      <!-- COUNTDOWN -->
      <div id="countdownBar" style="
        text-align:center;font-size:11px;color:#888;margin-bottom:6px;
        min-height:16px;
      "></div>

      <!-- LIVE COUNT + DAILY LIMIT -->
      <div style="margin-bottom:8px;font-size:12px;color:#333;font-weight:bold;">
        🃏 Cards on page: <span id="liveCount">—</span>
      </div>

      <!-- SESSION STATS -->
      <div id="sessionStats" style="
        background:#f9f9f9;border:1px solid #eee;border-radius:6px;
        padding:5px 10px;margin-bottom:10px;font-size:11px;color:#666;
        display:flex;gap:12px;flex-wrap:wrap;
      ">
        <span>🗑 Deleted: <b id="statDeleted">0</b></span>
        <span>✨ Created: <b id="statCreated">0</b></span>
        <span>💳 Captured: <b id="statCaptured">0</b></span>
        <span>🔄 Retries: <b id="statRetries">0</b></span>
      </div>

      <hr style="border:0;border-top:1px solid #e8f0fe;margin:0 0 10px;">

      <!-- ══════════ DELETE ══════════ -->
      <div style="font-weight:bold;color:#b71c1c;margin-bottom:6px;font-size:13px;">🗑️ Delete Loop</div>

      <div style="display:flex;gap:6px;margin-bottom:6px;">
        <button id="startDelete" class="eno-btn" style="flex:1;background:#d32f2f;color:white;">▶ Start</button>
        <button id="stopDelete"  class="eno-btn" style="flex:1;background:#757575;color:white;">⏹ Stop</button>
      </div>

      <label style="font-size:11px;color:#666;">Delay between actions</label>
      <input type="range" id="delaySlider" min="1" max="10" value="2" style="width:100%;margin:2px 0;">
      <div style="display:flex;justify-content:space-between;font-size:11px;color:#999;">
        <span>1s</span><span id="delayValue" style="color:#333;font-weight:bold;">2s</span><span>10s</span>
      </div>

      <hr style="border:0;border-top:1px solid #e8f0fe;margin:10px 0;">

      <!-- ══════════ CREATE ══════════ -->
      <div style="font-weight:bold;color:#1565c0;margin-bottom:6px;font-size:13px;">✨ Create Loop</div>

      <div style="display:flex;gap:6px;margin-bottom:6px;">
        <button id="startCreate" class="eno-btn" style="flex:1;background:#1565c0;color:white;">▶ Start</button>
        <button id="stopCreate"  class="eno-btn" style="flex:1;background:#757575;color:white;">⏹ Stop</button>
      </div>

      <label style="font-size:11px;color:#666;">Delay between actions</label>
      <input type="range" id="delaySliderCreate" min="1" max="10" value="2" style="width:100%;margin:2px 0;">
      <div style="display:flex;justify-content:space-between;font-size:11px;color:#999;">
        <span>1s</span><span id="delayValueCreate" style="color:#333;font-weight:bold;">2s</span><span>10s</span>
      </div>

      <div style="margin-top:8px;font-size:11px;color:#666;margin-bottom:4px;">Nickname mode</div>
      <div style="display:flex;gap:14px;margin-bottom:8px;">
        <label style="display:flex;align-items:center;gap:4px;cursor:pointer;font-size:12px;">
          <input type="radio" name="nickMode" value="blank" checked> Blank
        </label>
        <label style="display:flex;align-items:center;gap:4px;cursor:pointer;font-size:12px;">
          <input type="radio" name="nickMode" value="numbered"> Numbered (1–20)
        </label>
      </div>

      <!-- PROGRESS BAR (numbered mode only) -->
      <div id="progressWrap" style="display:none;margin-bottom:8px;">
        <div style="display:flex;justify-content:space-between;font-size:11px;color:#555;margin-bottom:3px;">
          <span>Progress</span><span id="progressLabel">0 / 20</span>
        </div>
        <div style="background:#e8f0fe;border-radius:20px;height:10px;overflow:hidden;">
          <div id="progressBar" style="
            height:100%;width:0%;background:linear-gradient(90deg,#1565c0,#42a5f5);
            border-radius:20px;transition:width .4s ease;
          "></div>
        </div>
      </div>

      <!-- AUTO-EXPORT TOGGLE -->
      <label style="
        display:flex;align-items:center;gap:6px;font-size:12px;
        color:#555;margin-bottom:8px;cursor:pointer;
      ">
        <input type="checkbox" id="autoExport"> Auto-export when loop finishes
      </label>

      <!-- EXPORT / CLEAR -->
      <button id="exportCreate" class="eno-btn" style="
        width:100%;background:#0072CE;color:white;margin-bottom:5px;
      ">💾 Export Captured Cards (.txt)</button>

      <button id="clearCapture" class="eno-btn" style="
        width:100%;background:#f5f5f5;color:#666;border:1px solid #ddd;font-weight:normal;
      ">🗑 Clear captured cards from storage</button>

      <hr style="border:0;border-top:1px solid #e8f0fe;margin:10px 0;">

      <div style="font-size:10px;color:#ccc;text-align:center;letter-spacing:0.3px;">
        116 Eno Assistant vSafe · 2026-03-14
      </div>

    </div><!-- /enoBody -->
  `;
  document.body.appendChild(panel);

  // =========================
  // DRAG TO MOVE
  // =========================
  (function makeDraggable() {
    const handle = document.getElementById("enoHandle");
    let dragging = false, ox = 0, oy = 0;

    handle.addEventListener("mousedown", e => {
      dragging = true;
      ox = e.clientX - panel.getBoundingClientRect().left;
      oy = e.clientY - panel.getBoundingClientRect().top;
      handle.style.cursor = "grabbing";
      e.preventDefault();
    });
    document.addEventListener("mousemove", e => {
      if (!dragging) return;
      panel.style.left = (e.clientX - ox) + "px";
      panel.style.top = (e.clientY - oy) + "px";
      panel.style.right = "auto";
    });
    document.addEventListener("mouseup", () => {
      dragging = false;
      handle.style.cursor = "grab";
    });
  })();

  // =========================
  // MINIMIZE
  // =========================
  let minimized = false;
  document.getElementById("enoMinimize").addEventListener("click", () => {
    minimized = !minimized;
    const body = document.getElementById("enoBody");
    const btn = document.getElementById("enoMinimize");
    body.style.display = minimized ? "none" : "block";
    btn.textContent = minimized ? "▼ Expand" : "▲ Minimize";
    panel.style.borderRadius = minimized ? "10px" : "12px";
  });

  // =========================
  // SELECTORS
  // =========================
  const SEL = {
    totalCount: [".c1-ease-virtual-cards-manager__view-count-container", '[data-e2e="virtual-cards-count"]'],
    row0: ["#c1-ease-table-row-0", '[data-e2e="virtual-cards-manager-table-row"]'],
    manageButtonInRow: [
      '[data-e2e="virtual-cards-table-manage-icon"]',
      ".c1-ease-commerce-virtual-cards-manager__manage-token-button",
      "gds-button[appearance='critical']",
      "gds-button[icon='more-vert']",
      "button[aria-label='Manage']"
    ],
    menuItems: [
      '[data-e2e="virtual-cards-table-manage-icon-menu-item"]',
      ".c1-ease-contextual__menu-item",
      ".c1-ease-dropdown-menu-item",
      "gds-menu-item"
    ],
    deleteFormButton: [
      '[data-e2e="manage-virtual-card-edit-form-bound-delete-button"]'
    ],
    deleteConfirmButton: [
      '[data-e2e="manage-virtual-card-delete-confirmation-delete-button"]'
    ],
    errorDialog: ['[data-e2e="manage-virtual-card-error"]'],
    errorAccept: ['[data-e2e="manage-virtual-card-error-accept-button"]'],
    dialogClose: ['button[aria-label="Close Dialog"]', "button[c1easedialogclose]"],
    dialogTitle: [".c1-ease-dialog-title div", ".c1-ease-dialog-title"],
    maxLimitButton: ['[data-e2e="c1-ease-commerce-create-virtual-card-daily-limit-button"]'],
    createOpenButton: ['[data-e2e="virtual-cards-manager-create-button"]'],
    nicknameInput: ['[data-e2e="create-virtual-card-nickname"]', 'input[formcontrolname="nickname"]'],
    createSubmitButton: ['[data-e2e="create-virtual-card-create-submit-button"]'],
    panValue: [".vcNumber", '[data-e2e="virtual-card-number"]'],
    cvvValue: [".vcCVV", '[data-e2e="virtual-card-cvv"]']
  };

  // =========================
  // STATE
  // =========================
  const state = {
    stopDelete: true,
    stopCreate: true,
    deletedCount: 0,
    createdCount: 0,
    totalRetries: 0,
    capturedCards: [],
    lastActionAt: Date.now()
  };

  // =========================
  // CORE HELPERS
  // =========================
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // Countdown display in status bar gap
  async function waitWithCountdown(ms) {
    const secs = Math.ceil(ms / 1000);
    const cd = document.getElementById("countdownBar");
    for (let i = secs; i > 0; i--) {
      if (cd) cd.textContent = `Next action in ${i}s…`;
      await wait(Math.min(1000, ms - (secs - i) * 1000));
    }
    if (cd) cd.textContent = "";
  }

  // Status bar with colour coding
  function setStatus(text, level = "info") {
    // level: "info" | "ok" | "warn" | "error"
    const el = document.getElementById("statusBar");
    if (!el) return;
    const styles = {
      info: { bg: "#f0f7ff", border: "#b3d4f5", color: "#0055aa" },
      ok: { bg: "#f0fff4", border: "#86efac", color: "#166534" },
      warn: { bg: "#fffbeb", border: "#fcd34d", color: "#92400e" },
      error: { bg: "#fff1f2", border: "#fca5a5", color: "#991b1b" }
    };
    const s = styles[level] || styles.info;
    el.style.background = s.bg;
    el.style.borderColor = s.border;
    el.style.color = s.color;
    el.textContent = text;
  }

  function toast(text, color = "#1a1a1a") {
    const div = document.createElement("div");
    div.textContent = text;
    Object.assign(div.style, {
      position: "fixed", top: "8px", left: "50%",
      transform: "translateX(-50%)",
      background: color, color: "#fff",
      padding: "8px 18px", borderRadius: "8px",
      fontSize: "13px", zIndex: "10002",
      boxShadow: "0 3px 10px rgba(0,0,0,0.35)",
      maxWidth: "80vw", textAlign: "center",
      pointerEvents: "none"
    });
    document.body.appendChild(div);
    setTimeout(() => div.remove(), 3000);
  }

  function setRunningIndicator(on) {
    document.getElementById("runningDot").style.display = on ? "inline" : "none";
  }

  function updateLiveCount() {
    const el = findFirst(SEL.totalCount);
    const text = (el?.innerText || "").trim();
    const match = text.match(/of\s+(\d+)\s+virtual cards/i) || text.match(/(\d+)/);
    const count = match ? parseInt(match[1], 10) : null;
    const lc = document.getElementById("liveCount");
    if (lc) lc.textContent = count !== null ? count : "—";
    return count;
  }

  function updateStats() {
    document.getElementById("statDeleted").textContent = state.deletedCount;
    document.getElementById("statCreated").textContent = state.createdCount;
    document.getElementById("statCaptured").textContent = state.capturedCards.length;
    document.getElementById("statRetries").textContent = state.totalRetries;
  }

  function updateCaptureUI() {
    updateStats();
  }

  function updateProgress(current, total) {
    const wrap = document.getElementById("progressWrap");
    const bar = document.getElementById("progressBar");
    const lbl = document.getElementById("progressLabel");
    if (total === Infinity || total === 0) { if (wrap) wrap.style.display = "none"; return; }
    if (wrap) wrap.style.display = "block";
    const pct = Math.round((current / total) * 100);
    if (bar) bar.style.width = pct + "%";
    if (lbl) lbl.textContent = `${current} / ${total}`;
  }

  // =========================
  // SHADOW DOM HELPERS
  // =========================
  function deepQuery(sel, root = document) {
    const hit = root.querySelector(sel);
    if (hit) return hit;
    for (const n of root.querySelectorAll("*")) {
      if (n.shadowRoot) { const r = deepQuery(sel, n.shadowRoot); if (r) return r; }
    }
    return null;
  }
  function deepQueryAll(sel, root = document, acc = []) {
    acc.push(...root.querySelectorAll(sel));
    for (const n of root.querySelectorAll("*")) {
      if (n.shadowRoot) deepQueryAll(sel, n.shadowRoot, acc);
    }
    return acc;
  }
  function deepQueryByText(tag, text, root = document) {
    const term = text.toLowerCase();
    const candidates = deepQueryAll(tag, root);
    for (const c of candidates) {
      if ((c.textContent || "").toLowerCase().includes(term)) return c;
    }
    return null;
  }
  function findFirst(selectors, root = document) {
    for (const s of selectors) { const el = deepQuery(s, root); if (el) return el; }
    return null;
  }
  function findAll(selectors, root = document) {
    for (const s of selectors) { const els = deepQueryAll(s, root); if (els.length) return els; }
    return [];
  }
  async function waitForEl(selectors, { timeout = 10000, interval = 200, visible = false } = {}) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const el = findFirst(selectors);
      if (el) {
        if (!visible) return el;
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return el;
      }
      await wait(interval);
    }
    return null;
  }

  function safeClick(el) {
    if (!el) return false;
    try { el.scrollIntoView({ block: "center", behavior: "instant" }); } catch { }
    el.click();
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    state.lastActionAt = Date.now();
    return true;
  }

  function clickGdsButton(host) {
    return safeClick(host);
  }

  function setNativeValue(el, value) {
    if (!el) return;
    const proto = Object.getPrototypeOf(el);
    const desc = Object.getOwnPropertyDescriptor(proto, "value");
    if (desc?.set) desc.set.call(el, value); else el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // =========================
  // DIALOG HELPERS
  // =========================
  function getDialogTitle() {
    return (findFirst(SEL.dialogTitle)?.textContent || "").trim();
  }
  function isMaxReachedError() {
    return getDialogTitle() === "You've reached the max" || !!findFirst(SEL.maxLimitButton);
  }
  function isErrorDialog() {
    return getDialogTitle() === "Something went wrong" || !!findFirst(SEL.errorDialog);
  }
  function isSuccessDialog() {
    const title = getDialogTitle().toLowerCase();
    const bodyText = (document.body.innerText || "").toLowerCase();
    return title === "success" || title.includes("deleted") || bodyText.includes("card has been deleted");
  }

  async function dismissDialog(delayAfter = 500) {
    const maxOk = findFirst(SEL.maxLimitButton);
    const ok = findFirst(SEL.errorAccept);
    const close = findFirst(SEL.dialogClose);
    const gdsClose = deepQuery("gds-button[icon='close']");
    
    if (maxOk) safeClick(maxOk);
    else if (ok) safeClick(ok);
    else if (gdsClose) safeClick(gdsClose);
    else if (close) safeClick(close);
    else {
      // Last resort: click outside or press Escape
      document.body.click();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    }
    await wait(delayAfter);
  }

  // =========================
  // STORAGE HELPERS
  // =========================
  async function persistCapture() {
    await storageSet({ enoCapturedCards: state.capturedCards });
  }
  async function saveRunState(mode, delay, nickMode = "blank") {
    await storageSet({ enoRunState: { mode, delay, nickMode } });
  }
  async function clearRunState() {
    await storageSet({ enoRunState: null });
  }

  // =========================
  // PRE-FLIGHT CHECK
  // =========================
  async function preFlightCheck(mode) {
    setStatus("Running pre-flight check…", "info");
    await wait(600);

    if (mode === "delete") {
      const row = findFirst(SEL.row0);
      if (!row) {
        const total = updateLiveCount();
        if (total === 0) {
          setStatus("⚠️ No cards found on page — nothing to delete.", "warn");
          toast("No cards to delete", "#e65100");
          return false;
        }
        setStatus("⚠️ Cards exist but table not rendered yet — try again in a moment.", "warn");
        return false;
      }
      setStatus("Pre-flight OK ✓ — starting delete loop", "ok");
      return true;
    }

    if (mode === "create") {
      const btn = findFirst(SEL.createOpenButton);
      if (!btn) {
        setStatus("⚠️ Create button not found — is this the right page?", "warn");
        toast("Create button not found on page", "#e65100");
        return false;
      }
      setStatus("Pre-flight OK ✓ — starting create loop", "ok");
      return true;
    }

    return true;
  }

  // =========================
  // IDLE WATCHDOG
  // =========================
  let watchdogTimer = null;

  function startWatchdog(mode, delay, nickMode) {
    clearWatchdog();
    watchdogTimer = setInterval(async () => {
      const idle = Date.now() - state.lastActionAt;
      if (idle > IDLE_TIMEOUT) {
        clearWatchdog();
        await persistCapture();
        await saveRunState(mode, delay, nickMode);
        toast(`⚠️ Idle for ${Math.round(idle / 1000)}s — reloading`, "#b71c1c");
        setStatus("Watchdog triggered — reloading…", "error");
        await wait(500);
        location.reload();
      }
    }, 5000);
  }

  function clearWatchdog() {
    if (watchdogTimer) { clearInterval(watchdogTimer); watchdogTimer = null; }
  }

  // =========================
  // EXPORT
  // =========================
  function exportCaptured(silent = false) {
    if (!state.capturedCards.length) {
      if (!silent) toast("No captured cards to export", "#555");
      return;
    }
    const lines = state.capturedCards.map(
      (c, i) => `${i + 1}. Nickname: ${c.nickname} | PAN: ${c.pan} | CVV: ${c.cvv}`
    );
    const blob = new Blob([lines.join("\n") + "\n"], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `eno_cards_${new Date().toISOString().replace(/[:.]/g, "-")}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    if (!silent) toast(`Exported ${state.capturedCards.length} card(s) ✓`, "#2e7d32");
  }

  function maybeAutoExport() {
    if (document.getElementById("autoExport")?.checked) exportCaptured(true);
  }

  // =========================
  // RESTORE ON LOAD
  // =========================
  storageGet(["enoCapturedCards", "enoRunState"]).then(data => {
    if (Array.isArray(data.enoCapturedCards) && data.enoCapturedCards.length) {
      state.capturedCards = data.enoCapturedCards;
      updateCaptureUI();
    }

    const rs = data.enoRunState;
    if (rs && rs.mode) {
      setTimeout(() => {
        if (rs.mode === "delete") {
          setStatus("↺ Auto-resuming delete loop…", "warn");
          toast("↺ Resuming delete loop", "#d32f2f");
          deleteLoop(rs.delay);
        } else if (rs.mode === "create") {
          setStatus("↺ Auto-resuming create loop…", "warn");
          toast("↺ Resuming create loop", "#1565c0");
          createLoop(rs.delay, rs.nickMode);
        }
      }, RESUME_DELAY);
    } else {
      setStatus("Ready — choose a mode and press Start", "info");
      if (state.capturedCards.length)
        setStatus(`↺ Restored ${state.capturedCards.length} card(s) — ready`, "ok");
    }
  });

  // =========================
  // DELETE LOOP
  // =========================
  async function deleteLoop(delay) {
    state.stopDelete = false;
    setRunningIndicator(true);
    startWatchdog("delete", delay);
    state.lastActionAt = Date.now();

    let consecutiveFails = 0;

    while (!state.stopDelete) {
      updateLiveCount();

      // 1 ── Wait for row 0
      const row = await waitForEl(SEL.row0, { timeout: 8000, visible: true, interval: 400 });

      if (!row) {
        const total = updateLiveCount();
        if (total === null || total > 0) {
          await saveRunState("delete", delay);
          setStatus("Row not visible — reloading…", "warn");
          toast("Row not visible — reloading", "#e65100");
          await wait(800);
          location.reload();
          return;
        }
        await clearRunState();
        toast("✅ All cards deleted!", "#2e7d32");
        setStatus(`All cards deleted ✓ — ${state.deletedCount} removed this session`, "ok");
        maybeAutoExport();
        state.stopDelete = true;
        break;
      }

      // 2 ── Manage ⋮ button
      const manageBtn = findFirst(SEL.manageButtonInRow, row);
      if (!manageBtn) {
        consecutiveFails++;
        setStatus(`Manage button not found (attempt ${consecutiveFails}/${MAX_RETRIES})`, "warn");
        if (consecutiveFails >= MAX_RETRIES) {
          await saveRunState("delete", delay);
          setStatus("Max retries hit — reloading…", "error");
          toast("Max retries — reloading", "#b71c1c");
          await wait(800);
          location.reload();
          return;
        }
        state.totalRetries++;
        updateStats();
        await waitWithCountdown(delay);
        continue;
      }

      safeClick(manageBtn);
      await wait(2000);  // was 1000 — give the edit form time to fully render
      setStatus("Waiting for delete form button…", "info");

      // Step 3a — click "Delete virtual card" in the edit form (~1s for it to appear)
      const formDeleteBtn = await waitForEl(SEL.deleteFormButton, { timeout: 5000, visible: true, interval: 400 });
      if (!formDeleteBtn) {
        consecutiveFails++;
        state.totalRetries++;
        updateStats();
        setStatus(`Form delete button not found (attempt ${consecutiveFails}/${MAX_RETRIES})`, "warn");
        if (consecutiveFails >= MAX_RETRIES) {
          await saveRunState("delete", delay);
          setStatus("Max retries — reloading…", "error");
          await wait(800); location.reload(); return;
        }
        await dismissDialog();
        await waitWithCountdown(delay);
        continue;
      }

      safeClick(formDeleteBtn);
      setStatus("Clicked 'Delete virtual card' — waiting for confirmation dialog…", "info");
      await wait(2000);   // was 1200 — confirmation dialog needs more time to animate in

      // Step 3b — click the final "Delete" confirmation button
      let confirmBtn = await waitForEl(SEL.deleteConfirmButton, { timeout: 8000, visible: true, interval: 400 });

      if (!confirmBtn) {
        consecutiveFails++;
        state.totalRetries++;
        updateStats();
        setStatus(`Confirm button not found (attempt ${consecutiveFails}/${MAX_RETRIES})`, "error");
        if (consecutiveFails >= MAX_RETRIES) {
          await saveRunState("delete", delay);
          setStatus("Max retries — reloading…", "error");
          await wait(800); location.reload(); return;
        }
        await dismissDialog();
        await waitWithCountdown(delay);
        continue;
      }

      setStatus("Clicking final confirm Delete…", "info");
      safeClick(confirmBtn);
      await wait(3000);  // was 2000 — give the server time to process deletion before polling

      // 5 ── Outcome
      const end = Date.now() + 12000;
      let outcome = "timeout";
      while (Date.now() < end) {
        if (isErrorDialog()) { outcome = "error"; break; }
        if (isSuccessDialog()) { outcome = "success"; break; }
        await wait(500);
      }

      if (outcome === "success") {
        consecutiveFails = 0;
        state.deletedCount++;
        updateStats();
        setStatus(`Deleted card #${state.deletedCount} ✓`, "ok");
        await dismissDialog(400);
        updateLiveCount();
        await waitWithCountdown(delay);

      } else if (outcome === "error") {
        state.totalRetries++;
        updateStats();
        await saveRunState("delete", delay);
        setStatus("Something went wrong — reloading…", "error");
        toast("Error dialog detected — reloading", "#b71c1c");
        await dismissDialog(500);
        await wait(800);
        location.reload();
        return;

      } else {
        await saveRunState("delete", delay);
        setStatus("Timed out — reloading…", "error");
        toast("Timed out — reloading", "#e65100");
        await wait(800); location.reload(); return;
      }
    }

    clearWatchdog();
    setRunningIndicator(false);
    if (state.stopDelete) {
      await clearRunState();
      setStatus(`Delete stopped — ${state.deletedCount} deleted this session`, "info");
    }
  }

  // =========================
  // CREATE LOOP
  // =========================
  async function createLoop(delay, nickMode) {
    state.stopCreate = false;
    setRunningIndicator(true);
    startWatchdog("create", delay, nickMode);
    state.lastActionAt = Date.now();

    const TARGET = nickMode === "numbered" ? 20 : Infinity;
    let iteration = 0;
    let cardFails = 0;  // consecutive failures for current card

    document.getElementById("createTarget").textContent =
      nickMode === "numbered" ? " / 20" : "";
    updateProgress(0, TARGET);

    while (!state.stopCreate && iteration < TARGET) {
      updateLiveCount();

      // 1 ── Open create dialog
      const openBtn = await waitForEl(SEL.createOpenButton, { timeout: 6000, visible: true });
      if (!openBtn) {
        cardFails++;
        state.totalRetries++;
        updateStats();
        setStatus(`Create button not found (attempt ${cardFails}/${MAX_RETRIES})`, "warn");
        if (cardFails >= MAX_RETRIES) {
          await persistCapture();
          await saveRunState("create", delay, nickMode);
          setStatus("Max retries — reloading…", "error");
          await wait(800); location.reload(); return;
        }
        await waitWithCountdown(delay);
        continue;
      }

      safeClick(openBtn);
      setStatus("Opened create dialog…", "info");
      await wait(Math.max(delay, 700));

      // 2 ── Fill nickname
      const nickInput = await waitForEl(SEL.nicknameInput, { timeout: 5000, visible: true });
      if (nickInput) {
        setNativeValue(nickInput, nickMode === "numbered" ? String(iteration + 1) : "");
      }
      await wait(350);

      // 3 ── Submit (gds-button shadow DOM click)
      const submitHost = await waitForEl(SEL.createSubmitButton, { timeout: 5000, visible: true });
      if (!submitHost) {
        cardFails++;
        state.totalRetries++;
        updateStats();
        setStatus(`Submit button not found (attempt ${cardFails}/${MAX_RETRIES})`, "warn");
        if (cardFails >= MAX_RETRIES) {
          await persistCapture();
          await saveRunState("create", delay, nickMode);
          setStatus("Max retries — reloading…", "error");
          await dismissDialog();
          await wait(800); location.reload(); return;
        }
        await dismissDialog();
        await waitWithCountdown(delay);
        continue;
      }

      clickGdsButton(submitHost);
      setStatus("Submitted — waiting for outcome…", "info");

      // 4 ── Poll outcome — max-reached FIRST
      const end = Date.now() + 12000;
      let outcome = "timeout";
      while (Date.now() < end) {
        const title = getDialogTitle();
        if (title === "You've reached the max" || !!findFirst(SEL.maxLimitButton)) {
          outcome = "maxreached"; break;
        }
        if (title === "Something went wrong" || !!findFirst(SEL.errorDialog)) {
          outcome = "error"; break;
        }
        if (title === "Success") {
          outcome = "success"; break;
        }
        await wait(250);
      }

      // ── SUCCESS ──
      if (outcome === "success") {
        cardFails = 0;
        setStatus("Success! Capturing card details…", "ok");

        let pan = "", cvv = "";
        const captureEnd = Date.now() + 6000;
        while (Date.now() < captureEnd) {
          const rawPan = (findFirst(SEL.panValue)?.textContent || "").trim();
          const rawCvv = (findFirst(SEL.cvvValue)?.textContent || "").trim();
          const cleanPan = rawPan.replace(/\s+/g, "");
          const cleanCvv = rawCvv.replace(/\D/g, "");
          if (cleanPan.length >= 12 && !rawPan.includes("•") &&
            cleanCvv.length >= 3 && !rawCvv.includes("•")) {
            pan = cleanPan; cvv = cleanCvv; break;
          }
          await wait(200);
        }

        const nick = nickMode === "numbered"
          ? String(iteration + 1)
          : `card-${state.capturedCards.length + 1}`;

        if (pan && cvv) {
          state.capturedCards.push({ nickname: nick, pan, cvv });
          await persistCapture();
          updateCaptureUI();
          iteration++;
          state.createdCount++;
          updateProgress(iteration, TARGET);
          setStatus(
            `Card ${iteration}${TARGET !== Infinity ? " / 20" : ""} captured ✓` +
            ` — PAN: …${pan.slice(-4)} | CVV: ${cvv}`, "ok"
          );
        } else {
          iteration++;
          state.createdCount++;
          updateProgress(iteration, TARGET);
          setStatus("Card created but PAN/CVV still masked — skipped capture", "warn");
          toast("⚠️ PAN/CVV masked — could not capture", "#e65100");
        }
        updateStats();
        await dismissDialog(400);
        updateLiveCount();
        await waitWithCountdown(delay);

        // ── MAX REACHED ──
      } else if (outcome === "maxreached") {
        await persistCapture();
        await clearRunState();
        await dismissDialog(400);
        clearWatchdog();
        setRunningIndicator(false);
        const saved = state.capturedCards.length;
        toast(`🚫 Daily max reached — ${saved} card(s) saved`, "#6a1a6a");
        setStatus(`Daily limit reached. ${saved} card(s) captured & saved.`, "warn");
        maybeAutoExport();
        state.stopCreate = true;
        break;

        // ── OTHER ERROR ──
      } else if (outcome === "error") {
        cardFails++;
        state.totalRetries++;
        updateStats();
        if (cardFails >= MAX_RETRIES) {
          await persistCapture();
          await saveRunState("create", delay, nickMode);
          toast(`⚠️ Max retries — saving & reloading`, "#b71c1c");
          setStatus(`Max retries hit — ${state.capturedCards.length} saved. Reloading…`, "error");
          await dismissDialog(500);
          await wait(800); location.reload(); return;
        }
        setStatus(`Error on create (attempt ${cardFails}/${MAX_RETRIES}) — retrying…`, "warn");
        await dismissDialog(500);
        await waitWithCountdown(delay);

        // ── TIMEOUT ──
      } else {
        await persistCapture();
        await saveRunState("create", delay, nickMode);
        setStatus(`Timeout — ${state.capturedCards.length} saved. Reloading…`, "error");
        toast("Timed out — saving & reloading", "#e65100");
        await wait(800); location.reload(); return;
      }
    }

    clearWatchdog();
    setRunningIndicator(false);

    if (state.stopCreate) {
      await clearRunState();
      setStatus(
        `Create stopped — ${state.createdCount} created, ${state.capturedCards.length} captured`,
        "info"
      );
      maybeAutoExport();
    } else if (iteration >= 20) {
      await clearRunState();
      toast("✅ All 20 cards created!", "#2e7d32");
      setStatus(`All 20 cards created! Total captured: ${state.capturedCards.length}`, "ok");
      maybeAutoExport();
    }
  }

  // =========================
  // UI EVENTS
  // =========================
  document.getElementById("delaySlider").addEventListener("input", e => {
    document.getElementById("delayValue").textContent = `${e.target.value}s`;
  });
  document.getElementById("delaySliderCreate").addEventListener("input", e => {
    document.getElementById("delayValueCreate").textContent = `${e.target.value}s`;
  });

  // Show/hide progress bar when mode changes
  document.querySelectorAll('input[name="nickMode"]').forEach(r => {
    r.addEventListener("change", () => {
      const isNumbered = document.querySelector('input[name="nickMode"]:checked')?.value === "numbered";
      document.getElementById("progressWrap").style.display = isNumbered ? "block" : "none";
    });
  });

  // ── Delete ──
  document.getElementById("startDelete").addEventListener("click", async () => {
    if (!state.stopDelete) { toast("Delete already running", "#555"); return; }
    const ok = await preFlightCheck("delete");
    if (!ok) return;
    state.deletedCount = 0;
    state.totalRetries = 0;
    updateStats();
    const delay = parseInt(document.getElementById("delaySlider").value, 10) * 1000;
    toast("🗑️ Delete loop started", "#d32f2f");
    deleteLoop(delay);
  });

  document.getElementById("stopDelete").addEventListener("click", () => {
    state.stopDelete = true;
    clearRunState();
    clearWatchdog();
    setRunningIndicator(false);
    setStatus("Delete stopping after current action…", "warn");
    toast("Delete stop requested", "#555");
  });

  // ── Create ──
  document.getElementById("startCreate").addEventListener("click", async () => {
    if (!state.stopCreate) { toast("Create already running", "#555"); return; }
    const ok = await preFlightCheck("create");
    if (!ok) return;
    state.createdCount = 0;
    state.totalRetries = 0;
    updateStats();
    const delay = parseInt(document.getElementById("delaySliderCreate").value, 10) * 1000;
    const nickMode = document.querySelector('input[name="nickMode"]:checked')?.value || "blank";
    updateProgress(0, nickMode === "numbered" ? 20 : Infinity);
    toast("✨ Create loop started", "#1565c0");
    createLoop(delay, nickMode);
  });

  document.getElementById("stopCreate").addEventListener("click", () => {
    state.stopCreate = true;
    clearRunState();
    clearWatchdog();
    setRunningIndicator(false);
    setStatus("Create stopping after current card…", "warn");
    toast("Create stop requested", "#555");
    maybeAutoExport();
  });

  // ── Export / Clear ──
  document.getElementById("exportCreate").addEventListener("click", () => exportCaptured(false));

  document.getElementById("clearCapture").addEventListener("click", async () => {
    state.capturedCards = [];
    await storageSet({ enoCapturedCards: [] });
    updateCaptureUI();
    setStatus("Captured cards cleared from storage.", "info");
    toast("Capture storage cleared", "#555");
  });

  // ── Passive live count refresh ──
  updateLiveCount();
  setInterval(updateLiveCount, 4000);
}