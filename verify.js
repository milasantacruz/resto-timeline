var fs = require("fs");
var vm = require("vm");
var ctx = { console: console, module: { exports: {} }, exports: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + "/data.js", "utf8"), ctx);
vm.runInContext(fs.readFileSync(__dirname + "/timeline.js", "utf8"), ctx);
var EVENT = ctx.EVENT;
var ACTIVITIES = ctx.ACTIVITIES;
var Timeline = ctx.Timeline;

function at(isoLike) {
  // isoLike: "2026-11-27 18:00:00"
  return new Date(isoLike.replace(" ", "T"));
}

var cases = [
  { t: "2026-11-27 18:00:00", expectPhase: "before", expectId: null, label: "18:00" },
  { t: "2026-11-27 18:56:00", expectPhase: "before", expectId: null, expectHeadsUp: "recepcion", label: "18:56" },
  { t: "2026-11-27 19:00:00", expectPhase: "during", expectId: "recepcion", label: "19:00" },
  { t: "2026-11-27 19:14:59", expectPhase: "during", expectId: "recepcion", label: "19:14:59" },
  { t: "2026-11-27 19:15:00", expectPhase: "during", expectId: "bandejeo", label: "19:15" },
  { t: "2026-11-27 19:20:00", expectPhase: "during", expectId: "bandejeo", label: "19:20" },
  { t: "2026-11-27 21:00:00", expectPhase: "during", expectId: "pausa-cazuela", label: "21:00" },
  { t: "2026-11-27 22:10:00", expectPhase: "during", expectId: "cazuela", label: "22:10" },
  { t: "2026-11-27 22:40:00", expectPhase: "during", expectId: "pausa-brindis", label: "22:40" },
  { t: "2026-11-27 23:35:00", expectPhase: "during", expectId: "brindis", label: "23:35" },
  { t: "2026-11-27 23:40:00", expectPhase: "during", expectId: "torta", label: "23:40" },
  { t: "2026-11-27 23:59:59", expectPhase: "during", expectId: "torta", label: "23:59:59" },
  { t: "2026-11-28 00:00:00", expectPhase: "after", expectId: null, label: "00:00" },
  { t: "2026-11-28 00:05:00", expectPhase: "after", expectId: null, label: "00:05" }
];

var failed = 0;
cases.forEach(function (c) {
  var state = Timeline.getState(at(c.t), EVENT, ACTIVITIES);
  var id = state.current ? state.current.id : null;
  var hu = state.headsUp ? state.headsUp.id : null;
  var ok = state.phase === c.expectPhase && id === c.expectId;
  if (c.expectHeadsUp) ok = ok && hu === c.expectHeadsUp;
  var extra = " phase=" + state.phase + " current=" + id +
    " next=" + (state.next ? state.next.id : null) +
    " headsUp=" + hu +
    " nowMins=" + state.nowMinutes;
  if (!ok) {
    failed++;
    console.log("FAIL " + c.label + extra + " expected phase=" + c.expectPhase + " id=" + c.expectId);
  } else {
    console.log("OK   " + c.label + extra);
  }
});

// required brief times
var required = ["18:00", "19:20", "22:10", "23:35", "00:05"];
console.log("\nBrief checks:");
required.forEach(function (label) {
  var c = cases.filter(function (x) { return x.label === label; })[0];
  var state = Timeline.getState(at(c.t), EVENT, ACTIVITIES);
  console.log("  " + label + " → " + state.phase + (state.current ? " / " + state.current.title : state.phase === "before" ? " / Faltan " + Timeline.formatDuration(state.msToStart) : " / Servicio finalizado"));
});

if (failed) {
  console.log("\n" + failed + " failed");
  process.exit(1);
}
console.log("\nAll " + cases.length + " cases passed.");
