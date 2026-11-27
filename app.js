(function () {
  "use strict";

  var STORAGE_KEY = "txapeldun-timeline-checks-v1";
  var ALERTS_KEY = "txapeldun-timeline-alerts";
  var HEADSUP_SESSION = "txapeldun-headsup-fired";
  var LAST_PHASE_SESSION = "txapeldun-last-activity";

  var clockEl, needleEl, needleLabelEl, toastRoot, alertsBtn;
  var demoBar, demoSlider, demoTimeLabel, demoPlayBtn, demoSpeedSel;
  var wakeLock = null;
  var audioCtx = null;
  var alertsEnabled = false;
  var lastTickId = null;
  var lastPhase = null;
  var headsUpFired = {};
  var demo = {
    on: false,
    minutes: 18 * 60,
    playing: false,
    speed: 60,
    anchorReal: 0,
    anchorMins: 0
  };
  var tickTimer = null;

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }

  function loadChecks() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch (e) {
      return {};
    }
  }

  function saveChecks(map) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  }

  function isChecked(key) {
    return !!loadChecks()[key];
  }

  function toggleCheck(key) {
    var map = loadChecks();
    map[key] = !map[key];
    saveChecks(map);
    return map[key];
  }

  function currentNow() {
    if (!demo.on) return new Date();
    var mins = demo.minutes;
    if (demo.playing) {
      var elapsed = (Date.now() - demo.anchorReal) / 1000;
      mins = demo.anchorMins + (elapsed * demo.speed) / 60;
      demo.minutes = mins;
    }
    var d = Timeline.minutesToDate(mins, EVENT);
    return d;
  }

  function activityId(state) {
    if (state.phase === "before") return "before";
    if (state.phase === "after") return "after";
    return state.current ? state.current.id : "gap";
  }

  /* ---------- Audio, vibrate, notifications, wake lock ---------- */

  function getAudioCtx() {
    if (audioCtx) return audioCtx;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
    return audioCtx;
  }

  function playChime(kind) {
    var ctx = getAudioCtx();
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume();
    var t0 = ctx.currentTime;
    var notes = kind === "headsUp"
      ? [392, 523.25]
      : kind === "end"
        ? [523.25, 392, 329.63]
        : [523.25, 659.25, 783.99];
    var type = kind === "headsUp" ? "triangle" : "sine";
    for (var i = 0; i < notes.length; i++) {
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = notes[i];
      var start = t0 + i * 0.13;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.4);
    }
  }

  function vibrate(kind) {
    if (!navigator.vibrate) return;
    if (kind === "headsUp") navigator.vibrate([150, 80, 150]);
    else if (kind === "end") navigator.vibrate([300, 120, 300, 120, 400]);
    else navigator.vibrate([220, 100, 220, 100, 220]);
  }

  function desktopNotify(title, body) {
    if (!("Notification" in window)) return;
    if (Notification.permission !== "granted") return;
    try {
      var n = new Notification(title, {
        body: body || "",
        tag: "txapeldun-timeline",
        renotify: true,
        silent: true
      });
      setTimeout(function () { try { n.close(); } catch (e) {} }, 12000);
    } catch (e) {
      /* algunos navegadores exigen service worker para Notification */
    }
  }

  function showToast(title, body, kind) {
    var el = document.createElement("div");
    el.className = "toast toast--" + (kind || "change");
    el.setAttribute("role", "status");
    el.innerHTML =
      '<div class="toast-kicker">' + escapeHtml(kind === "headsUp" ? "En 5 minutos" : kind === "end" ? "Cierre" : "Nueva actividad") + "</div>" +
      "<strong>" + escapeHtml(title) + "</strong>" +
      (body ? "<p>" + escapeHtml(body) + "</p>" : "");
    toastRoot.appendChild(el);
    requestAnimationFrame(function () { el.classList.add("is-in"); });
    setTimeout(function () {
      el.classList.remove("is-in");
      el.classList.add("is-out");
      setTimeout(function () { el.remove(); }, 400);
    }, 7000);
  }

  function fireAlert(kind, title, body) {
    showToast(title, body, kind);
    if (alertsEnabled) {
      playChime(kind);
      vibrate(kind);
      desktopNotify(title, body);
    }
  }

  function requestWakeLock() {
    if (!navigator.wakeLock) return Promise.resolve(false);
    return navigator.wakeLock.request("screen").then(function (lock) {
      wakeLock = lock;
      lock.addEventListener("release", function () { wakeLock = null; updateAlertsButton(); });
      updateAlertsButton();
      return true;
    }).catch(function () {
      wakeLock = null;
      updateAlertsButton();
      return false;
    });
  }

  function enableAlerts() {
    var ctx = getAudioCtx();
    var jobs = [];
    if (ctx && ctx.state === "suspended") jobs.push(ctx.resume());
    if ("Notification" in window && Notification.permission === "default") {
      jobs.push(Notification.requestPermission());
    }
    jobs.push(requestWakeLock());
    return Promise.all(jobs).then(function () {
      alertsEnabled = true;
      try { sessionStorage.setItem(ALERTS_KEY, "1"); } catch (e) {}
      playChime("headsUp");
      vibrate("headsUp");
      updateAlertsButton();
    });
  }

  function updateAlertsButton() {
    if (!alertsBtn) return;
    if (alertsEnabled) {
      var lock = wakeLock ? " · pantalla activa" : "";
      alertsBtn.classList.add("is-on");
      alertsBtn.innerHTML = "Alertas activas" + lock;
    } else {
      alertsBtn.classList.remove("is-on");
      alertsBtn.textContent = "Activar alertas";
    }
  }

  /* ---------- Render ---------- */

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatClock(date) {
    return Timeline.pad2(date.getHours()) + ":" +
      Timeline.pad2(date.getMinutes()) + ":" +
      Timeline.pad2(date.getSeconds());
  }

  function formatRange(a) {
    return a.start + " – " + (a.end === "24:00" ? "00:00" : a.end);
  }

  function faltanPhrase(ms) {
    var d = Timeline.formatDuration(ms);
    var verb = /^(1\s)/.test(d) ? "Falta " : "Faltan ";
    return verb + d + " para empezar";
  }

  function weekdayLabel(dateStr) {
    var d = new Date(dateStr + "T12:00:00");
    var days = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
    var months = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
    return days[d.getDay()] + " " + d.getDate() + " de " + months[d.getMonth()] + " " + d.getFullYear();
  }

  function renderChecklist(activity) {
    var items = Timeline.checklistItems(activity);
    if (!items.length) return "";
    var html = "";
    var lastGroup = undefined;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.group && it.group !== lastGroup) {
        html += '<div class="check-group">' + escapeHtml(it.group) + "</div>";
        lastGroup = it.group;
      }
      var done = isChecked(it.key);
      html +=
        '<button type="button" class="check' + (done ? " is-done" : "") + '" data-check="' + escapeHtml(it.key) + '" aria-pressed="' + done + '">' +
        '<span class="check-box" aria-hidden="true"></span>' +
        "<span>" + escapeHtml(it.label) + "</span></button>";
    }
    return html;
  }

  function countDone(activity) {
    var items = Timeline.checklistItems(activity);
    var done = 0;
    for (var i = 0; i < items.length; i++) if (isChecked(items[i].key)) done++;
    return { done: done, total: items.length };
  }

  function renderNowCards(state) {
    var root = $("#now-cards");
    if (state.phase === "before") {
      root.innerHTML =
        '<section class="card card-now card-wait">' +
        '<div class="card-kicker">Todavía no empezó</div>' +
        "<h2>" + escapeHtml(faltanPhrase(state.msToStart)) + "</h2>" +
        "<p>El servicio arranca a las " + EVENT.start + ".</p>" +
        (state.next ? "<p class=\"card-next-hint\">Primera actividad: <strong>" + escapeHtml(state.next.title) + "</strong></p>" : "") +
        "</section>";
      return;
    }
    if (state.phase === "after") {
      root.innerHTML =
        '<section class="card card-now card-done-svc">' +
        '<div class="card-kicker">Fin</div>' +
        "<h2>Servicio finalizado</h2>" +
        "<p>El servicio terminó a las 00:00. Buen trabajo.</p>" +
        "</section>";
      return;
    }

    var cur = state.current;
    var html = "";
    if (cur) {
      var counts = countDone(cur);
      var pct = Math.round(state.activityProgress * 100);
      html +=
        '<section class="card card-now' + (cur.kind === "pause" ? " is-pause" : "") + '" data-activity="' + cur.id + '">' +
        '<div class="card-kicker">Ahora · ' + escapeHtml(formatRange(cur)) + "</div>" +
        "<h2>" + escapeHtml(cur.title) + "</h2>" +
        (cur.note ? "<p class=\"card-note\">" + escapeHtml(cur.note) + "</p>" : "") +
        '<div class="progress" aria-hidden="true"><span style="width:' + pct + '%"></span></div>' +
        '<div class="progress-meta">Quedan ' + escapeHtml(Timeline.formatDuration(state.msToCurrentEnd || 0)) +
        (counts.total ? " · " + counts.done + "/" + counts.total + " tareas" : "") +
        "</div>" +
        "</section>";
    }

    if (state.next) {
      html +=
        '<section class="card card-next">' +
        '<div class="card-kicker">Siguiente · en ' + escapeHtml(Timeline.formatDuration(state.msToNext || 0)) + "</div>" +
        "<h2>" + escapeHtml(state.next.title) + "</h2>" +
        "<p>" + escapeHtml(formatRange(state.next)) + (state.next.note ? " · " + escapeHtml(state.next.note) : "") + "</p>" +
        "</section>";
    } else {
      html +=
        '<section class="card card-next">' +
        '<div class="card-kicker">Siguiente · en ' + escapeHtml(Timeline.formatDuration(state.msToEnd)) + "</div>" +
        "<h2>Fin de servicio</h2>" +
        "<p>00:00</p>" +
        "</section>";
    }
    root.innerHTML = html;
  }

  function renderCurrentChecks(state) {
    var root = $("#current-checks");
    if (!root) return;
    if (state.phase !== "during" || !state.current) {
      root.innerHTML = "";
      return;
    }
    var cur = state.current;
    var items = Timeline.checklistItems(cur);
    if (!items.length) {
      root.innerHTML = "";
      return;
    }
    var counts = countDone(cur);
    root.innerHTML =
      '<section class="card card-checks" aria-label="Tareas de la actividad actual">' +
      '<div class="section-title" style="margin-bottom:4px">Tareas de ahora</div>' +
      "<h3>" + escapeHtml(cur.title) + " · " + counts.done + "/" + counts.total + "</h3>" +
      '<div class="checks">' + renderChecklist(cur) + "</div>" +
      "</section>";
  }

  function renderGantt(state) {

    var track = $("#gantt-track");
    var hoursRow = $("#gantt-hours");
    var startMins = state.startMinutes;
    var endMins = state.endMinutes;
    var span = endMins - startMins;

    var hours = Timeline.hoursInWindow(EVENT);
    var hoursHtml = "";
    for (var i = 0; i < hours.length; i++) {
      var h = hours[i];
      var left = ((h * 60 - startMins) / span) * 100;
      if (h * 60 < startMins || h * 60 > endMins) continue;
      hoursHtml += '<span class="gantt-hour" style="left:' + left + '%">' +
        (h === 24 ? "00" : Timeline.pad2(h)) + "</span>";
    }
    hoursRow.innerHTML = hoursHtml;

    var blocks = "";
    for (var a = 0; a < ACTIVITIES.length; a++) {
      var act = ACTIVITIES[a];
      var r = Timeline.activityRange(act);
      var l = ((r.start - startMins) / span) * 100;
      var w = ((r.end - r.start) / span) * 100;
      var isCur = state.current && state.current.id === act.id;
      var tight = w < 22 ? " is-tight" : "";
      blocks +=
        '<div class="gantt-block kind-' + act.kind + (isCur ? " is-current" : "") + tight + '" ' +
        'style="left:calc(' + l + "% + 1px);width:calc(" + w + '% - 2px)" title="' + escapeHtml(act.title + " · " + formatRange(act)) + '">' +
        '<span>' + escapeHtml(act.short || act.title) + "</span></div>";
    }
    track.innerHTML = blocks +
      '<div class="gantt-ticks" aria-hidden="true"></div>';

    var ticks = track.querySelector(".gantt-ticks");
    var tickHtml = "";
    for (var m = startMins; m <= endMins; m += 15) {
      var isHour = m % 60 === 0;
      tickHtml += '<i class="' + (isHour ? "tick-h" : "tick-q") + '" style="left:' +
        ((m - startMins) / span * 100) + '%"></i>';
    }
    ticks.innerHTML = tickHtml;

    updateNeedle(state);
  }

  function updateNeedle(state) {
    if (!needleEl) return;
    var startMins = state.startMinutes;
    var endMins = state.endMinutes;
    var span = endMins - startMins;
    var mins = state.nowMinutes + state.now.getSeconds() / 60 + state.now.getMilliseconds() / 60000;
    var hidden = state.phase === "before" || state.phase === "after";
    // un poco de margen visual si está justo afuera en demo cercana
    if (mins < startMins - 5 || mins > endMins + 5) hidden = true;
    needleEl.classList.toggle("is-hidden", hidden && state.phase !== "during");
    var clamped = Math.min(endMins, Math.max(startMins, mins));
    var pct = ((clamped - startMins) / span) * 100;
    needleEl.style.left = pct + "%";
    needleLabelEl.textContent = formatClock(state.now).slice(0, 5);
    if (state.phase === "before") {
      needleEl.classList.add("is-hidden");
    }
    if (state.phase === "after") {
      needleEl.style.left = "100%";
      needleEl.classList.remove("is-hidden");
      needleLabelEl.textContent = "00:00";
    }
  }

  function renderHours(state) {
    var root = $("#hour-list");
    var groups = Timeline.groupByHour(EVENT, ACTIVITIES);
    var html = "";
    var nowMins = state.nowMinutes;
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      var isCurrentHour = state.phase === "during" && nowMins >= g.slotStart && nowMins < g.slotEnd;
      html += '<section class="hour-block' + (isCurrentHour ? " is-current-hour" : "") + '">' +
        "<h3>" + escapeHtml(g.label) + "</h3>";
      for (var j = 0; j < g.entries.length; j++) {
        var en = g.entries[j];
        var act = en.activity;
        var isCur = state.current && state.current.id === act.id;
        if (en.continues && !en.startsHere) {
          html +=
            '<div class="hour-continue' + (isCur ? " is-current" : "") + '">' +
            "<span>Sigue: <strong>" + escapeHtml(act.title) + "</strong> (hasta " +
            (act.end === "24:00" ? "00:00" : act.end) + ")</span></div>";
          continue;
        }
        var counts = countDone(act);
        html +=
          '<article class="hour-activity kind-' + act.kind + (isCur ? " is-current" : "") + '" id="act-' + act.id + '">' +
          '<div class="hour-activity-head">' +
          '<span class="tag">' + escapeHtml(formatRange(act)) + "</span>" +
          (act.kind === "pause" ? '<span class="tag tag-pause">Pausa</span>' : "") +
          (isCur ? '<span class="tag tag-now">Ahora</span>' : "") +
          "</div>" +
          "<h4>" + escapeHtml(act.title) + "</h4>" +
          (act.note ? "<p>" + escapeHtml(act.note) + "</p>" : "") +
          (counts.total ? '<div class="mini-count">' + counts.done + "/" + counts.total + " tareas</div>" : "") +
          '<div class="checks">' + renderChecklist(act) + "</div>" +
          "</article>";
      }
      html += "</section>";
    }
    // Fin de servicio row
    html +=
      '<section class="hour-block' + (state.phase === "after" ? " is-current-hour" : "") + '">' +
      "<h3>00:00</h3>" +
      '<article class="hour-activity kind-end' + (state.phase === "after" ? " is-current" : "") + '">' +
      "<h4>Fin de servicio</h4></article></section>";
    root.innerHTML = html;
  }

  function renderStatic() {
    $("#evt-title").textContent = EVENT.title;
    $("#evt-venue").textContent = EVENT.venue;
    $("#evt-meta").textContent =
      weekdayLabel(EVENT.date) + " · " + EVENT.start + " a 00:00 · " + EVENT.pax + " pax";
    $("#info-mesa").textContent = EVENT.mesa;
    $("#info-armado").textContent = EVENT.armado;
    $("#info-restr").textContent = EVENT.restriction;
    $("#info-precio").textContent = EVENT.menuPrice || "";
    var drinks = $("#drinks-list");
    drinks.innerHTML = EVENT.drinks.map(function (d) {
      return "<li>" + escapeHtml(d) + "</li>";
    }).join("");

    var legend = $("#gantt-legend");
    legend.innerHTML = ACTIVITIES.map(function (a) {
      return '<li><i class="kind-' + a.kind + '"></i>' + escapeHtml(a.short || a.title) +
        " <em>" + escapeHtml(formatRange(a)) + "</em></li>";
    }).join("");
  }

  /* ---------- Alerts on transition ---------- */

  function maybeAlert(state) {
    var id = activityId(state);

    if (state.headsUp) {
      var hid = "hu:" + state.headsUp.id;
      if (!headsUpFired[hid]) {
        headsUpFired[hid] = true;
        try { sessionStorage.setItem(HEADSUP_SESSION, JSON.stringify(headsUpFired)); } catch (e) {}
        fireAlert(
          "headsUp",
          state.headsUp.title,
          "Empieza a las " + state.headsUp.start + (state.headsUp.note ? " · " + state.headsUp.note : "")
        );
      }
    }

    if (lastTickId === null) {
      lastTickId = id;
      lastPhase = state.phase;
      try { sessionStorage.setItem(LAST_PHASE_SESSION, id); } catch (e) {}
      return;
    }
    if (id === lastTickId) return;

    lastTickId = id;
    lastPhase = state.phase;
    try { sessionStorage.setItem(LAST_PHASE_SESSION, id); } catch (e) {}

    if (state.phase === "after") {
      fireAlert("end", "Servicio finalizado", "Son las 00:00. Fin de servicio.");
      return;
    }
    if (state.phase === "during" && state.current) {
      fireAlert("change", state.current.title, formatRange(state.current) + (state.current.note ? " · " + state.current.note : ""));
    }
  }

  function tick() {
    if (demo.on && demo.playing) {
      var max = Timeline.parseTimeToMinutes(EVENT.end, true) + 30;
      if (demo.minutes >= max) {
        demo.minutes = max;
        demo.playing = false;
        updateDemoChrome();
      }
    }
    var now = currentNow();
    var state = Timeline.getState(now, EVENT, ACTIVITIES);
    clockEl.textContent = formatClock(now);
    document.body.dataset.phase = state.phase;
    if (state.current) document.body.dataset.current = state.current.id;
    else document.body.removeAttribute("data-current");

    renderNowCards(state);
    renderGantt(state);
    renderCurrentChecks(state);
    renderHours(state);
    maybeAlert(state);
    updateDemoChrome();

    if (demo.on && demoSlider && !demoSlider.matches(":active")) {
      demoSlider.value = String(Math.round(demo.minutes));
    }
  }

  /* ---------- Demo mode ---------- */

  function parseQuery() {
    var q = new URLSearchParams(location.search);
    var t = q.get("t") || q.get("time");
    if (q.has("demo") || t) {
      demo.on = true;
      if (t) {
        var mins = Timeline.parseTimeToMinutes(t, t === "00:00" || t === "24:00");
        // 00:00 / 00:xx después del evento
        if (/^00:/.test(t) && t !== "00:00-start") {
          // 00:05 = después del cierre
          if (t === "00:00" || t === "24:00") mins = 24 * 60;
          else mins = 24 * 60 + parseInt(t.slice(3), 10);
        }
        demo.minutes = mins;
      } else {
        demo.minutes = Timeline.dateToEventMinutes(new Date(), EVENT);
        if (demo.minutes < 18 * 60) demo.minutes = 18 * 60;
      }
    }
  }

  function setDemo(on) {
    demo.on = on;
    if (on && (demo.minutes == null || Number.isNaN(demo.minutes))) {
      demo.minutes = 19 * 60;
    }
    demo.playing = false;
    var url = new URL(location.href);
    if (on) url.searchParams.set("demo", "");
    else {
      url.searchParams.delete("demo");
      url.searchParams.delete("t");
      url.searchParams.delete("time");
    }
    history.replaceState(null, "", url.pathname + url.search + url.hash);
    document.body.classList.toggle("is-demo", on);
    demoBar.hidden = !on;
    updateDemoChrome();
    tick();
  }

  function jumpTo(mins) {
    demo.on = true;
    demo.playing = false;
    demo.minutes = mins;
    document.body.classList.add("is-demo");
    demoBar.hidden = false;
    var url = new URL(location.href);
    url.searchParams.set("demo", "");
    url.searchParams.set("t", Timeline.formatMinutes(mins >= 24 * 60 ? mins : mins));
    if (mins >= 24 * 60) {
      var extra = mins - 24 * 60;
      url.searchParams.set("t", "00:" + Timeline.pad2(extra));
    }
    history.replaceState(null, "", url.pathname + url.search + url.hash);
    updateDemoChrome();
    tick();
  }

  function togglePlay() {
    if (!demo.on) setDemo(true);
    demo.playing = !demo.playing;
    if (demo.playing) {
      demo.anchorReal = Date.now();
      demo.anchorMins = demo.minutes;
      demo.speed = parseInt(demoSpeedSel.value, 10) || 60;
    }
    updateDemoChrome();
  }

  function updateDemoChrome() {
    document.body.classList.toggle("is-demo", demo.on);
    if (!demoBar) return;
    demoBar.hidden = !demo.on;
    if (demoTimeLabel) {
      var d = Timeline.minutesToDate(demo.minutes, EVENT);
      demoTimeLabel.textContent = formatClock(d).slice(0, 5);
    }
    if (demoPlayBtn) demoPlayBtn.textContent = demo.playing ? "Pausar" : "Reproducir";
    var banner = $("#demo-banner");
    if (banner) banner.hidden = !demo.on;
  }

  function buildJumpChips() {
    var wrap = $("#demo-jumps");
    var jumps = [
      { label: "18:00", mins: 18 * 60 },
      { label: "19:00", mins: 19 * 60 },
      { label: "19:15", mins: 19 * 60 + 15 },
      { label: "21:00", mins: 21 * 60 },
      { label: "22:00", mins: 22 * 60 },
      { label: "22:40", mins: 22 * 60 + 40 },
      { label: "23:30", mins: 23 * 60 + 30 },
      { label: "23:40", mins: 23 * 60 + 40 },
      { label: "00:00", mins: 24 * 60 },
      { label: "00:05", mins: 24 * 60 + 5 }
    ];
    wrap.innerHTML = jumps.map(function (j) {
      return '<button type="button" class="chip" data-jump="' + j.mins + '">' + j.label + "</button>";
    }).join("");
  }

  /* ---------- Events ---------- */

  function onClick(e) {
    var check = e.target.closest("[data-check]");
    if (check) {
      toggleCheck(check.getAttribute("data-check"));
      tick();
      return;
    }
    var jump = e.target.closest("[data-jump]");
    if (jump) {
      if (!demo.on) setDemo(true);
      jumpTo(parseInt(jump.getAttribute("data-jump"), 10));
      return;
    }
  }

  function init() {
    clockEl = $("#live-clock");
    needleEl = $("#gantt-needle");
    needleLabelEl = $("#gantt-needle-label");
    toastRoot = $("#toasts");
    alertsBtn = $("#btn-alerts");
    demoBar = $("#demo-bar");
    demoSlider = $("#demo-slider");
    demoTimeLabel = $("#demo-time");
    demoPlayBtn = $("#demo-play");
    demoSpeedSel = $("#demo-speed");

    renderStatic();
    buildJumpChips();
    parseQuery();

    // no disparar alerta de la actividad actual al abrir
    lastTickId = null;
    try {
      var savedHu = sessionStorage.getItem(HEADSUP_SESSION);
      if (savedHu) headsUpFired = JSON.parse(savedHu) || {};
    } catch (e) {}

    document.body.classList.toggle("is-demo", demo.on);
    demoBar.hidden = !demo.on;

    demoSlider.min = String(18 * 60);
    demoSlider.max = String(24 * 60 + 30);
    demoSlider.value = String(Math.round(demo.minutes || 18 * 60));

    alertsBtn.addEventListener("click", function () { enableAlerts(); });
    $("#btn-demo").addEventListener("click", function () { setDemo(!demo.on); });
    $("#demo-close").addEventListener("click", function () { setDemo(false); });
    demoPlayBtn.addEventListener("click", togglePlay);
    demoSpeedSel.addEventListener("change", function () {
      demo.speed = parseInt(demoSpeedSel.value, 10) || 60;
      if (demo.playing) {
        demo.anchorReal = Date.now();
        demo.anchorMins = demo.minutes;
      }
    });
    demoSlider.addEventListener("input", function () {
      if (!demo.on) setDemo(true);
      demo.playing = false;
      demo.minutes = parseInt(demoSlider.value, 10);
      updateDemoChrome();
      tick();
    });
    $("#demo-test-alert").addEventListener("click", function () {
      var state = Timeline.getState(currentNow(), EVENT, ACTIVITIES);
      if (state.phase === "after") {
        fireAlert("end", "Servicio finalizado", "Prueba de alerta de cierre.");
      } else if (state.current) {
        fireAlert("change", state.current.title, "Prueba de alerta · " + formatRange(state.current));
      } else if (state.next) {
        fireAlert("headsUp", state.next.title, "Prueba de alerta · empieza a las " + state.next.start);
      } else {
        fireAlert("change", "Prueba de alerta", "Las alertas están andando.");
      }
    });

    document.addEventListener("click", onClick);

    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && alertsEnabled) {
        requestWakeLock();
        var ctx = getAudioCtx();
        if (ctx && ctx.state === "suspended") ctx.resume();
      }
    });

    tick();
    // primer tick: fijar lastTickId sin alerta (maybeAlert ya lo hace)
    tickTimer = setInterval(tick, 250);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
