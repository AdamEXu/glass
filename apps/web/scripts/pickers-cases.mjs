// The pickers parity scenes (research's tools/pickers/scenes.py, plus calendars on today and a tinted range) and the
// clicks that open their presentations, shared by pickers-shots.mjs, pickers-film.mjs and pickers-perf.mjs.
export const DATE = "2026-11-12T09:41:00";
const d = new Date();
export const TODAY = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const R = (kind, title, extra = {}) => ({ kind, title, ...extra });
export const SCENES = {
  compact: { sections: [{ rows: [R("date", "Date & Time", { date: DATE, id: "a" }), R("date", "Date", { date: DATE, components: "date", id: "b" }), R("date", "Time", { date: DATE, components: "time", id: "c" }), R("date", "Tint", { date: DATE, tint: "#FF2D55", id: "d" }), R("date", "Disabled", { date: DATE, disabled: 1, id: "e" }), R("date", "Hidden", { date: DATE, hidden: 1, id: "f" })] }] },
  graphical: { sections: [{ rows: [R("date", "Calendar", { date: DATE, components: "date", style: "graphical", id: "a" })] }] },
  aug: { sections: [{ rows: [R("date", "Calendar", { date: "2026-08-12T09:41:00", components: "date", style: "graphical", id: "a" })] }] },
  feb: { sections: [{ rows: [R("date", "Calendar", { date: "2026-02-12T09:41:00", components: "date", style: "graphical", id: "a" })] }] },
  graphtoday: { sections: [{ rows: [R("date", "Calendar", { date: `${TODAY}T09:41:00`, components: "date", style: "graphical", id: "a" })] }] },
  graphboth: { sections: [{ rows: [R("date", "Calendar", { date: DATE, style: "graphical", id: "a" })] }] },
  graphtime: { sections: [{ rows: [R("date", "Time", { date: DATE, components: "time", style: "graphical", id: "a" })] }] },
  graphrange: { sections: [{ rows: [R("date", "Range", { date: DATE, components: "date", style: "graphical", min: "2026-11-03T00:00:00", max: "2026-11-20T00:00:00", id: "a" })] }] },
  graphrangetint: { sections: [{ rows: [R("date", "Range", { date: DATE, components: "date", style: "graphical", min: "2026-11-03T00:00:00", max: "2026-11-20T00:00:00", tint: "#FF2D55", id: "a" })] }] },
  wheels: { sections: [{ rows: [R("date", "Both", { date: DATE, style: "wheel", id: "a" }), R("date", "Date", { date: DATE, components: "date", style: "wheel", id: "b" })] }, { rows: [R("date", "Time", { date: DATE, components: "time", style: "wheel", id: "c" })] }] },
  todaywheel: { sections: [{ rows: [R("date", "Both", { date: `${TODAY}T11:58:00`, style: "wheel", id: "a" })] }] },
  pickerwheel: { sections: [{ rows: [R("picker", "Flavor", { style: "wheel", id: "p", selection: "Chocolate" })] }] },
  pickerlink: { sections: [{ rows: [R("picker", "Flavor", { style: "navigationLink", id: "p", selection: "Chocolate" }), R("picker", "Disabled", { style: "navigationLink", id: "q", disabled: 1 })] }] },
  color: { sections: [{ rows: [R("color", "Color", { color: "#0088FF", id: "a" }), R("color", "No opacity", { color: "#FF2D55", opacity: 0, id: "b" }), R("color", "Half", { color: "#34C75980", id: "c" }), R("color", "Disabled", { color: "#0088FF", disabled: 1, id: "d" }), R("color", "Hidden", { color: "#0088FF", hidden: 1, id: "e" })] }] },
};

export const selectors = (research) => (research ? { pill: ".date-pill", well: ".color-well", tabs: ".color-tabs", layer: ".pres-layer", row: "[data-list='row']" } : { pill: ".glass-date-pill", well: ".glass-color-well", tabs: ".glass-color-tabs", layer: ".glass-pres-layer", row: "[data-list='row']" });
// [what, index, fx, fy]: click inside the index'th match at a fraction of its box.
export const OPENED = {
  "popup-date": ["compact", [["pill", 0]]],
  "popup-time": ["compact", [["pill", 1]]],
  "popup-time-only": ["compact", [["pill", 3]]],
  "graphboth-popup": ["graphboth", [["pill", 0]]],
  "pickerlink-pushed": ["pickerlink", [["row", 0]]],
  "color-grid": ["color", [["well", 0], ["tabs", 0, 1 / 6]]],
  "color-spectrum": ["color", [["well", 0], ["tabs", 0, 3 / 6]]],
  "color-sliders": ["color", [["well", 0], ["tabs", 0, 5 / 6]]],
  "color-half-sliders": ["color", [["well", 2], ["tabs", 0, 5 / 6]]],
};

export async function clickAt(page, sel, [what, index, fx = 0.5, fy = 0.5]) {
  const box = await page.evaluate(([s, i]) => {
    const el = [...document.querySelectorAll(s)].filter((e) => !e.closest(".pres-measure, .glass-pres-measure"))[i];
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return [r.x, r.y, r.width, r.height];
  }, [sel[what], index]);
  if (!box) throw new Error(`nothing at ${sel[what]}[${index}]`);
  await page.mouse.click(box[0] + box[2] * fx, box[1] + box[3] * fy, { delay: 60 });
}

export const settled = (page, layer) =>
  page.evaluate(
    (layer) =>
      new Promise((resolve) => {
        let quiet = 0;
        const start = performance.now();
        const check = () => {
          const busy = document.querySelector('[class*="rehearsal"]') || [...document.querySelectorAll(layer)].some((l) => l.dataset.phase !== "open" && l.dataset.phase !== "rehearsing" && l.getAttribute("aria-hidden") !== "true") || [...document.querySelectorAll(".glass-effect")].some((g) => g.dataset.ready === "false");
          quiet = busy ? 0 : quiet + 50;
          if (quiet >= 400 || performance.now() - start > 8000) resolve();
          else setTimeout(check, 50);
        };
        check();
      }),
    layer,
  );

