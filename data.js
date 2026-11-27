/**
 * Hoja de ruta del evento.
 * Editá este archivo para cambiar horarios, tareas o datos del servicio.
 * Horarios en formato "HH:MM" (24 h). El final del servicio (medianoche) se escribe "24:00".
 */
var EVENT = {
  title: "Casamiento Sole y Fede",
  venue: "txapeldun",
  date: "2026-11-27",
  start: "19:00",
  end: "24:00",
  pax: 110,
  mesa: "Todo el restaurante",
  armado: "Mesas altas en salón principal. Mesas salón principal FUERA.",
  restriction: "1 vegetariano (la mejor amiga)",
  menuPrice: "$66,00 por persona (con IVA)",
  drinks: [
    "1 botella de vino Felino/UCO Rosé o 1 botella de espumante + 1 bebida sin alcohol por persona.",
    "110 botellas de agua / gaseosa.",
    "40 porrones Heineken — ¡cobrar según consumo!",
    "110 botellas: Cuchillo de palo; UCO Malbec o Felino Chardonnay o Felino Malbec o UCO Rosé."
  ]
};

/**
 * Actividades en orden, de 19:00 a 24:00.
 * Cada ítem: id, start, end, title, kind ("service" | "pause" | "end"),
 * y groups[] o checklist[] para las tareas tachables.
 */
var ACTIVITIES = [
  {
    id: "recepcion",
    start: "19:00",
    end: "19:15",
    title: "Recepción / apertura",
    kind: "service",
    short: "Recepción",
    note: "Inicio de servicio.",
    checklist: [
      "Salón listo: mesas altas en salón principal",
      "Mesas del salón principal FUERA",
      "Confirmar 1 menú vegetariano (mejor amiga)",
      "Apertura de servicio"
    ]
  },
  {
    id: "bandejeo",
    start: "19:15",
    end: "21:00",
    title: "Bandejeo",
    kind: "service",
    short: "Bandejeo",
    note: "Pintxos fríos y calientes.",
    groups: [
      {
        name: "Pintxos fríos",
        items: [
          "80 Pan amb tomaquet con jamón",
          "70 Queso brie, tomate confitado y mayonesa de albahaca",
          "50 Terrina de queso y vegetales",
          "60 Salmón ahumado, manteca y vinagreta de cebollas",
          "40 Mousse de salmón ahumado"
        ]
      },
      {
        name: "Pintxos calientes",
        items: [
          "90 Tortilla de patatas confitadas y cebollas",
          "90 Mini hamburguesa",
          "40 Croquetas de setas",
          "50 Croquetas de jamón",
          "40 Empanada frita de rabo",
          "50 Langostino Lordina"
        ]
      }
    ]
  },
  {
    id: "pausa-cazuela",
    start: "21:00",
    end: "22:00",
    title: "Pausa / preparación cazuela",
    kind: "pause",
    short: "Prep. cazuela",
    note: "Preparar la salida de cazuela.",
    checklist: [
      "Preparar cazuelas",
      "Separar 1 vegetariana: arroz de vegetales",
      "Confirmar carrillera de vaca (54 · 0,50 ración)"
    ]
  },
  {
    id: "cazuela",
    start: "22:00",
    end: "22:40",
    title: "Cazuela",
    kind: "service",
    short: "Cazuela",
    note: "Uno por persona.",
    checklist: [
      "54 Carrillera de vaca (0,50 ración)",
      "1 Vegetariana: arroz de vegetales"
    ]
  },
  {
    id: "pausa-brindis",
    start: "22:40",
    end: "23:30",
    title: "Pausa / preparar copas para brindis",
    kind: "pause",
    short: "Prep. brindis",
    note: "Dejar las copas listas antes del brindis.",
    checklist: [
      "Preparar copas",
      "Entregar una copa a cada invitado"
    ]
  },
  {
    id: "brindis",
    start: "23:30",
    end: "23:40",
    title: "Brindis",
    kind: "service",
    short: "Brindis",
    note: "Copas ya entregadas a cada invitado.",
    checklist: [
      "Confirmar que todos tienen copa",
      "Brindis"
    ]
  },
  {
    id: "torta",
    start: "23:40",
    end: "24:00",
    title: "Torta, mesa dulce y postre",
    kind: "service",
    short: "Torta",
    note: "Torta en mesón, mesa dulce y después bandejeamos nuestro postre. Postre uno por persona; hacemos 50 platitos.",
    groups: [
      {
        name: "Montaje",
        items: [
          "Torta en el mesón",
          "Armar mesa dulce"
        ]
      },
      {
        name: "Postre (50 platitos)",
        items: [
          "9,6 Trufas (0,16 porción)",
          "19,8 Tarta de queso (0,33 porción) — hacer tarta en cuadrados",
          "Bandejear el postre"
        ]
      }
    ]
  }
];
