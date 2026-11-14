"use client";

import { type CSSProperties, type ReactElement, type ReactNode, type PointerEvent as ReactPointerEvent, type RefObject, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createLeaner, leanOf, leanTransform } from "../engine/lean";
import { acquireMaps } from "../engine/mapCache";
import type { Tail } from "../engine/shape";
import { springProgress } from "../engine/spring";
import { rehearse, WARM } from "../engine/warmup";
import { useReducedMotion } from "../internal/media";
import { type Anchor, restingRect, useOpenState, useTrigger } from "../internal/open-state";
import { GlassEffect } from "../internal/primitive";
import { useGlassRender, useGlassSettings } from "../internal/settings";
import { now } from "../internal/testing";
import { glassShadow, pressScale } from "../motion/motion";
import { Sheet } from "../sheet/Sheet";
import { type Phase, PresentationLayer, runSpring, type Spring, useModalFocus, usePresentationEnvironment } from "./layer";
import { presentationMaterial } from "./material";
import { ALERT_LEAN, type ArrowEdge, ceilTo, dialogAnchor, type Frame, type Idiom, LAYOUT, MOTION, place, type Placed, roomOf, safeOfAlert, type Scheme, scaleOfDevice, snap, TEXT, VIBRANT } from "./metrics";
import { InkText, VibrantFill } from "./vibrant";

/** A button of an alert or a confirmation dialog. A dialog doesn't draw its `cancel` button: Escape and a tap outside cancel. */
export type PresentationAction = { label: string; role?: "destructive" | "cancel"; onAction?: () => void };

type OpenProps = {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
};

const FONT = "var(--glass-font, Inter, system-ui, sans-serif)";
const font = (weight: number, size: number, line?: number) => `${weight} ${size}px${line ? `/${line}px` : ""} ${FONT}`;

const GLASS_MARGIN = 40;

/** With `fallback="none"` glass draws no material: a panel of one opaque colour keeps it readable. */
export const PLAIN_PANEL: Record<Scheme, string> = { light: "rgb(246, 246, 246)", dark: "rgb(38, 38, 40)" };

function PlainPanel({ scheme }: { scheme: Scheme }) {
  return <div className="glass-pres-plain" aria-hidden="true" style={{ borderRadius: LAYOUT.radius, background: PLAIN_PANEL[scheme] }} />;
}
const LENS_GRID = 1;

/** The panel's maps ready ahead of time, closed or not, so presenting doesn't wait on a worker. */
export function usePreparedMaps(scheme: Scheme, size: { width: number; height: number } | null, live: boolean, tail?: Tail, interactive = false, radius: number = LAYOUT.radius) {
  const { width, height } = size ?? { width: 0, height: 0 };
  const side = tail?.side;
  const at = tail?.at;
  useEffect(() => {
    if (!width || !height || !live) return;
    const resolution = Math.max(1, Math.round(window.devicePixelRatio || 1));
    const margin = { top: GLASS_MARGIN, right: GLASS_MARGIN, bottom: GLASS_MARGIN, left: GLASS_MARGIN };
    const shape = { width, height, radius, continuous: true, ...(side ? { tail: { side, at: at! } } : null), lensGrid: LENS_GRID };
    const material = presentationMaterial(scheme);
    const release = acquireMaps(material, { shape, margins: margin, resolution, tiled: false }, () => {});
    if (!interactive) return release;
    // What it draws pressed: its readiness waits on these too.
    const s = pressScale(width, height);
    const pressed = { width: width * s, height: height * s, radius: LAYOUT.radius * s, continuous: true, tableSize: Math.min(width, height), lensGrid: LENS_GRID };
    const releasePressed = acquireMaps(material, { shape: pressed, margins: margin, resolution, tiled: false }, () => {});
    return () => {
      release();
      releasePressed();
    };
  }, [scheme, width, height, side, at, interactive, radius, live]);
}

const LINE = 1.2109375;
const lineHeight = (size: number, scale: number) => ceilTo(size * LINE, scale);

type Measured = { titleH: number; messageH: number; labels: number[] };

/** The title, message and labels laid out once, unseen, at the panel's text width. */
function useMeasured(width: number, title: string | undefined, titleStyle: { size: number; weight: number }, message: string | undefined, messageStyle: { size: number; weight: number }, labels: string[]) {
  const box = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<Measured | null>(null);
  const labelsKey = labels.join("\n");
  useLayoutEffect(() => {
    let live = true;
    const measure = () => {
      const el = box.current;
      if (!el || !live) return;
      const part = (name: string) => el.querySelector<HTMLElement>(`[data-m="${name}"]`);
      const next = {
        titleH: part("title")?.getBoundingClientRect().height ?? 0,
        messageH: part("message")?.getBoundingClientRect().height ?? 0,
        labels: [...el.querySelectorAll<HTMLElement>('[data-m="label"]')].map((l) => l.getBoundingClientRect().width),
      };
      setMeasured((last) => (last && JSON.stringify(last) === JSON.stringify(next) ? last : next));
    };
    measure();
    void document.fonts?.ready.then(measure);
    return () => {
      live = false;
    };
  }, [width, title, message, labelsKey, titleStyle.size, titleStyle.weight, messageStyle.size, messageStyle.weight]);
  const probe = (
    <div ref={box} className="glass-pres-measure" aria-hidden="true" style={{ width }}>
      {title ? (
        <div data-m="title" style={{ font: font(titleStyle.weight, titleStyle.size, titleStyle.size * LINE) }}>
          {title}
        </div>
      ) : null}
      {message ? (
        <div data-m="message" style={{ font: font(messageStyle.weight, messageStyle.size, messageStyle.size * LINE) }}>
          {message}
        </div>
      ) : null}
      {labels.map((l, i) => (
        <span key={i} data-m="label" style={{ font: font(TEXT.button.weight, TEXT.button.size), display: "inline-block", whiteSpace: "nowrap" }}>
          {l}
        </span>
      ))}
    </div>
  );
  return { measured, probe };
}

