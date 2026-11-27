# Timeline de servicio — Sole y Fede (txapeldun)

Página estática para el casamiento del **viernes 27 de noviembre de 2026**, de 19:00 a 00:00. Muestra la hoja de ruta en una línea de tiempo, las labores por hora, la actividad en curso y alertas al cambiar de tarea.

No hay paso de compilación: son HTML, CSS y JavaScript. Se puede abrir el `index.html` o, mejor, servir la carpeta y publicarla en GitHub Pages.

## Cómo se usa en el servicio

1. Abrí la página en el celular (ideal: “Agregar a pantalla de inicio”).
2. Tocá **Activar alertas** una vez. Eso desbloquea el sonido, pide permiso de notificaciones y trata de dejar la pantalla encendida (Wake Lock).
3. Dejá la pestaña abierta. La aguja sigue el reloj del aparato. Al pasar a una actividad nueva (y 5 minutos antes) aparece un aviso en pantalla, suena un timbre, vibra y, si diste permiso, una notificación del navegador.

**Importante:** el navegador del celular solo garantiza sonido, vibración y notificaciones mientras la página esté abierta y, en muchos casos, visible. Con la pantalla bloqueada o la pestaña en segundo plano las alarmas no están aseguradas. Por eso está el botón de alertas y el Wake Lock.

## Editar la hoja de ruta (`data.js`)

Todo lo del evento vive en `data.js`. No hace falta tocar `app.js` ni `timeline.js` para cambiar horarios o tareas.

- `EVENT`: nombre, lugar, fecha (`YYYY-MM-DD`), inicio, fin, pax, mesa, armado, restricción, precio y la lista de **bebidas** (se muestra durante todo el servicio).
- `ACTIVITIES`: array ordenado de actividades. Cada una tiene:
  - `id`: identificador estable (también se usa para guardar las tareas tachadas).
  - `start` y `end`: horarios `"HH:MM"` en 24 h. **La medianoche se escribe `"24:00"`**, no `"00:00"`.
  - `title`, `short` (etiqueta corta en el Gantt), `kind` (`service` o `pause`), `note`.
  - Tareas tachables: o bien `checklist: ["..."]`, o bien `groups: [{ name: "Pintxos fríos", items: ["..."] }]`.

Ejemplo mínimo:

```js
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
}
```

Las tareas que marques quedan guardadas en `localStorage` de ese navegador / dispositivo.

## Modo demo (para probar alertas antes de las 19:00)

- Entrada: botón **Modo demo**, o la URL `?demo`, o `?demo&t=19:20`.
- Ahí podés elegir una hora con el deslizador, saltar con los chips (18:00, 19:00, 19:15, …, 00:05) o **Reproducir** el reloj acelerado (x30 / x60 / x120 / x300).
- **Probar alerta** dispara un aviso de la actividad actual (útil para chequear sonido y vibración).
- Hay una franja naranja bien visible: *Modo demo — el reloj no es el real*.
- Salí del demo con el botón, o sacá `?demo` de la dirección.

El modo demo no pisa el reloj real una vez que lo apagás.

## Publicar en GitHub Pages

1. Creá un repositorio en GitHub y subí estos archivos a la rama `main`, con `index.html` en la raíz del repo (no adentro de una subcarpeta).
2. En el repo: **Settings → Pages**.
3. En **Build and deployment**, Source: **Deploy from a branch**.
4. Branch: **main**, carpeta: **/ (root)**. Guardá.
5. En uno o dos minutos la página queda en `https://<usuario>.github.io/<repo>/`.

Si el repo se llama `<usuario>.github.io`, la página queda en la raíz de ese dominio.

Para probar en la compu antes de subir:

```bash
# desde esta carpeta
python3 -m http.server 8080
# después abrí http://localhost:8080
```

## Archivos

| Archivo        | Qué es                                      |
|----------------|---------------------------------------------|
| `index.html`   | Estructura de la página                     |
| `styles.css`   | Estilos (móvil primero)                     |
| `data.js`      | Datos del evento y actividades              |
| `timeline.js`  | Cálculo de horarios y estado del servicio   |
| `app.js`       | Interfaz, alertas, demo y checklist         |

Sin librerías externas ni paso de build.
