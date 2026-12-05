"use client";

import { type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { glassShadow, pressScale } from "../container/motion";
import { createLeaner, leanOf, leanTransform } from "../engine/lean";
import { acquireMaps } from "../engine/mapCache";
import { rehearse, WARM } from "../engine/warmup";
import type { Tail } from "../engine/shape";
import { GlassEffect } from "../GlassEffect";
import { Sheet } from "../sheet/Sheet";
import { useGlassSettings } from "../GlassProvider";
import { springProgress } from "../tabview/spring";
import { presentationMaterial } from "./material";
import { type Phase, PresentationLayer, runSpring, useModalFocus, usePresentationEnvironment } from "./layer";
import { ALERT_LEAN, type ArrowEdge, ceilTo, dialogAnchor, type Frame, type Idiom, LAYOUT, MOTION, place, type Placed, roomOf, safeOfAlert, type Scheme, scaleOfDevice, snap, TEXT, VIBRANT } from "./metrics";
import { VibrantFill, VibrantText } from "./vibrant";
import "./presentation.css";

/** A button of an alert or dialog: SwiftUI's `Button(title, role:, action:)`. */
export type PresentationAction = { title: string; role?: "destructive" | "cancel"; action?: () => void };

/** Which measured sizes draw the glass, if not its own. */
export type GlassTuning = { frostSize?: number; tableSize?: number };

/** The panel's maps ready ahead of time, closed or not, so presenting doesn't wait on a worker. */
export function usePreparedMaps(scheme: Scheme, size: { width: number; height: number } | null, tail?: Tail, interactive = false, radius: number = LAYOUT.radius) {
  const { width, height } = size ?? { width: 0, height: 0 };
  const side = tail?.side;
  const at = tail?.at;
  useEffect(() => {
    if (!width || !height) return;
    const resolution = Math.max(1, Math.round(window.devicePixelRatio || 1));
    const margin = { top: GLASS_MARGIN, right: GLASS_MARGIN, bottom: GLASS_MARGIN, left: GLASS_MARGIN };
    const shape = { width, height, radius, continuous: true, ...(side ? { tail: { side, at: at! } } : null), lensGrid: LENS_GRID };
    const material = presentationMaterial(scheme);
    const release = acquireMaps(material, { shape, margins: margin, resolution, tiled: false }, () => {}, "speculative");
    if (!interactive) return release;
    // What it draws pressed: its readiness waits on these too.
    const s = pressScale(width, height);
    const pressed = { width: width * s, height: height * s, radius: LAYOUT.radius * s, continuous: true, tableSize: Math.min(width, height), lensGrid: LENS_GRID };
    const releasePressed = acquireMaps(material, { shape: pressed, margins: margin, resolution, tiled: false }, () => {}, "pressed");
    return () => {
      release();
      releasePressed();
    };
  }, [scheme, width, height, side, at, interactive, radius]);
}

const GLASS_MARGIN = 40;
const LENS_GRID = 1;

const LINE = 1.2109375;
const lineHeight = (size: number, scale: number) => ceilTo(size * LINE, scale);

type Measured = { titleH: number; messageH: number; labels: number[]; height: number };

/** The title, message and labels laid out once, unseen, at the panel's text width. */
function useMeasured(width: number, title: string | undefined, titleStyle: { size: number; weight: number }, message: string | undefined, messageStyle: { size: number; weight: number }, labels: string[], content: boolean) {
  const box = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<Measured | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const el = box.current;
      if (!el) return;
      const part = (name: string) => el.querySelector<HTMLElement>(`[data-m="${name}"]`);
      const next = {
        titleH: part("title")?.getBoundingClientRect().height ?? 0,
        messageH: part("message")?.getBoundingClientRect().height ?? 0,
        labels: [...el.querySelectorAll<HTMLElement>('[data-m="label"]')].map((l) => l.getBoundingClientRect().width),
        height: 0,
      };
      setMeasured((last) => (last && JSON.stringify(last) === JSON.stringify(next) ? last : next));
    };
    measure();
    document.fonts?.ready.then(measure);
  }, [width, title, message, labels.join("\n"), titleStyle.size, titleStyle.weight, messageStyle.size, messageStyle.weight]); // eslint-disable-line react-hooks/exhaustive-deps
  const probe = content ? null : (
    <div ref={box} className="pres-measure" aria-hidden="true" style={{ width }}>
      {title ? (
        <div data-m="title" style={{ font: `${titleStyle.weight} ${titleStyle.size}px/${titleStyle.size * LINE}px Inter, sans-serif` }}>
          {title}
        </div>
      ) : null}
      {message ? (
        <div data-m="message" style={{ font: `${messageStyle.weight} ${messageStyle.size}px/${messageStyle.size * LINE}px Inter, sans-serif` }}>
          {message}
        </div>
      ) : null}
      {labels.map((l, i) => (
        <span key={i} data-m="label" style={{ font: `${TEXT.button.weight} ${TEXT.button.size}px Inter, sans-serif`, display: "inline-block", whiteSpace: "nowrap" }}>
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
  // Past the room: the header squeezes; long text scrolls with the buttons fixed, many buttons scroll under a short header.
  const compact = (hasTitle ? line : 0) + (both ? lineHeight(15, scale) : 0);
  if (actions <= room / 2) {
    const headerH = room - actions;
    return { width, height: room, headerH, titleTop: compactTop, messageTop: compactTop + (hasTitle ? titleH : 0), buttons: frames(headerH + P), scroll: "header", actionsTop: headerH };
  }
  const headerH = compactTop + compact + (both ? compactEnd.both : compactEnd.lone);
  return { width, height: room, headerH, titleTop: compactTop, messageTop: compactTop + (hasTitle ? titleH : 0), buttons: frames(headerH + P), scroll: "buttons", actionsTop: headerH };
}

/** Which button a point in the panel's coordinates is on. */
const buttonAt = (buttons: Frame[], x: number, y: number) => buttons.findIndex((b) => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height);

type PanelProps = {
  kind: "alert" | "dialog";
  scheme: Scheme;
  layout: Layout;
  title?: string;
  message?: string;
  loneStyle: { size: number; weight: number };
  actions: PresentationAction[];
  titleAlign: "left" | "center";
  width: number;
  idiom: Idiom;
  pressed: number;
  field?: { placeholder: string; value: string; onChange: (value: string) => void };
  onAct: (index: number) => void;
};

/** The header's text and the buttons. */
function PanelContent({ scheme, layout, title, message, loneStyle, actions, titleAlign, width, idiom, pressed, field, onAct }: PanelProps) {
  const scale = scaleOfDevice(idiom);
  const hasTitle = !!title;
  const hasMessage = !!message;
  const both = hasTitle && hasMessage;
  const inset = LAYOUT.textInset;
  const textWidth = width - 2 * inset;
  const titleFont = both ? TEXT.title : loneStyle;
  const titleCss: CSSProperties = { font: `${titleFont.weight} ${titleFont.size}px/${titleFont.size * LINE}px Inter, sans-serif`, textAlign: titleAlign, color: VIBRANT[scheme].primary };
  const messageSize = hasTitle ? TEXT.message : loneStyle;
  const header = (
    <>
      {title ? (
        <div className="pres-text" role="heading" aria-level={2} style={{ left: inset, top: layout.titleTop, width: textWidth, ...titleCss }}>
          {title}
        </div>
      ) : null}
      {message ? (
        hasTitle ? (
          <VibrantText className="pres-text pres-text--ink" scheme={scheme} ink="secondary" size={messageSize.size} weight={messageSize.weight} lineHeight={messageSize.size * LINE} style={{ left: inset, top: layout.messageTop, width: textWidth, font: `${messageSize.weight} ${messageSize.size}px/${messageSize.size * LINE}px Inter, sans-serif`, textAlign: titleAlign }}>
            {message}
          </VibrantText>
        ) : (
          <div className="pres-text" style={{ left: inset, top: layout.messageTop, width: textWidth, font: `${messageSize.weight} ${messageSize.size}px/${messageSize.size * LINE}px Inter, sans-serif`, textAlign: "center", color: VIBRANT[scheme].primary }}>
            {message}
          </div>
        )
      ) : null}
    </>
  );
  const fieldTop = layout.actionsTop + LAYOUT.padding;
  const shift = field ? LAYOUT.buttonHeight + 20 : 0;
  return (
    <>
      {layout.scroll === "header" ? (
        <div className="pres-scroll" style={{ height: layout.headerH, width }}>
          <div style={{ position: "relative", height: layout.messageTop + 2000 }}>{header}</div>
        </div>
      ) : (
        header
      )}
      {field ? (
        <label className="pres-field" style={{ left: 15, top: fieldTop - (LAYOUT.buttonHeight + 4), width: width - 30, height: LAYOUT.buttonHeight }}>
          <VibrantFill scheme={scheme} className="pres-fill" style={{ inset: 0, borderRadius: LAYOUT.buttonRadius }} />
          <input aria-label={field.placeholder} placeholder={field.placeholder} value={field.value} onChange={(e) => field.onChange(e.target.value)} style={{ color: VIBRANT[scheme].primary }} />
        </label>
      ) : null}
      <div className={layout.scroll === "buttons" ? "pres-scroll" : undefined} style={layout.scroll === "buttons" ? { position: "absolute", left: 0, top: layout.actionsTop, width, height: layout.height - layout.actionsTop } : undefined}>
        {layout.buttons.map((b, i) => {
          const a = actions[i];
          const y = (layout.scroll === "buttons" ? b.y - layout.actionsTop : b.y) + shift - (field ? 20 + LAYOUT.buttonHeight : 0);
          const down = pressed === i;
          const ink = a.role === "destructive" ? "destructive" : null;
          return (
            <button
              key={i}
              type="button"
              className="pres-button"
              data-pressed={down || undefined}
              style={{ left: b.x, top: y, width: b.width, height: b.height, borderRadius: LAYOUT.buttonRadius }}
              onClick={(event) => {
                // Keyboard only: pointer presses act on release in the panel's own handler (detail > 0).
                if (event.detail === 0) onAct(i);
              }}
            >
              <VibrantFill scheme={scheme} className="pres-fill" style={{ inset: 0, borderRadius: LAYOUT.buttonRadius }} />
              {ink ? (
                <VibrantText className="pres-label pres-label--ink" scheme={scheme} ink={ink} size={TEXT.button.size} weight={TEXT.button.weight} lineHeight={lineHeight(TEXT.button.size, scale)} style={{ font: `${TEXT.button.weight} ${TEXT.button.size}px/${lineHeight(TEXT.button.size, scale)}px Inter, sans-serif` }}>
                  {a.title}
                </VibrantText>
              ) : (
                <span className="pres-label" style={{ color: VIBRANT[scheme].primary, font: `${TEXT.button.weight} ${TEXT.button.size}px/${lineHeight(TEXT.button.size, scale)}px Inter, sans-serif` }}>
                  {a.title}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}

/** Runs one presentation's phases: holds until glass is ready, then the entry spring; asks to go, runs the exit, closes. */
export function usePresentation(panel: RefObject<HTMLDivElement | null>, isPresented: boolean, onFrame: (entering: boolean, p: number) => void, inSpring: { response: number; damping: number }, outSpring: { response: number; damping: number }, afterOpen: number, afterClose: () => number, rehearsal: string | null, near?: RefObject<HTMLElement | null>) {
  const [phase, setPhase] = useState<Phase>("closed");
  const frame = useRef(onFrame);
  const cancel = useRef<(() => void) | null>(null);
  const openedAt = useRef(0);
  useLayoutEffect(() => {
    frame.current = onFrame;
  });
  // During render, as React has it for state following a prop.
  const [seen, setSeen] = useState(false);
  if (seen !== isPresented) {
    setSeen(isPresented);
    if (isPresented) setPhase("opening");
    else if (phase === "open" || phase === "opening") setPhase("closing");
  }
  // Presented while a rehearsal runs: its layer's been squeezed to a pixel, so a new one, after one frame closed.
  const presentedNow = useRef(isPresented);
  useLayoutEffect(() => {
    presentedNow.current = isPresented;
    if (!isPresented || phase !== "rehearsing") return;
    setPhase("closed");
    const raf = requestAnimationFrame(() => setPhase("opening"));
    return () => cancelAnimationFrame(raf);
  }, [isPresented, phase]);
  useLayoutEffect(() => {
    if (phase === "opening") openedAt.current = performance.now();
    return () => cancel.current?.();
  }, [phase]);
  useEffect(() => {
    if (phase === "opening") {
      let timer = 0;
      let live = true;
      // Glass that isn't ready yet: the entry waits for it (nothing shows until then).
      const start = () => {
        if (!live) return;
        const glass = panel.current?.querySelector<HTMLElement>(".glass-effect");
        if (!glass || glass.dataset.ready !== "true") {
          timer = window.setTimeout(start, 8);
          return;
        }
        cancel.current = runSpring(inSpring, (p) => frame.current(true, p), () => {
          // At rest, no transform: a transformed layer isn't snapped to pixels.
          if (panel.current) panel.current.style.transform = "";
          setPhase("open");
        });
      };
      timer = window.setTimeout(start, Math.max(0, afterOpen - (performance.now() - openedAt.current)));
      return () => {
        live = false;
        clearTimeout(timer);
        cancel.current?.();
      };
    }
    if (phase === "closing") {
      let live = true;
      const timer = window.setTimeout(() => {
        if (live) cancel.current = runSpring(outSpring, (p) => frame.current(false, p), () => setPhase("closed"));
      }, afterClose());
      return () => {
        live = false;
        clearTimeout(timer);
        cancel.current?.();
      };
    }
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!rehearsal) return;
    return rehearse({
      key: `presentation-${rehearsal}`,
      near: near?.current,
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

type BaseProps = { isPresented: boolean; onDismiss?: () => void };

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

/**
 * SwiftUI `.alert(title, isPresented:) { actions } message: { message }`. Centered in the safe area over a dim; refuses
 * touches outside; Escape takes its cancel button if it has one.
 */
export function Alert({ title, message, actions, field, isPresented, onDismiss, glass }: BaseProps & { title: string; message?: string; actions?: PresentationAction[]; field?: PanelProps["field"]; glass?: GlassTuning }) {
  const { scheme } = useGlassSettings();
  const { idiom, window: win, root } = usePresentationEnvironment();
  const items = actions?.length ? actions : [{ title: "OK" }];
  const width = LAYOUT.alertWidth;
  const titleStyle = message ? TEXT.title : TEXT.loneTitle;
  const { measured, probe } = useMeasured(width - 2 * LAYOUT.textInset, title, titleStyle, message, TEXT.message, items.map((a) => a.title), false);
  const panel = useRef<HTMLDivElement>(null);
  const rehearsalKey = measured && win ? `alert-${scheme}-${message ? 1 : 0}-${items.length}-${idiom}` : null;
  const phase = usePresentation(
    panel,
    isPresented,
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
  const room = win ? (roomOf(idiom, win.width, win.height).panelBottom - roomOf(idiom, win.width, win.height).panelTop) : 0;
  const ordered = sideBySide ? [...items].sort((a, b) => Number(b.role === "cancel") - Number(a.role === "cancel")) : [...items].sort((a, b) => Number(a.role === "cancel") - Number(b.role === "cancel"));
  const base = measured && win ? panelLayout("alert", idiom, width, measured, ordered.length, room, true, !!message, sideBySide) : null;
  const layout = base && field ? { ...base, height: base.height + LAYOUT.buttonHeight + 16, actionsTop: base.actionsTop + LAYOUT.buttonHeight + 16 } : base;
  const shift = field ? LAYOUT.buttonHeight + 16 : 0;
  const shiftedButtons = layout ? layout.buttons.map((b) => ({ ...b, y: b.y + shift })) : [];
  const act = useAct(ordered, onDismiss);
  // Under a finger the panel leans after it (engine/lean.ts): a little, for its size, about its center.
  const leaner = useRef<ReturnType<typeof createLeaner> | null>(null);
  const finger = useCallback((event: { clientX: number; clientY: number } | null) => {
    const el = panel.current;
    const page = el?.parentElement;
    if (!event) return leaner.current?.release();
    if (!el || !page) return;
    leaner.current ??= createLeaner((lean) => {
      const box = panel.current;
      if (box) box.style.transform = lean ? leanTransform(lean, box.offsetWidth, box.offsetHeight) : "";
    });
    const r = page.getBoundingClientRect();
    leaner.current.to(leanOf(ALERT_LEAN, el.offsetWidth, el.offsetHeight, event.clientX - r.left - el.offsetLeft - el.offsetWidth / 2, event.clientY - r.top - el.offsetTop - el.offsetHeight / 2, 0, 0));
  }, []);
  useEffect(() => () => leaner.current?.stop(), []);
  const touches = usePanelTouches(shiftedButtons, act, finger);
  const safe = safeOfAlert(idiom);
  useModalFocus(panel, presented && phase !== "closing", () => {
    const cancel = ordered.findIndex((a) => a.role === "cancel");
    if (cancel >= 0) act(cancel);
  });
  const labelId = useId();
  usePreparedMaps(scheme, layout ? { width, height: layout.height } : null, undefined, true);
  if (!win) return <>{probe}</>;
  const frame = layout ? { x: Math.round(((win.width - safe.left - safe.right - width) / 2 + safe.left) * 3) / 3, y: snap((win.height - safe.top - safe.bottom - layout.height) / 2 + safe.top, scaleOfDevice(idiom)) } : { x: 0, y: 0 };
  return (
    <>
      {probe}
      <PresentationLayer scheme={scheme} dim phase={phase} onOutside={null} frame={win} root={root}>
        {layout && measured ? (
          <div ref={panel} className="pres-panel" role="alertdialog" aria-modal="true" aria-labelledby={labelId} tabIndex={-1} style={{ left: frame.x, top: frame.y, width, height: layout.height }} {...touches.handlers}>
            <span id={labelId} className="pres-sr">
              {title}
            </span>
            <div className="pres-shadow" style={{ borderRadius: LAYOUT.radius, boxShadow: glassShadow(Math.min(width, layout.height), scheme) }} />
            <GlassEffect glass={{ interactive: true }} shape={{ type: "rect", cornerRadius: LAYOUT.radius }} width={width} height={layout.height} margin={GLASS_MARGIN} lensGrid={LENS_GRID} material={presentationMaterial(scheme)} {...glass} style={{ boxShadow: "none" }} className="pres-glass">
              <div className="pres-ink" style={{ width, height: layout.height }}>
                <PanelContent kind="alert" scheme={scheme} layout={{ ...layout, buttons: shiftedButtons }} title={title} message={message} loneStyle={TEXT.loneTitle} actions={ordered} titleAlign={message ? "left" : "center"} width={width} idiom={idiom} pressed={touches.pressed} field={field} onAct={act} />
              </div>
            </GlassEffect>
          </div>
        ) : null}
      </PresentationLayer>
    </>
  );
}

/** Two buttons share a row while each label is at most this wide (140 pt, 12 pt in each side): a guess from one case either way, see presentation-facts. */
const SIDE_LABEL = 116;

/** A button's action, then the presentation goes. */
function useAct(items: PresentationAction[], onDismiss?: () => void) {
  const latest = useRef({ items, onDismiss });
  useLayoutEffect(() => {
    latest.current = { items, onDismiss };
  });
  return useCallback((index: number) => {
    latest.current.items[index]?.action?.();
    latest.current.onDismiss?.();
  }, []);
}

/** A source given as a frame has no element to watch: its rehearsal isn't held for the screen. */
const sourceRef = (source: RefObject<HTMLElement | null> | Frame | undefined) => (source && "current" in source ? source : undefined);

export function useSource(source: RefObject<HTMLElement | null> | Frame | undefined, win: { x: number; y: number } | null, presented: boolean): Frame | null {
  const [frame, setFrame] = useState<Frame | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      if (!presented || !win) return;
      if (!source) return setFrame(null);
      if ("x" in source) return setFrame(source);
      const box = source.current?.getBoundingClientRect();
      if (box) setFrame({ x: box.x - win.x, y: box.y - win.y, width: box.width, height: box.height });
    };
    measure();
  }, [source, presented, win]);
  return frame;
}

/** The bubble's glass and tail, its content, its motion: a dialog or a popover. */
function Bubble({ glass, kind, role, labelledBy, placed, scheme, children, handlers, panel, root, phase, win, onOutside, onEscape }: { glass?: GlassTuning; kind: "dialog" | "popover"; role: "dialog"; labelledBy?: string; placed: Placed; scheme: Scheme; children: ReactNode; handlers?: object; panel: RefObject<HTMLDivElement | null>; root: HTMLElement | null; phase: Phase; win: Frame; onOutside: () => void; onEscape: () => void }) {
  const { body, tail } = placed;
  useModalFocus(panel, phase === "opening" || phase === "open", onEscape);
  const short = Math.min(body.width, body.height);
  return (
    <PresentationLayer scheme={scheme} dim={false} phase={phase} onOutside={onOutside} frame={win} root={root}>
      <div ref={panel} className="pres-panel" data-kind={kind} role={role} aria-modal="true" aria-labelledby={labelledBy} tabIndex={-1} style={{ left: body.x, top: body.y, width: body.width, height: body.height }} {...handlers}>
        <div className="pres-shadow" style={{ borderRadius: LAYOUT.radius, boxShadow: glassShadow(short, scheme) }} />
        <GlassEffect shape={{ type: "rect", cornerRadius: LAYOUT.radius }} width={body.width} height={body.height} margin={GLASS_MARGIN} lensGrid={LENS_GRID} material={presentationMaterial(scheme)} tail={tail} {...glass} style={{ boxShadow: "none" }} className="pres-glass">
          <div className="pres-ink" style={{ width: body.width, height: body.height }}>
            {children}
          </div>
        </GlassEffect>
      </div>
    </PresentationLayer>
  );
}

/** The bubble's frame-by-frame: scale from `origin` (px in the panel) and opacity on one curve. */
function bubbleFrame(panel: HTMLElement, origin: { x: number; y: number }, s: number) {
  panel.style.transformOrigin = `${origin.x}px ${origin.y}px`;
  panel.style.transform = `scale(${Math.max(0.0001, s)})`;
  setAlpha(panel, Math.min(1, Math.max(0, s)));
}

const tipIn = (placed: Placed) => ({ x: placed.tip.x - placed.body.x, y: placed.tip.y - placed.body.y });

/**
 * SwiftUI `.confirmationDialog(title, isPresented:, titleVisibility:) { actions } message: { message }`: a bubble pointing at
 * `source` (an element, or a frame in the window). A tap outside dismisses; a `.cancel` button isn't drawn, Escape does it.
 */
export function ConfirmationDialog({ title, titleVisibility = "automatic", message, actions, source, isPresented, onDismiss, glass }: BaseProps & { title: string; titleVisibility?: "visible" | "hidden" | "automatic"; message?: string; actions: PresentationAction[]; source?: RefObject<HTMLElement | null> | Frame; glass?: GlassTuning }) {
  const { scheme } = useGlassSettings();
  const { idiom, window: win, root } = usePresentationEnvironment();
  const width = LAYOUT.dialogWidth[idiom];
  const shownTitle = titleVisibility === "visible" ? title : undefined;
  const titleStyle = message ? TEXT.title : TEXT.loneTitle;
  const lone = !shownTitle && message;
  const { measured, probe } = useMeasured(width - 2 * LAYOUT.textInset, shownTitle, titleStyle, message, lone ? TEXT.loneTitle : TEXT.message, [], false);
  const items = actions.filter((a) => a.role !== "cancel");
  const srcFrame = useSource(source, win, true);
  const room = win ? roomOf(idiom, win.width, win.height) : null;
  const cancelAction = actions.find((a) => a.role === "cancel");
  const layout = measured && win && room ? panelLayout("dialog", idiom, width, measured, items.length, room.maxHeight, !!shownTitle, !!message, false) : null;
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
    isPresented,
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
    placed ? `dialog-${scheme}-${placed.tail.side}-${items.length}-${idiom}` : null,
    sourceRef(source),
  );
  const act = useAct(items, onDismiss);
  const touches = usePanelTouches(layout?.buttons ?? [], act);
  const labelId = useId();
  usePreparedMaps(scheme, size, placed?.tail);
  if (!win || !layout || !placed || !measured) return <>{probe}</>;
  return (
    <>
      {probe}
      <Bubble
        glass={glass}
        kind="dialog"
        role="dialog"
        labelledBy={shownTitle ? labelId : undefined}
        placed={placed}
        scheme={scheme}
        handlers={touches.handlers}
        panel={panel}
        root={root}
        phase={phase}
        win={{ ...win }}
        onOutside={() => {
          outside.current = true;
          onDismiss?.();
        }}
        onEscape={() => {
          cancelAction?.action?.();
          outside.current = true;
          onDismiss?.();
        }}
      >
        {shownTitle ? (
          <span id={labelId} className="pres-sr">
            {shownTitle}
          </span>
        ) : null}
        <PanelContent kind="dialog" scheme={scheme} layout={layout} title={shownTitle} message={message} loneStyle={TEXT.loneTitle} actions={items} titleAlign={shownTitle && message ? "left" : "center"} width={width} idiom={idiom} pressed={touches.pressed} onAct={act} />
      </Bubble>
    </>
  );
}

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

/**
 * SwiftUI `.popover(isPresented:, arrowEdge:) { content }` with `.presentationCompactAdaptation(.popover)`: a bubble sized to
 * its content, pointing at `source`. A tap outside dismisses.
 * On a phone or the Duo's outer screen, `compactAdaptation` `sheet` or `automatic` (SwiftUI's default; here `popover`, what GlassDemo asks for) gives a large sheet of the content, centered in it, instead.
 */
export function Popover({ compactAdaptation = "popover", ...props }: BaseProps & { minTop?: number; children: ReactNode; source?: RefObject<HTMLElement | null> | Frame; arrowEdge?: ArrowEdge; glass?: GlassTuning; compactAdaptation?: "popover" | "none" | "sheet" | "automatic" }) {
  const { idiom, window: win } = usePresentationEnvironment();
  const compact = idiom === "phone" || idiom === "duoOuter" || (idiom === "pad" && !!win && win.width < 668);
  if (compact && (compactAdaptation === "sheet" || compactAdaptation === "automatic"))
    return (
      <Sheet isPresented={props.isPresented} onDismiss={props.onDismiss} aria-label="Popover">
        <div className="pres-popover-sheet">{props.children}</div>
      </Sheet>
    );
  return <PopoverBubble {...props} />;
}

function PopoverBubble({ children, source, arrowEdge, isPresented, onDismiss, glass, minTop }: BaseProps & { minTop?: number; children: ReactNode; source?: RefObject<HTMLElement | null> | Frame; arrowEdge?: ArrowEdge; glass?: GlassTuning }) {
  const { scheme } = useGlassSettings();
  const { idiom, window: win, root } = usePresentationEnvironment();
  const box = useRef<HTMLDivElement>(null);
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const srcFrame = useSource(source, win, true);
  const room = win ? roomOf(idiom, win.width, win.height) : null;
  const scale = scaleOfDevice(idiom);
  useLayoutEffect(() => {
    const measure = () => {
      const r = box.current?.getBoundingClientRect();
      if (r) setNatural((n) => (n && n.width === r.width && n.height === r.height ? n : { width: r.width, height: r.height }));
    };
    measure();
    document.fonts?.ready.then(measure);
  });
  const size = natural && room ? { width: Math.min(ceilTo(Math.max(natural.width, LAYOUT.minBubble), scale), room.maxX - room.minX), height: Math.min(ceilTo(Math.max(natural.height, LAYOUT.minBubble), scale), room.maxHeight) } : null;
  const laid = size && srcFrame && win ? place(idiom, win, srcFrame, size, arrowEdge, true) : null;
  // No higher than the caller says (a tall popover under the status bar): the tail stays where it points.
  const placed = laid && minTop !== undefined && laid.body.y < minTop && (laid.tail.side === "left" || laid.tail.side === "right") ? { ...laid, body: { ...laid.body, y: minTop }, tail: { ...laid.tail, at: laid.tail.at - (minTop - laid.body.y) } } : laid;
  const placedRef = useRef(placed);
  useLayoutEffect(() => {
    placedRef.current = placed;
  });
  const panel = useRef<HTMLDivElement>(null);
  const phase = usePresentation(
    panel,
    isPresented,
    (entering, p) => {
      const el = panel.current;
      const pl = placedRef.current;
      if (el && pl) bubbleFrame(el, tipIn(pl), entering ? p : 1 - p);
    },
    MOTION.bubbleIn,
    MOTION.bubbleOut,
    MOTION.bubbleIn.popoverAfter,
    () => MOTION.bubbleOut.afterOutside,
    placed ? `popover-${scheme}-${placed.tail.side}-${idiom}` : null,
    sourceRef(source),
  );
  usePreparedMaps(scheme, placed?.body ?? null, placed?.tail);
  const probe = (
    <div ref={box} className="pres-measure" aria-hidden="true" style={{ width: "max-content" }}>
      {children}
    </div>
  );
  if (!win || !placed || !size) return probe;
  return (
    <>
      {probe}
      <Bubble glass={glass} kind="popover" role="dialog" placed={placed} scheme={scheme} panel={panel} root={root} phase={phase} win={{ ...win }} onOutside={() => onDismiss?.()} onEscape={() => onDismiss?.()}>
        <div className="pres-popover-content" style={{ width: placed.body.width, height: placed.body.height, color: VIBRANT[scheme].primary }}>
          {children}
        </div>
      </Bubble>
    </>
  );
}