type Layout = {
  width: number;
  height: number;
  headerH: number;
  titleTop: number;
  messageTop: number;
  buttons: Frame[];
  /** What scrolls past the room: the header (buttons stay), or the buttons. */
  scroll: "header" | "buttons" | null;
  actionsTop: number;
};

function panelLayout(kind: "alert" | "dialog", idiom: Idiom, width: number, m: Measured, count: number, room: number, hasTitle: boolean, hasMessage: boolean, sideBySide: boolean): Layout {
  const scale = scaleOfDevice(idiom);
  const { padding: P, buttonHeight: B, buttonGap: G, headerTop, titleGap, headerEnd, loneEnd, compactTop, compactEnd } = LAYOUT;
  const titleH = ceilTo(m.titleH, scale);
  const messageH = ceilTo(m.messageH, scale);
  const both = hasTitle && hasMessage;
  const line = lineHeight(17, scale);
  const top = snap(headerTop + (20.667 - line) / 2, scale);
  const gap = both ? titleGap[scale] : 0;
  const naturalHeader = !hasTitle && !hasMessage ? 0 : top + (hasTitle ? titleH : 0) + gap + (hasMessage ? messageH : 0) + (both ? headerEnd[scale] : loneEnd[kind][scale]);
  const rows = sideBySide ? 1 : count;
  const actions = rows ? P + rows * B + (rows - 1) * G + P : 0;
  const natural = naturalHeader + actions;
  const inner = width - 2 * P;
  const frames = (from: number) =>
    sideBySide
      ? [0, 1].map((i) => ({ x: P + (i * (inner + G)) / 2, y: from, width: (inner - G) / 2, height: B }))
      : Array.from({ length: count }, (_, i) => ({ x: P, y: from + i * (B + G), width: inner, height: B }));
  if (natural <= room) return { width, height: natural, headerH: naturalHeader, titleTop: top, messageTop: top + (hasTitle ? titleH + gap : 0), buttons: frames(naturalHeader + P), scroll: null, actionsTop: naturalHeader };
  // Past the room the header squeezes; long text scrolls with the buttons fixed, many buttons scroll under a short header.
  const compact = (hasTitle ? line : 0) + (both ? lineHeight(15, scale) : 0);
  if (actions <= room / 2) {
    const headerH = room - actions;
    return { width, height: room, headerH, titleTop: compactTop, messageTop: compactTop + (hasTitle ? titleH : 0), buttons: frames(headerH + P), scroll: "header", actionsTop: headerH };
  }
  const headerH = compactTop + compact + (both ? compactEnd.both : compactEnd.lone);
  return { width, height: room, headerH, titleTop: compactTop, messageTop: compactTop + (hasTitle ? titleH : 0), buttons: frames(headerH + P), scroll: "buttons", actionsTop: headerH };
}

const buttonAt = (buttons: Frame[], x: number, y: number) => buttons.findIndex((b) => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height);

type TextField = { placeholder: string; value?: string; defaultValue?: string; onValueChange?: (value: string) => void; type?: "text" | "password" };

type PanelProps = {
  kind: "alert" | "dialog";
  scheme: Scheme;
  vibrant: boolean;
  layout: Layout;
  title?: string;
  titleId?: string;
  message?: string;
  messageId?: string;
  loneStyle: { size: number; weight: number };
  actions: PresentationAction[];
  titleAlign: "left" | "center";
  width: number;
  idiom: Idiom;
  pressed: number;
  field?: TextField;
  onAct: (index: number) => void;
};

function Field({ field, scheme, vibrant, style }: { field: TextField; scheme: Scheme; vibrant: boolean; style: CSSProperties }) {
  const [own, setOwn] = useState(field.defaultValue ?? "");
  return (
    <label className="glass-pres-field" style={style}>
      <VibrantFill scheme={scheme} vibrant={vibrant} className="glass-pres-fill" style={{ inset: 0, borderRadius: LAYOUT.buttonRadius }} />
      <input
        aria-label={field.placeholder}
        placeholder={field.placeholder}
        type={field.type ?? "text"}
        value={field.value ?? own}
        onChange={(event) => {
          setOwn(event.target.value);
          field.onValueChange?.(event.target.value);
        }}
        style={{ color: VIBRANT[scheme].primary }}
      />
    </label>
  );
}

