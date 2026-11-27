/**
 * Lógica de horarios del servicio.
 * Se puede usar en el navegador y en Node (require/vm) para pruebas.
 */
var Timeline = (function () {
  var DAY = 24 * 60;
  var HEADSUP_MS = 5 * 60 * 1000;

  function parseTimeToMinutes(hhmm, asEnd) {
    if (typeof hhmm !== "string") throw new Error("Horario inválido: " + hhmm);
    var parts = hhmm.trim().split(":");
    var h = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    if (Number.isNaN(h) || Number.isNaN(m) || m < 0 || m > 59) {
      throw new Error("Horario inválido: " + hhmm);
    }
    if (h === 24 && m === 0) return DAY;
    if (h === 0 && m === 0 && asEnd) return DAY;
    if (h < 0 || h > 23) throw new Error("Horario inválido: " + hhmm);
    return h * 60 + m;
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function formatMinutes(mins) {
    var wrapped = ((mins % DAY) + DAY) % DAY;
    if (mins === DAY) return "00:00";
    return pad2(Math.floor(wrapped / 60)) + ":" + pad2(wrapped % 60);
  }

  function eventStartDate(event) {
    return new Date(event.date + "T" + event.start + ":00");
  }

  function eventEndDate(event) {
    var endMins = parseTimeToMinutes(event.end, true);
    var d = new Date(event.date + "T00:00:00");
    if (endMins >= DAY) {
      d.setDate(d.getDate() + 1);
      d.setHours(0, endMins - DAY, 0, 0);
    } else {
      d.setHours(Math.floor(endMins / 60), endMins % 60, 0, 0);
    }
    return d;
  }

  /**
   * Minutos desde la medianoche del día del evento.
   * 19:00 = 1140; 00:00 del día siguiente = 1440; 00:05 = 1445.
   */
  function dateToEventMinutes(date, event) {
    var midnight = new Date(event.date + "T00:00:00");
    return Math.floor((date.getTime() - midnight.getTime()) / 60000);
  }

  function minutesToDate(mins, event) {
    var d = new Date(event.date + "T00:00:00");
    d.setMinutes(mins);
    return d;
  }

  function activityRange(activity) {
    return {
      start: parseTimeToMinutes(activity.start, false),
      end: parseTimeToMinutes(activity.end, true)
    };
  }

  function activityAt(minutes, activities) {
    for (var i = 0; i < activities.length; i++) {
      var r = activityRange(activities[i]);
      if (minutes >= r.start && minutes < r.end) {
        return { current: activities[i], next: activities[i + 1] || null, index: i };
      }
    }
    return { current: null, next: null, index: -1 };
  }

  function findNext(minutes, activities) {
    for (var i = 0; i < activities.length; i++) {
      var r = activityRange(activities[i]);
      if (r.start > minutes) return activities[i];
    }
    return null;
  }

  function formatDuration(ms) {
    if (ms < 0) ms = 0;
    var totalSec = Math.floor(ms / 1000);
    var h = Math.floor(totalSec / 3600);
    var m = Math.floor((totalSec % 3600) / 60);
    var s = totalSec % 60;
    if (h > 0) {
      if (h === 1 && m === 0) return "1 hora";
      if (h === 1) return "1 h " + m + " min";
      return m > 0 ? h + " h " + m + " min" : h + " h";
    }
    if (m === 1) return "1 min";
    if (m > 0) return m + " min";
    return s + " s";
  }

  /**
   * Estado del servicio en un instante.
   * phase: "before" | "during" | "after"
   */
  function getState(now, event, activities) {
    var start = eventStartDate(event);
    var end = eventEndDate(event);
    var windowMins = dateToEventMinutes(end, event) - dateToEventMinutes(start, event);
    var nowMins = dateToEventMinutes(now, event);
    var startMins = parseTimeToMinutes(event.start, false);
    var endMins = parseTimeToMinutes(event.end, true);
    var t = now.getTime();

    var base = {
      phase: "during",
      now: now,
      nowMinutes: nowMins,
      startMinutes: startMins,
      endMinutes: endMins,
      current: null,
      next: null,
      headsUp: null,
      msToStart: start.getTime() - t,
      msToEnd: end.getTime() - t,
      msToNext: null,
      msToCurrentEnd: null,
      progress: 0,
      activityProgress: 0
    };

    if (t < start.getTime()) {
      base.phase = "before";
      base.next = activities[0] || null;
      if (base.msToStart > 0 && base.msToStart <= HEADSUP_MS) {
        base.headsUp = base.next;
      }
      return base;
    }

    if (t >= end.getTime()) {
      base.phase = "after";
      base.progress = 1;
      return base;
    }

    base.progress = (nowMins - startMins) / windowMins;
    var hit = activityAt(nowMins, activities);
    base.current = hit.current;
    base.next = hit.next || findNext(nowMins, activities);

    if (base.current) {
      var range = activityRange(base.current);
      var dur = range.end - range.start;
      base.activityProgress = dur > 0 ? (nowMins - range.start) / dur : 1;
      base.msToCurrentEnd = (range.end - nowMins) * 60 * 1000 - (now.getSeconds() * 1000 + now.getMilliseconds());
      if (base.msToCurrentEnd < 0) base.msToCurrentEnd = 0;
    }

    if (base.next) {
      var nextStart = parseTimeToMinutes(base.next.start, false);
      base.msToNext = (nextStart - nowMins) * 60 * 1000 - (now.getSeconds() * 1000 + now.getMilliseconds());
      if (base.msToNext < 0) base.msToNext = 0;
      if (base.msToNext > 0 && base.msToNext <= HEADSUP_MS) {
        base.headsUp = base.next;
      }
    }

    return base;
  }

  function hoursInWindow(event) {
    var start = parseTimeToMinutes(event.start, false);
    var end = parseTimeToMinutes(event.end, true);
    var hours = [];
    var h = Math.floor(start / 60);
    var endH = Math.ceil(end / 60);
    for (var i = h; i <= endH; i++) {
      hours.push(i);
    }
    return hours;
  }

  /**
   * Agrupa actividades por hora de reloj (19, 20, 21...).
   * Una actividad que cruza horas aparece como inicio en su hora
   * y como "continúa" en las siguientes.
   */
  function groupByHour(event, activities) {
    var startMins = parseTimeToMinutes(event.start, false);
    var endMins = parseTimeToMinutes(event.end, true);
    var firstHour = Math.floor(startMins / 60);
    var lastHour = Math.floor((endMins - 1) / 60);
    var result = [];

    for (var hour = firstHour; hour <= lastHour; hour++) {
      var slotStart = hour * 60;
      var slotEnd = (hour + 1) * 60;
      if (slotStart < startMins) slotStart = startMins;
      if (slotEnd > endMins) slotEnd = endMins;
      var entries = [];
      for (var i = 0; i < activities.length; i++) {
        var r = activityRange(activities[i]);
        if (r.end <= slotStart || r.start >= slotEnd) continue;
        entries.push({
          activity: activities[i],
          continues: r.start < slotStart,
          startsHere: r.start >= slotStart && r.start < slotEnd
        });
      }
      result.push({
        hour: hour,
        label: hour === 24 ? "00:00" : pad2(hour % 24) + ":00",
        slotStart: slotStart,
        slotEnd: slotEnd,
        entries: entries
      });
    }
    return result;
  }

  function checklistItems(activity) {
    var items = [];
    if (activity.checklist) {
      for (var i = 0; i < activity.checklist.length; i++) {
        items.push({ group: null, index: i, label: activity.checklist[i], key: activity.id + ":" + i });
      }
    }
    if (activity.groups) {
      var n = 0;
      for (var g = 0; g < activity.groups.length; g++) {
        var group = activity.groups[g];
        for (var j = 0; j < group.items.length; j++) {
          items.push({
            group: group.name,
            index: n,
            label: group.items[j],
            key: activity.id + ":" + n
          });
          n += 1;
        }
      }
    }
    return items;
  }

  return {
    DAY: DAY,
    HEADSUP_MS: HEADSUP_MS,
    parseTimeToMinutes: parseTimeToMinutes,
    formatMinutes: formatMinutes,
    eventStartDate: eventStartDate,
    eventEndDate: eventEndDate,
    dateToEventMinutes: dateToEventMinutes,
    minutesToDate: minutesToDate,
    activityRange: activityRange,
    activityAt: activityAt,
    getState: getState,
    formatDuration: formatDuration,
    hoursInWindow: hoursInWindow,
    groupByHour: groupByHour,
    checklistItems: checklistItems,
    pad2: pad2
  };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = Timeline;
}