/** The header's text and the buttons. */
function PanelContent({ scheme, vibrant, layout, title, titleId, message, messageId, loneStyle, actions, titleAlign, width, idiom, pressed, field, onAct }: PanelProps) {
  const scale = scaleOfDevice(idiom);
  const hasTitle = !!title;
  const both = hasTitle && !!message;
  const inset = LAYOUT.textInset;
  const textWidth = width - 2 * inset;
  const titleFont = both ? TEXT.title : loneStyle;
  const titleCss: CSSProperties = { font: font(titleFont.weight, titleFont.size, titleFont.size * LINE), textAlign: titleAlign, color: VIBRANT[scheme].primary };
  const messageSize = hasTitle ? TEXT.message : loneStyle;
  const header = (
    <>
      {title ? (
        <div id={titleId} className="glass-pres-text" data-title="" style={{ left: inset, top: layout.titleTop, width: textWidth, ...titleCss }}>
          {title}
        </div>
      ) : null}
      {message ? (
        hasTitle ? (
          <InkText id={messageId} className="glass-pres-text glass-pres-text--ink" scheme={scheme} vibrant={vibrant} ink="secondary" size={messageSize.size} weight={messageSize.weight} lineHeight={messageSize.size * LINE} style={{ left: inset, top: layout.messageTop, width: textWidth, font: font(messageSize.weight, messageSize.size, messageSize.size * LINE), textAlign: titleAlign }}>
            {message}
          </InkText>
        ) : (
          <div id={messageId} className="glass-pres-text" style={{ left: inset, top: layout.messageTop, width: textWidth, font: font(messageSize.weight, messageSize.size, messageSize.size * LINE), textAlign: "center", color: VIBRANT[scheme].primary }}>
            {message}
          </div>
        )
      ) : null}
    </>
  );
  const fieldTop = layout.actionsTop + LAYOUT.padding;
  const shift = field ? LAYOUT.buttonHeight + 20 : 0;
  const buttonFont = font(TEXT.button.weight, TEXT.button.size, lineHeight(TEXT.button.size, scale));
  return (
    <>
      {layout.scroll === "header" ? (
        <div className="glass-pres-scroll" style={{ height: layout.headerH, width }}>
          <div style={{ position: "relative", height: layout.messageTop + 2000 }}>{header}</div>
        </div>
      ) : (
        header
      )}
      {field ? <Field field={field} scheme={scheme} vibrant={vibrant} style={{ left: 15, top: fieldTop - (LAYOUT.buttonHeight + 4), width: width - 30, height: LAYOUT.buttonHeight }} /> : null}
      <div className={layout.scroll === "buttons" ? "glass-pres-scroll" : undefined} style={layout.scroll === "buttons" ? { position: "absolute", left: 0, top: layout.actionsTop, width, height: layout.height - layout.actionsTop } : undefined}>
        {layout.buttons.map((b, i) => {
          const a = actions[i];
          const y = (layout.scroll === "buttons" ? b.y - layout.actionsTop : b.y) + shift - (field ? 20 + LAYOUT.buttonHeight : 0);
          return (
            <button
              key={i}
              type="button"
              className="glass-pres-button"
              data-pressed={pressed === i || undefined}
              style={{ left: b.x, top: y, width: b.width, height: b.height, borderRadius: LAYOUT.buttonRadius }}
              onClick={(event) => {
                // Keyboard only: pointer presses act on release in the panel's own handler (detail > 0).
                if (event.detail === 0) onAct(i);
              }}
            >
              <VibrantFill scheme={scheme} vibrant={vibrant} className="glass-pres-fill" style={{ inset: 0, borderRadius: LAYOUT.buttonRadius }} />
              {a.role === "destructive" ? (
                <InkText className="glass-pres-label glass-pres-label--ink" scheme={scheme} vibrant={vibrant} ink="destructive" size={TEXT.button.size} weight={TEXT.button.weight} lineHeight={lineHeight(TEXT.button.size, scale)} style={{ font: buttonFont }}>
                  {a.label}
                </InkText>
              ) : (
                <span className="glass-pres-label" style={{ color: VIBRANT[scheme].primary, font: buttonFont }}>
                  {a.label}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}

/** Runs one presentation's phases: holds until its glass is ready, then the entry spring; asked to go, the exit, then closed. */
export function usePresentation(panel: RefObject<HTMLDivElement | null>, isPresented: boolean, onFrame: (entering: boolean, p: number) => void, inSpring: Spring, outSpring: Spring, afterOpen: number, afterClose: () => number, rehearsal: string | null) {
  const still = useReducedMotion();
  const [phase, setPhase] = useState<Phase>("closed");
  const frame = useRef(onFrame);
  const cancel = useRef<(() => void) | null>(null);
  const openedAt = useRef(0);
  useLayoutEffect(() => {
    frame.current = onFrame;
  });
  const [seen, setSeen] = useState(false);
  if (seen !== isPresented) {
    setSeen(isPresented);
    // A rehearsal's layer is squeezed to a pixel: it stays rehearsing until the effect below has mounted a new one.
    if (isPresented && phase !== "rehearsing") setPhase("opening");
    else if (!isPresented && (phase === "open" || phase === "opening")) setPhase("closing");
  }
  // Presented while a rehearsal runs: closed for one commit, so the layer is a new one.
  const presentedNow = useRef(isPresented);
  useLayoutEffect(() => {
    presentedNow.current = isPresented;
    if (!isPresented) return;
    if (phase === "rehearsing") setPhase("closed");
    else if (phase === "closed") setPhase("opening");
  }, [isPresented, phase]);
  useLayoutEffect(() => {
    if (phase === "opening") openedAt.current = now();
    return () => cancel.current?.();
  }, [phase]);
  useEffect(() => {
    if (phase === "opening") {
      let timer = 0;
      let live = true;
      const start = () => {
        if (!live) return;
        const glass = panel.current?.querySelector<HTMLElement>(".glass-effect");
        if (!glass || glass.dataset.ready !== "true") {
          timer = window.setTimeout(start, 8);
          return;
        }
        cancel.current = runSpring(
          inSpring,
          (p) => frame.current(true, p),
          () => {
            // At rest, no transform: a transformed layer isn't snapped to pixels.
            if (panel.current) panel.current.style.transform = "";
            setPhase("open");
          },
          still,
        );
      };
      timer = window.setTimeout(start, still ? 0 : Math.max(0, afterOpen - (now() - openedAt.current)));
      return () => {
        live = false;
        clearTimeout(timer);
        cancel.current?.();
      };
    }
    if (phase === "closing") {
      let live = true;
      const timer = window.setTimeout(
        () => {
          if (live) cancel.current = runSpring(outSpring, (p) => frame.current(false, p), () => setPhase("closed"), still);
        },
        still ? 0 : afterClose(),
      );
      return () => {
        live = false;
        clearTimeout(timer);
        cancel.current?.();
      };
    }
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!rehearsal) return;
    rehearse({
      key: `presentation-${rehearsal}`,
      build: () => document.createElement("div"),
      frame: (u, opaque) => {
        if (presentedNow.current) return;
        setPhase((p) => (p === "closed" ? "rehearsing" : p));
        const el = panel.current;
        const page = el?.parentElement;
        if (!el || !page || page.dataset.phase !== "rehearsing") return;
        frame.current(true, springProgress(u * 500, inSpring.response, inSpring.damping));
        // Faint over all of it, then opaque through one device pixel at its middle.
        setAlpha(page, opaque ? 1 : WARM.alpha);
        // (Over what its frame wrote on the panel: a panel that fades itself would show, faint phase or not.)
        if (el.style.getPropertyValue("--pres-alpha")) setAlpha(el, opaque ? 1 : WARM.alpha);
        if (opaque) {
          const x = el.offsetLeft + el.offsetWidth / 2;
          const y = el.offsetTop + el.offsetHeight / 2;
          if (!page.style.overflow) {
            page.style.overflow = "hidden";
            page.style.width = page.style.height = `${1 / (window.devicePixelRatio || 1)}px`;
            page.style.left = `${page.offsetLeft + x}px`;
            page.style.top = `${page.offsetTop + y}px`;
          }
          el.style.transform = `translate(${-x}px, ${-y}px) ${el.style.transform}`;
        }
      },
      done: () => setPhase((p) => (p === "rehearsing" ? "closed" : p)),
    });
  }, [rehearsal]); // eslint-disable-line react-hooks/exhaustive-deps
  return phase;
}

function usePanelTouches(buttons: Frame[], act: (index: number) => void, finger?: (event: { clientX: number; clientY: number } | null) => void) {
  const [pressed, setPressed] = useState(-1);
  const down = useRef(false);
  const rectOf = (event: ReactPointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const k = event.currentTarget.offsetWidth / (box.width || 1);
    return { x: (event.clientX - box.left) * k, y: (event.clientY - box.top) * k };
  };
  return {
    pressed,
    handlers: {
      onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
        if (event.button !== 0) return;
        down.current = true;
        const at = rectOf(event);
        setPressed(buttonAt(buttons, at.x, at.y));
        finger?.(event);
      },
      onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
        if (!down.current) return;
        const at = rectOf(event);
        setPressed(buttonAt(buttons, at.x, at.y));
        finger?.(event);
      },
      onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
        if (!down.current) return;
        down.current = false;
        const at = rectOf(event);
        const index = buttonAt(buttons, at.x, at.y);
        setPressed(-1);
        finger?.(null);
        if (index >= 0) act(index);
      },
      onPointerCancel() {
        down.current = false;
        setPressed(-1);
        finger?.(null);
      },
    },
  };
}

export function setAlpha(el: HTMLElement | null, alpha: number) {
  if (!el) return;
  el.style.setProperty("--glass-alpha", alpha.toFixed(4));
  el.style.setProperty("--pres-alpha", alpha.toFixed(4));
}

/** A button's action, then the presentation goes. */
function useAct(items: PresentationAction[], close: () => void) {
  const latest = useRef({ items, close });
  useLayoutEffect(() => {
    latest.current = { items, close };
  });
  return useCallback((index: number) => {
    latest.current.items[index]?.onAction?.();
    latest.current.close();
  }, []);
}

/** Two buttons share a row while each label is at most this wide (140 pt, 12 pt in each side): a guess from one case either way. */
const SIDE_LABEL = 116;

export type AlertProps = OpenProps & {
  title: string;
  message?: string;
  /** Default: one OK button. */
  actions?: PresentationAction[];
  /** A text field above the buttons. */
  textField?: TextField;
  /** An element that opens it when clicked. */
  trigger?: ReactElement;
};

/**
 * An alert: a glass panel centered in the window over a dim. A tap outside is refused; Escape takes its cancel button if it
 * has one. Its panel is interactive glass: it swells, lights and leans after a finger.
 */
export function Alert({ title, message, actions, textField, trigger, open, defaultOpen, onOpenChange }: AlertProps) {
  const { scheme } = useGlassSettings();
  const render = useGlassRender();
  const live = render === "glass";
  const still = useReducedMotion();
  const { idiom, window: win } = usePresentationEnvironment();
  const [isOpen, setOpen] = useOpenState(open, defaultOpen, onOpenChange);
  const items = actions?.length ? actions : [{ label: "OK" }];
  const width = LAYOUT.alertWidth;
  const titleStyle = message ? TEXT.title : TEXT.loneTitle;
  const { measured, probe } = useMeasured(
    width - 2 * LAYOUT.textInset,
    title,
    titleStyle,
    message,
    TEXT.message,
    items.map((a) => a.label),
  );
  const panel = useRef<HTMLDivElement>(null);
  const rehearsalKey = live && measured && win ? `alert-${scheme}-${message ? 1 : 0}-${items.length}-${idiom}` : null;
  const phase = usePresentation(
    panel,
    isOpen,
    (entering, p) => {
      const el = panel.current;
      const page = el?.parentElement;
      if (!el || !page) return;
      if (entering) {
        el.style.transform = `scale(${MOTION.alertIn.from + (1 - MOTION.alertIn.from) * p})`;
        setAlpha(page, Math.min(1, Math.max(0, p)));
      } else {
        setAlpha(page, Math.max(0, 1 - p));
      }
    },
    MOTION.alertIn,
    MOTION.alertOut,
    MOTION.alertIn.after,
    () => MOTION.alertOut.after,
    rehearsalKey,
  );
  const presented = phase !== "closed" && phase !== "rehearsing";
  const sideBySide = items.length === 2 && !!measured && measured.labels.every((w) => w <= SIDE_LABEL);
  const room = win ? roomOf(idiom, win.width, win.height) : null;
  const ordered = sideBySide ? [...items].sort((a, b) => Number(b.role === "cancel") - Number(a.role === "cancel")) : [...items].sort((a, b) => Number(a.role === "cancel") - Number(b.role === "cancel"));
  const base = measured && room ? panelLayout("alert", idiom, width, measured, ordered.length, room.panelBottom - room.panelTop, true, !!message, sideBySide) : null;
  const layout = base && textField ? { ...base, height: base.height + LAYOUT.buttonHeight + 16, actionsTop: base.actionsTop + LAYOUT.buttonHeight + 16 } : base;
  const shift = textField ? LAYOUT.buttonHeight + 16 : 0;
  const shiftedButtons = layout ? layout.buttons.map((b) => ({ ...b, y: b.y + shift })) : [];
  const act = useAct(ordered, () => setOpen(false));
  // Under a finger the panel leans after it (engine/lean.ts): a little, for its size, about its center.
  const leaner = useRef<ReturnType<typeof createLeaner> | null>(null);
  const finger = useCallback(
    (event: { clientX: number; clientY: number } | null) => {
      const el = panel.current;
      const page = el?.parentElement;
      if (!event) return leaner.current?.release();
      if (!el || !page || still) return;
      leaner.current ??= createLeaner((lean) => {
        const box = panel.current;
        if (box) box.style.transform = lean ? leanTransform(lean, box.offsetWidth, box.offsetHeight) : "";
      });
      const r = page.getBoundingClientRect();
      leaner.current.to(leanOf(ALERT_LEAN, el.offsetWidth, el.offsetHeight, event.clientX - r.left - el.offsetLeft - el.offsetWidth / 2, event.clientY - r.top - el.offsetTop - el.offsetHeight / 2, 0, 0));
    },
    [still],
  );
  useEffect(() => () => leaner.current?.stop(), []);
  const touches = usePanelTouches(shiftedButtons, act, finger);
  const safe = safeOfAlert(idiom);
  useModalFocus(panel, presented && phase !== "closing", () => {
    const cancel = ordered.findIndex((a) => a.role === "cancel");
    if (cancel >= 0) act(cancel);
  });
  const panelId = useId();
  const titleId = `${panelId}-title`;
  const messageId = `${panelId}-message`;
  const { node: triggerNode } = useTrigger(trigger, { open: isOpen, onOpen: () => setOpen(true), popup: "dialog", controls: panelId });
  usePreparedMaps(scheme, layout ? { width, height: layout.height } : null, live, undefined, true);
  const frame = layout && win ? { x: Math.round(((win.width - safe.left - safe.right - width) / 2 + safe.left) * 3) / 3, y: snap((win.height - safe.top - safe.bottom - layout.height) / 2 + safe.top, scaleOfDevice(idiom)) } : { x: 0, y: 0 };
  return (
    <>
      {triggerNode}
      {probe}
      {win ? (
        <PresentationLayer scheme={scheme} dim phase={phase} onOutside={null} frame={win}>
          {layout && measured ? (
            <div
              ref={panel}
              id={panelId}
              className="glass-pres-panel"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby={titleId}
              aria-describedby={message ? messageId : undefined}
              tabIndex={-1}
              style={{ left: frame.x, top: frame.y, width, height: layout.height }}
              {...touches.handlers}
            >
              <div className="glass-pres-shadow" style={{ borderRadius: LAYOUT.radius, boxShadow: glassShadow(Math.min(width, layout.height), scheme) }} />
              {render === "none" ? <PlainPanel scheme={scheme} /> : null}
              <GlassEffect glass={{ interactive: true }} shape={{ type: "rect", cornerRadius: LAYOUT.radius }} width={width} height={layout.height} margin={GLASS_MARGIN} lensGrid={LENS_GRID} material={presentationMaterial(scheme)} style={{ boxShadow: "none" }} className="glass-pres-glass">
                <div className="glass-pres-ink" style={{ width, height: layout.height }}>
                  <PanelContent
                    kind="alert"
                    scheme={scheme}
                    vibrant={live}
                    layout={{ ...layout, buttons: shiftedButtons }}
                    title={title}
                    titleId={titleId}
                    message={message}
                    messageId={messageId}
                    loneStyle={TEXT.loneTitle}
                    actions={ordered}
                    titleAlign={message ? "left" : "center"}
                    width={width}
                    idiom={idiom}
                    pressed={touches.pressed}
                    field={textField}
                    onAct={act}
                  />
                </div>
              </GlassEffect>
            </div>
          ) : null}
        </PresentationLayer>
      ) : null}
    </>
  );
}

/** `measureAgain`: a change reads the anchor's box again (the page may have moved it since it was first read). */
export function useSource(source: Anchor | undefined, trigger: RefObject<HTMLElement | null>, presented: boolean, measureAgain?: unknown): Frame | null {
  const [frame, setFrame] = useState<Frame | null>(null);
  useLayoutEffect(() => {
    if (!presented) return;
    if (source && "x" in source) return setFrame((last) => (last && last.x === source.x && last.y === source.y && last.width === source.width && last.height === source.height ? last : source));
    const el = source?.current ?? trigger.current;
    if (!el) return setFrame(null);
    const box = restingRect(el);
    setFrame((last) => (last && last.x === box.x && last.y === box.y && last.width === box.width && last.height === box.height ? last : { x: box.x, y: box.y, width: box.width, height: box.height }));
  }, [source, trigger, presented, measureAgain]);
  return frame;
}

/** The bubble's glass and tail, its content, its motion: a dialog or a popover. */
function Bubble({ id, kind, labelledBy, label, placed, scheme, children, handlers, panel, phase, win, onOutside, onEscape }: { id: string; kind: "dialog" | "popover"; labelledBy?: string; label?: string; placed: Placed; scheme: Scheme; children: ReactNode; handlers?: object; panel: RefObject<HTMLDivElement | null>; phase: Phase; win: Frame; onOutside: () => void; onEscape: () => void }) {
  const { body, tail } = placed;
  const plain = useGlassRender() === "none";
  useModalFocus(panel, phase === "opening" || phase === "open", onEscape);
  const short = Math.min(body.width, body.height);
  return (
    <PresentationLayer scheme={scheme} dim={false} phase={phase} onOutside={onOutside} frame={win}>
      <div ref={panel} id={id} className="glass-pres-panel" data-kind={kind} role="dialog" aria-modal="true" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : label} tabIndex={-1} style={{ left: body.x, top: body.y, width: body.width, height: body.height }} {...handlers}>
        <div className="glass-pres-shadow" style={{ borderRadius: LAYOUT.radius, boxShadow: glassShadow(short, scheme) }} />
        {plain ? <PlainPanel scheme={scheme} /> : null}
        <GlassEffect shape={{ type: "rect", cornerRadius: LAYOUT.radius }} width={body.width} height={body.height} margin={GLASS_MARGIN} lensGrid={LENS_GRID} material={presentationMaterial(scheme)} tail={tail} style={{ boxShadow: "none" }} className="glass-pres-glass">
          <div className="glass-pres-ink" style={{ width: body.width, height: body.height }}>
            {children}
          </div>
        </GlassEffect>
      </div>
    </PresentationLayer>
  );
}

/** Scale from `origin` (px in the panel) and opacity on one curve. */
function bubbleFrame(panel: HTMLElement, origin: { x: number; y: number }, s: number) {
  panel.style.transformOrigin = `${origin.x}px ${origin.y}px`;
  panel.style.transform = `scale(${Math.max(0.0001, s)})`;
  setAlpha(panel, Math.min(1, Math.max(0, s)));
}

const tipIn = (placed: Placed) => ({ x: placed.tip.x - placed.body.x, y: placed.tip.y - placed.body.y });

/** The body with its tail's box, relative to the body. */
function bubbleBox(placed: Placed) {
  const { body, tail } = placed;
  const T = LAYOUT.tail;
  return {
    x: tail.side === "left" ? -T : 0,
    y: tail.side === "top" ? -T : 0,
    width: body.width + (tail.side === "left" || tail.side === "right" ? T : 0),
    height: body.height + (tail.side === "top" || tail.side === "bottom" ? T : 0),
  };
}

export type ConfirmationDialogProps = OpenProps & {
  title: string;
  /** `automatic` hides it, as iOS does. */
  titleVisibility?: "visible" | "hidden" | "automatic";
  message?: string;
  actions: PresentationAction[];
  /** An element that opens it when clicked, and that it points at. */
  trigger?: ReactElement;
  /** What it points at, when not the trigger: an element, or a box in the viewport. */
  anchor?: Anchor;
};

/**
 * A confirmation dialog: a glass bubble pointing at its trigger or anchor. A tap outside dismisses; its `cancel` action isn't
 * drawn, Escape runs it.
 */
export function ConfirmationDialog({ title, titleVisibility = "automatic", message, actions, trigger, anchor, open, defaultOpen, onOpenChange }: ConfirmationDialogProps) {
  const { scheme } = useGlassSettings();
  const live = useGlassRender() === "glass";
  const { idiom, window: win } = usePresentationEnvironment();
  const [isOpen, setOpen] = useOpenState(open, defaultOpen, onOpenChange);
  const panelId = useId();
  const { node: triggerNode, ref: triggerRef } = useTrigger(trigger, { open: isOpen, onOpen: () => setOpen(true), popup: "dialog", controls: panelId });
  const width = LAYOUT.dialogWidth[idiom];
  const shownTitle = titleVisibility === "visible" ? title : undefined;
  const titleStyle = message ? TEXT.title : TEXT.loneTitle;
  const lone = !shownTitle && message;
  const { measured, probe } = useMeasured(width - 2 * LAYOUT.textInset, shownTitle, titleStyle, message, lone ? TEXT.loneTitle : TEXT.message, []);
  const items = actions.filter((a) => a.role !== "cancel");
  const srcFrame = useSource(anchor, triggerRef, true);
  const room = win ? roomOf(idiom, win.width, win.height) : null;
  const cancelAction = actions.find((a) => a.role === "cancel");
  const layout = measured && room ? panelLayout("dialog", idiom, width, measured, items.length, room.maxHeight, !!shownTitle, !!message, false) : null;
  const size = layout ? { width, height: layout.height } : null;
  const placed = size && srcFrame && win ? place(idiom, win, srcFrame, size) : null;
  const placedRef = useRef(placed);
  useLayoutEffect(() => {
    placedRef.current = placed;
  });
  const outside = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  const phase = usePresentation(
    panel,
    isOpen,
    (entering, p) => {
      const el = panel.current;
      const pl = placedRef.current;
      if (!el || !pl || !win || !srcFrame) return;
      if (entering) {
        // Grows from a point of its layout before it had a size (metrics.ts dialogAnchor), of the bubble with its tail.
        const a = dialogAnchor(idiom, win, srcFrame);
        const full = bubbleBox(pl);
        bubbleFrame(el, { x: full.x + a.x * full.width, y: full.y + a.y * full.height }, p);
      } else {
        bubbleFrame(el, tipIn(pl), 1 - p);
      }
    },
    MOTION.bubbleIn,
    MOTION.bubbleOut,
    MOTION.bubbleIn.dialogAfter,
    () => (outside.current ? MOTION.bubbleOut.afterOutside : MOTION.bubbleOut.afterButton),
    live && placed ? `dialog-${scheme}-${placed.tail.side}-${items.length}-${idiom}` : null,
  );
  const act = useAct(items, () => {
    outside.current = false;
    setOpen(false);
  });
  const touches = usePanelTouches(layout?.buttons ?? [], act);
  const titleId = `${panelId}-title`;
  usePreparedMaps(scheme, size, live, placed?.tail);
  return (
    <>
      {triggerNode}
      {probe}
      {win && layout && placed && measured ? (
        <Bubble
          id={panelId}
          kind="dialog"
          labelledBy={shownTitle ? titleId : undefined}
          label={title}
          placed={placed}
          scheme={scheme}
          handlers={touches.handlers}
          panel={panel}
          phase={phase}
          win={win}
          onOutside={() => {
            outside.current = true;
            setOpen(false);
          }}
          onEscape={() => {
            cancelAction?.onAction?.();
            outside.current = true;
            setOpen(false);
          }}
        >
          <PanelContent kind="dialog" scheme={scheme} vibrant={live} layout={layout} title={shownTitle} titleId={titleId} message={message} loneStyle={TEXT.loneTitle} actions={items} titleAlign={shownTitle && message ? "left" : "center"} width={width} idiom={idiom} pressed={touches.pressed} onAct={act} />
        </Bubble>
      ) : null}
    </>
  );
}

const ARROW_EDGE: Record<NonNullable<PopoverProps["placement"]>, ArrowEdge> = { top: "bottom", bottom: "top", right: "leading", left: "trailing" };

export type PopoverProps = OpenProps & {
  children?: ReactNode;
  /** An element that opens it when clicked, and that it points at. */
  trigger?: ReactElement;
  /** What it points at, when not the trigger: an element, or a box in the viewport. */
  anchor?: Anchor;
  /** Which side of the anchor it goes on first. Default: above, else below, else beside, wherever it fits. */
  placement?: "top" | "bottom" | "left" | "right";
  /** On a phone: `popover` keeps the bubble, `sheet` shows the content in a sheet instead. */
  compactAdaptation?: "popover" | "sheet";
  "aria-label"?: string;
};

/** A popover: a glass bubble sized to its content, pointing at its trigger or anchor. A tap outside or Escape dismisses. */
export function Popover(props: PopoverProps) {
  return <PopoverWith {...props} />;
}

/** Popover with what only the library passes: `minTop` keeps a bubble beside its anchor below that y, its tail where it points. */
export function PopoverWith({ compactAdaptation = "popover", ...props }: PopoverProps & { minTop?: number }) {
  const { idiom } = usePresentationEnvironment();
  const [isOpen, setOpen] = useOpenState(props.open, props.defaultOpen, props.onOpenChange);
  if (idiom === "phone" && compactAdaptation === "sheet") return <PopoverSheet {...props} isOpen={isOpen} setOpen={setOpen} />;
  return <PopoverBubble {...props} isOpen={isOpen} setOpen={setOpen} />;
}

type Opened = { isOpen: boolean; setOpen: (open: boolean) => void };

function PopoverSheet({ children, trigger, isOpen, setOpen, "aria-label": label }: PopoverProps & Opened) {
  const id = useId();
  const { node } = useTrigger(trigger, { open: isOpen, onOpen: () => setOpen(true), popup: "dialog", controls: id });
  return (
    <>
      {node}
      <Sheet id={id} open={isOpen} onOpenChange={setOpen} aria-label={label ?? "Popover"}>
        <div className="glass-pres-popover-sheet">{children}</div>
      </Sheet>
    </>
  );
}

/** Content's size laid out on its own, as wide as it wants: read through a transform-free moment, restyled back at once. */
function naturalSize(el: HTMLElement) {
  const { width, height, display } = el.style;
  el.style.width = "max-content";
  el.style.height = "auto";
  el.style.display = "block";
  const r = el.getBoundingClientRect();
  el.style.width = width;
  el.style.height = height;
  el.style.display = display;
  return { width: r.width, height: r.height };
}

function PopoverBubble({ children, trigger, anchor, placement, isOpen, setOpen, minTop, "aria-label": label }: PopoverProps & Opened & { minTop?: number }) {
  const { scheme } = useGlassSettings();
  const live = useGlassRender() === "glass";
  const { idiom, window: win } = usePresentationEnvironment();
  const panelId = useId();
  const { node: triggerNode, ref: triggerRef } = useTrigger(trigger, { open: isOpen, onOpen: () => setOpen(true), popup: "dialog", controls: panelId });
  const probe = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const srcFrame = useSource(anchor, triggerRef, true, isOpen);
  const room = win ? roomOf(idiom, win.width, win.height) : null;
  const scale = scaleOfDevice(idiom);
  const panel = useRef<HTMLDivElement>(null);
  const size = natural && room ? { width: Math.min(ceilTo(Math.max(natural.width, LAYOUT.minBubble), scale), room.maxX - room.minX), height: Math.min(ceilTo(Math.max(natural.height, LAYOUT.minBubble), scale), room.maxHeight) } : null;
  const laid = size && srcFrame && win ? place(idiom, win, srcFrame, size, placement ? ARROW_EDGE[placement] : undefined, true) : null;
  const placed = laid && minTop !== undefined && laid.body.y < minTop && (laid.tail.side === "left" || laid.tail.side === "right") ? { ...laid, body: { ...laid.body, y: minTop }, tail: { ...laid.tail, at: laid.tail.at - (minTop - laid.body.y) } } : laid;
  const placedRef = useRef(placed);
  useLayoutEffect(() => {
    placedRef.current = placed;
  });
  const phase = usePresentation(
    panel,
    isOpen,
    (entering, p) => {
      const el = panel.current;
      const pl = placedRef.current;
      if (el && pl) bubbleFrame(el, tipIn(pl), entering ? p : 1 - p);
    },
    MOTION.bubbleIn,
    MOTION.bubbleOut,
    MOTION.bubbleIn.popoverAfter,
    () => MOTION.bubbleOut.afterOutside,
    live && placed ? `popover-${scheme}-${placed.tail.side}-${idiom}` : null,
  );
  const shown = phase === "opening" || phase === "open" || phase === "closing";
  // The content is mounted once: closed (or not yet sized), in an unseen probe that sizes it ahead of time; shown, in the bubble, measured at rest.
  useLayoutEffect(() => {
    let live = true;
    const measure = () => {
      if (!live) return;
      const box = probe.current ? probe.current.getBoundingClientRect() : phase === "open" && content.current ? naturalSize(content.current) : null;
      if (box) setNatural((n) => (n && n.width === box.width && n.height === box.height ? n : { width: box.width, height: box.height }));
    };
    measure();
    void document.fonts?.ready.then(measure);
    return () => {
      live = false;
    };
  });
  usePreparedMaps(scheme, placed?.body ?? null, live, placed?.tail);
  return (
    <>
      {triggerNode}
      {shown && natural ? null : (
        <div ref={probe} className="glass-pres-measure" aria-hidden="true" inert style={{ width: "max-content" }}>
          {children}
        </div>
      )}
      {win && placed && size ? (
        <Bubble id={panelId} kind="popover" label={label} placed={placed} scheme={scheme} panel={panel} phase={phase} win={win} onOutside={() => setOpen(false)} onEscape={() => setOpen(false)}>
          {shown ? (
            <div ref={content} className="glass-pres-popover-content" style={{ width: placed.body.width, height: placed.body.height, color: VIBRANT[scheme].primary }}>
              {children}
            </div>
          ) : null}
        </Bubble>
      ) : null}
    </>
  );
}
