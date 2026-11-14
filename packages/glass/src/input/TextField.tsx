"use client";

import { type ChangeEvent, type CSSProperties, type FocusEvent, type InputHTMLAttributes, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type Ref, type SyntheticEvent, type TextareaHTMLAttributes, type UIEvent, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { usePixelScale } from "../internal/pixel-scale";
import { useGlassSettings } from "../internal/settings";
import { now } from "../internal/testing";
import { useTextHost } from "../internal/text-host";
import { FieldEditMenu, type MenuAt, watchClipboard } from "./EditMenu";
import { useKeyboardInset } from "./keyboard";
import { BULLET, CARET, COLORS, EDITOR, FIELD, LINE, MENU, REVEAL_MS, ROUNDED, SELECTION, selectionFill } from "./metrics";

type FieldElement = HTMLInputElement | HTMLTextAreaElement;

export type TextFieldVariant = "automatic" | "plain" | "roundedBorder";

type Owned = "value" | "defaultValue" | "type" | "placeholder" | "className" | "style" | "children" | "onSubmit" | "size" | "autoCorrect";

type NotText = "height" | "width" | "src" | "alt" | "accept" | "capture" | "checked" | "defaultChecked" | "formAction" | "formEncType" | "formMethod" | "formNoValidate" | "formTarget" | "list" | "max" | "min" | "multiple" | "step";

type Shared = {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Return in a one-line field: it also ends editing. A vertical field and an editor take Return as a new line. */
  onSubmit?: (value: string) => void;
  tint?: string;
  autoCorrect?: boolean;
  editMenu?: boolean;
  className?: string;
  style?: CSSProperties;
  ref?: Ref<FieldElement>;
};

type Labeled = {
  placeholder?: string;
  label?: ReactNode;
  variant?: TextFieldVariant;
};

export type TextFieldProps = Shared &
  Labeled &
  Omit<InputHTMLAttributes<FieldElement>, Owned | NotText> & {
    axis?: "horizontal" | "vertical";
    lineLimit?: number | readonly [number, number];
  };

export type SecureFieldProps = Shared & Labeled & Omit<InputHTMLAttributes<HTMLInputElement>, Owned | NotText | "ref">;

export type TextEditorProps = Omit<Shared, "onSubmit"> &
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, Owned | "ref" | "rows" | "cols"> & {
    minHeight?: number;
    height?: number;
  };

/** How far past the field the handles' clip reaches above and to the sides: only its bottom clips. */
const CLIP = { top: 60, side: 60 };

type Kind = "field" | "secure" | "multi" | "editor";

type EngineProps = Shared &
  Labeled &
  Omit<InputHTMLAttributes<FieldElement>, Owned | NotText> & {
    kind: Kind;
    axisLines?: readonly [number, number];
    minHeight?: number;
    height?: number;
  };

function setRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === "function") ref(value);
  else if (ref) (ref as { current: T | null }).current = value;
}

function Engine(props: EngineProps) {
  const { kind, placeholder: placeholderProp, axisLines, variant = "automatic", label, value: given, defaultValue = "", onValueChange, onSubmit, tint, autoCorrect, editMenu = true, minHeight, height, className, style, ref: outerRef, onFocus, onBlur, onKeyDown, onChange, onScroll, onPointerDown, onPointerUp, onSelect, readOnly, spellCheck, ...native } = props;
  const { scheme } = useGlassSettings();
  const host = useTextHost();
  const pixel = usePixelScale();
  const colors = COLORS[scheme];
  const [own, setOwn] = useState(defaultValue);
  const value = given ?? own;
  const root = useRef<HTMLSpanElement>(null);
  const input = useRef<(HTMLInputElement & HTMLTextAreaElement) | null>(null);
  const caret = useRef<HTMLSpanElement>(null);
  const handleStart = useRef<HTMLSpanElement>(null);
  const handleEnd = useRef<HTMLSpanElement>(null);
  const mirror = useRef<HTMLSpanElement>(null);
  const discs = useRef<HTMLSpanElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const [focused, setFocused] = useState(false);
  const [reveal, setReveal] = useState<number | null>(null);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const [armed, setArmed] = useState(false);
  const shownAt = useRef(0);
  const edited = useRef(false);
  const pressed = useRef<{ was: number } | null>(null);
  const last = useRef({ start: -1, end: -1, x: -1, y: -1, value: "" });
  const labelId = useId();
  const rounded = variant === "roundedBorder";
  const secure = kind === "secure";
  const vertical = kind === "multi";
  const blocky = vertical || kind === "editor";
  const placeholder = kind === "editor" ? undefined : (placeholderProp ?? "");

  const nodes = useRef<{ pre: Text; a: HTMLElement; mid: Text; b: HTMLElement; post: Text } | null>(null);

  const measure = useCallback((start: number, end: number, v: string) => {
    const m = mirror.current;
    if (!m) return null;
    if (!nodes.current) {
      const pre = document.createTextNode("");
      const a = document.createElement("span");
      const mid = document.createTextNode("");
      const b = document.createElement("span");
      const post = document.createTextNode("");
      a.className = b.className = "glass-input__marker";
      m.append(pre, a, mid, b, post);
      nodes.current = { pre, a, mid, b, post };
    }
    const n = nodes.current;
    n.pre.data = v.slice(0, start);
    n.mid.data = v.slice(start, end);
    // A trailing new line needs something on its line to have a place.
    n.post.data = `${v.slice(end)}​`;
    const box = m.getBoundingClientRect();
    const ra = n.a.getBoundingClientRect();
    const rb = n.b.getBoundingClientRect();
    return { start: { x: ra.left - box.left, y: ra.top - box.top }, end: { x: rb.left - box.left, y: rb.top - box.top }, height: box.height };
  }, []);

  const secureAt = useCallback((i: number) => {
    const el = discs.current;
    if (!el) return 0;
    const child = el.children[i - 1] as HTMLElement | undefined;
    if (!child) return 0;
    return child.getBoundingClientRect().right - el.getBoundingClientRect().left;
  }, []);

  const sync = useCallback(
    (restart: boolean) => {
      const el = input.current;
      const bar = caret.current;
      const hs = handleStart.current;
      const he = handleEnd.current;
      if (!el || !bar || !hs || !he) return;
      const live = document.activeElement === el;
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? 0;
      const collapsed = start === end;
      if (!live) {
        bar.hidden = true;
        hs.hidden = he.hidden = true;
        fill.current?.replaceChildren();
        last.current.start = -1;
        return;
      }
      const v = el.value;
      const at = secure ? { start: { x: secureAt(start), y: 0 }, end: { x: secureAt(end), y: 0 } } : measure(start, end, v);
      if (!at) return;
      const left = (rounded ? ROUNDED.padX : 0) + (kind === "editor" ? EDITOR.insetX : 0);
      const topInset = kind === "editor" ? EDITOR.insetY : rounded ? (ROUNDED.height - 22.33) / 2 : 0;
      const sx = blocky ? 0 : el.scrollLeft;
      const sy = blocky ? el.scrollTop : 0;
      const snap = (x: number) => Math.round(x / CARET.snap) * CARET.snap;
      // The caret stands 1 pt before the character's edge, no further left than the text view's bounds.
      const place = (p: { x: number; y: number }) => [snap(Math.max(p.x + left - sx - CARET.back, kind === "editor" ? left - CARET.back : left)), (blocky ? p.y - CARET.lineAbove - sy : 0) + topInset] as const;
      if (collapsed) {
        const [x, y] = place(at.start);
        bar.style.transform = `translate(${x}px, ${y}px)`;
        const moved = last.current.start !== start || last.current.value !== v || last.current.x !== x || last.current.y !== y;
        if (bar.hidden && !readOnly && now() >= shownAt.current) bar.hidden = false;
        if ((moved || restart) && !bar.hidden) {
          const blink = bar.getAnimations?.()[0];
          if (blink) blink.currentTime = 0;
        }
        last.current.x = x;
        last.current.y = y;
        hs.hidden = he.hidden = true;
      } else {
        bar.hidden = true;
        hs.hidden = he.hidden = false;
        const [x0, y0] = place(at.start);
        const [x1, y1] = place(at.end);
        hs.style.transform = `translate(${x0 + CLIP.side}px, ${y0 + CLIP.top}px)`;
        he.style.transform = `translate(${x1 + CLIP.side}px, ${y1 + CLIP.top}px)`;
        hs.style.height = he.style.height = `${SELECTION.height}px`;
        // Drawn: the browser's own selection is the font's height, not the line's, and stops at a line's last glyph.
        const box = fill.current!;
        const lines = Math.round((y1 - y0) / LINE) + 1;
        const right = el.clientWidth - (kind === "editor" ? EDITOR.insetX : rounded ? ROUNDED.padX : 0);
        while (box.children.length < lines) box.append(document.createElement("span"));
        while (box.children.length > lines) box.lastChild!.remove();
        for (let i = 0; i < lines; i++) {
          const span = box.children[i] as HTMLElement;
          const a = i === 0 ? x0 : left;
          const b = i === lines - 1 ? x1 : right;
          span.style.transform = `translate(${a}px, ${y0 + i * LINE}px)`;
          span.style.width = `${Math.max(0, b - a)}px`;
          span.style.height = `${i === lines - 1 ? SELECTION.height : LINE}px`;
        }
      }
      if (collapsed) fill.current?.replaceChildren();
      last.current.start = start;
      last.current.end = end;
      last.current.value = v;
    },
    [blocky, kind, measure, readOnly, rounded, secure, secureAt],
  );

  // A block's height follows its lines at once: rows jump.
  const fit = useCallback(() => {
    const el = input.current;
    if (!el || !blocky) return;
    if (height != null) {
      el.style.height = `${height}px`;
      return;
    }
    measure(el.value.length, el.value.length, el.value);
    const m = mirror.current!;
    const n = Math.max(1, Math.round(m.getBoundingClientRect().height / LINE));
    const [low, high] = axisLines ?? [1, Infinity];
    if (kind === "editor") {
      // Text an editor mounts with lays out at about two thirds of its lines until the first edit, as SwiftUI's first estimate does.
      const text = edited.current ? n * LINE : (Math.round((n * 2) / 3) * 62) / 3;
      el.style.height = !el.value && minHeight == null ? `${FIELD.empty}px` : `${Math.max(minHeight ?? 0, Math.ceil(text + EDITOR.insetY * 2 - 0.05))}px`;
    } else {
      el.style.height = `${n >= high ? Math.ceil(high * LINE * 3) / 3 : Math.ceil(Math.max(low, n) * LINE)}px`;
    }
  }, [axisLines, blocky, height, kind, measure, minHeight]);

  useLayoutEffect(() => {
    const el = root.current!;
    if (secure) el.style.setProperty("--input-bullet-spacing", `${bulletSpacing()}px`);
    el.style.setProperty("--input-selection", selectionFill(tint, scheme, host.surface ?? COLORS[scheme].surface));
  });
  useLayoutEffect(() => {
    fit();
    sync(false);
  }, [value, fit, sync, reveal, focused]);

  const change = (e: ChangeEvent<FieldElement>) => {
    const next = e.target.value;
    edited.current = true;
    if (secure) {
      const ev = e.nativeEvent as InputEvent;
      const typed = ev.inputType === "insertText" && !ev.isComposing && next.length === value.length + 1;
      // The first character into an empty field isn't shown; later ones are, for a while.
      if (typed && value.length > 0) setReveal(e.target.selectionStart != null ? e.target.selectionStart - 1 : null);
      else setReveal(null);
    }
    if (given === undefined) setOwn(next);
    onChange?.(e as ChangeEvent<HTMLInputElement & HTMLTextAreaElement>);
    onValueChange?.(next);
  };
  useEffect(() => {
    if (reveal == null) return;
    const t = setTimeout(() => setReveal(null), REVEAL_MS);
    return () => clearTimeout(t);
  }, [reveal, value]);

  const keepFocus = host.keepFocus;
  useEffect(() => {
    if (!focused) return;
    const selection = () => {
      if (document.activeElement === input.current) sync(false);
    };
    document.addEventListener("selectionchange", selection);
    // On iOS only another field or the end of editing takes the focus: a press on the host's rows, page or bars keeps it.
    const keep = (e: MouseEvent) => {
      const target = e.target as Element;
      if (!keepFocus.length || root.current?.contains(target)) return;
      if (target.closest?.("input, textarea, select, [contenteditable]")) return;
      if (keepFocus.some((r) => r.current?.contains(target))) e.preventDefault();
    };
    document.addEventListener("mousedown", keep, true);
    return () => {
      document.removeEventListener("selectionchange", selection);
      document.removeEventListener("mousedown", keep, true);
    };
  }, [focused, sync, keepFocus]);

  useKeyboardInset(focused, host.scroller);

  const focus = (e: FocusEvent<FieldElement>) => {
    watchClipboard();
    setArmed(true);
    shownAt.current = now() + CARET.appearAfter;
    setFocused(true);
    onFocus?.(e as FocusEvent<HTMLInputElement & HTMLTextAreaElement>);
    setTimeout(() => sync(true), CARET.appearAfter);
  };
  const blur = (e: FocusEvent<FieldElement>) => {
    setFocused(false);
    setMenu(null);
    setReveal(null);
    onBlur?.(e as FocusEvent<HTMLInputElement & HTMLTextAreaElement>);
    sync(false);
  };
  const keyDown = (e: KeyboardEvent<FieldElement>) => {
    onKeyDown?.(e as KeyboardEvent<HTMLInputElement & HTMLTextAreaElement>);
    setMenu(null);
    root.current?.removeAttribute("data-touched");
    if (e.defaultPrevented || e.key !== "Enter" || blocky || e.nativeEvent.isComposing || e.keyCode === 229) return;
    const el = input.current!;
    onSubmit?.(el.value);
    // In a form, Return still submits it (the browser's implicit submission runs after this event), then editing ends.
    if (el.form) setTimeout(() => el.blur(), 0);
    else {
      e.preventDefault();
      el.blur();
    }
  };

  const openMenu = useCallback(() => {
    const el = input.current;
    if (!editMenu || !el || secure) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const collapsed = start === end;
    // A press on the caret where it already was opens its short menu; any other press only moves it.
    if (collapsed && !(pressed.current && pressed.current.was === start)) return;
    const at = measure(start, end, el.value);
    if (!at) return;
    const box = root.current!.getBoundingClientRect();
    const pageTop = host.scroller?.current?.getBoundingClientRect().top ?? 0;
    const sy = blocky ? el.scrollTop : 0;
    const startY = at.start.y - sy;
    const endY = at.end.y - sy;
    const gap = collapsed ? MENU.aboveCaret : MENU.above;
    const above = box.top + startY - pageTop - gap - MENU.height >= MENU.aboveFrom;
    const y = above ? startY - gap - MENU.height : endY + (blocky ? LINE : 22) + MENU.below;
    setMenu({ x: (at.start.x + at.end.x) / 2, y, kind: collapsed ? "caret" : "selection", below: !above });
  }, [blocky, editMenu, host.scroller, measure, secure]);

  const scrolled = (e: UIEvent<FieldElement>) => {
    onScroll?.(e as UIEvent<HTMLInputElement & HTMLTextAreaElement>);
    sync(false);
  };

  const dragHandle = (e: ReactPointerEvent<HTMLElement>) => {
    const el = input.current;
    if (!el) return;
    const which = e.currentTarget.dataset.end;
    e.preventDefault();
    e.stopPropagation();
    setMenu(null);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    const move = (ev: PointerEvent) => {
      const p = document.caretPositionFromPoint?.(ev.clientX, ev.clientY);
      if (!p) return;
      const node = p.offsetNode as Node;
      if (node !== el && !el.contains(node)) return;
      const i = p.offset;
      const s = el.selectionStart ?? 0;
      const t = el.selectionEnd ?? 0;
      if (which === "start" && i < t) el.setSelectionRange(i, t);
      else if (which === "end" && i > s) el.setSelectionRange(s, i);
      sync(false);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      openMenu();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const pointerDown = (e: ReactPointerEvent<FieldElement>) => {
    onPointerDown?.(e as ReactPointerEvent<HTMLInputElement & HTMLTextAreaElement>);
    const el = input.current!;
    setMenu(null);
    pressed.current = document.activeElement === el && el.selectionStart === el.selectionEnd ? { was: el.selectionStart ?? 0 } : null;
  };
  const pointerUp = (e: ReactPointerEvent<FieldElement>) => {
    onPointerUp?.(e as ReactPointerEvent<HTMLInputElement & HTMLTextAreaElement>);
    requestAnimationFrame(() => {
      const el = input.current;
      // A selection made by touch stands its handles on the window's layer; one made otherwise is clipped by the field.
      if (el && root.current) root.current.toggleAttribute("data-touched", el.selectionStart !== el.selectionEnd);
      openMenu();
    });
  };

  const outerRefLatest = useRef(outerRef);
  outerRefLatest.current = outerRef;
  const bindInput = useCallback((el: FieldElement | null) => {
    input.current = el as HTMLInputElement & HTMLTextAreaElement;
    setRef(outerRefLatest.current, el);
  }, []);

  const line = kind === "field" ? (value ? FIELD.filled : FIELD.empty) : secure ? (value ? (reveal != null ? FIELD.secureRevealed : FIELD.secureBullets) : FIELD.secureEmpty) : LINE;
  const vars = {
    "--input-text": colors.text,
    "--input-placeholder": colors.placeholder,
    "--input-border": colors.border,
    "--input-field": colors.field,
    "--input-hairline": `${1 / pixel}px`,
    "--input-line": `${blocky ? LINE : line}px`,
    "--input-caret": tint ?? CARET.colorDefault,
    "--input-caret-height": `${secure && reveal == null ? CARET.secureHeight : CARET.height}px`,
    "--input-handle": tint ?? SELECTION.handleDefault,
    "--input-menu-fill": scheme === "light" ? "rgba(255, 255, 255, 0.72)" : "rgba(44, 44, 46, 0.8)",
    "--input-menu-sep": scheme === "light" ? "rgba(60, 60, 67, 0.2)" : "rgba(235, 235, 245, 0.2)",
    "--input-menu-disabled": scheme === "light" ? "rgba(60, 60, 67, 0.3)" : "rgba(235, 235, 245, 0.3)",
    "--input-menu-more": scheme === "light" ? "rgba(120, 120, 128, 0.09)" : "rgba(120, 120, 128, 0.24)",
  } as CSSProperties;
  const ariaNamed = native["aria-label"] != null || native["aria-labelledby"] != null;
  const fieldProps = {
    ...native,
    ref: bindInput,
    className: "glass-input__field",
    value,
    onChange: change,
    placeholder,
    readOnly,
    autoCorrect: autoCorrect === false ? "off" : undefined,
    spellCheck: spellCheck ?? (autoCorrect === false ? false : undefined),
    "aria-labelledby": label != null && !ariaNamed ? labelId : native["aria-labelledby"],
    onFocus: focus,
    onBlur: blur,
    onKeyDown: keyDown,
    onScroll: scrolled,
    onPointerDown: pointerDown,
    onPointerUp: pointerUp,
    onSelect: (e: SyntheticEvent<FieldElement>) => {
      e.stopPropagation();
      onSelect?.(e as SyntheticEvent<HTMLInputElement & HTMLTextAreaElement>);
    },
  };
  const fieldHeight = !blocky ? (rounded ? ROUNDED.height : line) : undefined;
  const outer = label == null;
  const body = (
    <span ref={root} data-kind={kind} data-axis={vertical ? "vertical" : undefined} data-variant={variant} data-focused={focused ? "" : undefined} className={`glass-input${outer && className ? ` ${className}` : ""}`} style={{ ...vars, padding: rounded && vertical ? `${ROUNDED.multiPadY}px ${ROUNDED.multiPadX}px` : undefined, ...(outer ? style : null) }}>
      <span ref={fill} className="glass-input__fill" aria-hidden="true" />
      {blocky ? (
        <textarea {...(fieldProps as TextareaHTMLAttributes<HTMLTextAreaElement>)} ref={fieldProps.ref} rows={1} style={kind === "editor" ? { padding: `${EDITOR.insetY}px ${EDITOR.insetX}px`, height: height ?? minHeight } : undefined} />
      ) : (
        <input {...(fieldProps as InputHTMLAttributes<HTMLInputElement>)} ref={fieldProps.ref} type={secure ? "password" : "text"} style={{ height: fieldHeight, lineHeight: rounded ? `${ROUNDED.height}px` : undefined, padding: rounded ? 0 : undefined }} />
      )}
      {secure ? (
        <span ref={discs} className="glass-input__secure" aria-hidden="true" style={{ left: rounded ? ROUNDED.padX : 0, right: rounded ? ROUNDED.padX : 0, lineHeight: rounded ? `${ROUNDED.height}px` : undefined }}>
          {Array.from(value, (c, i) =>
            i === reveal ? (
              <span key={i} className="glass-input__revealed">
                {c}
              </span>
            ) : (
              <span key={i} className="glass-input__bullet" />
            ),
          )}
        </span>
      ) : (
        <span ref={mirror} className="glass-input__mirror" aria-hidden="true" style={kind === "editor" ? { paddingRight: EDITOR.insetX * 2 } : undefined} />
      )}
      <span className="glass-input__clip" aria-hidden="true" style={{ overflow: blocky ? "hidden" : "visible" }}>
        <span ref={caret} className="glass-input__caret" hidden style={{ left: 1, top: 2 }} />
      </span>
      <span className="glass-input__handles" aria-hidden="true" style={{ top: -CLIP.top, left: -CLIP.side, right: -CLIP.side }}>
        <span ref={handleStart} className="glass-input__handle" data-end="start" hidden onPointerDown={dragHandle} />
        <span ref={handleEnd} className="glass-input__handle" data-end="end" hidden onPointerDown={dragHandle} />
      </span>
      {armed && !secure && editMenu ? (
        <>
          <FieldEditMenu kind="selection" at={menu?.kind === "selection" ? menu : null} input={input} close={() => setMenu(null)} host={root} scroller={host.scroller} readOnly={!!readOnly} />
          <FieldEditMenu kind="caret" at={menu?.kind === "caret" ? menu : null} input={input} close={() => setMenu(null)} host={root} scroller={host.scroller} readOnly={!!readOnly} />
        </>
      ) : null}
    </span>
  );
  if (outer) return body;
  return (
    <span className={`glass-input-labeled${className ? ` ${className}` : ""}`} style={style}>
      <span id={labelId} className="glass-input-labeled__label">
        {label}
      </span>
      {body}
    </span>
  );
}

let spacing: number | null = null;
/** What brings the browser's own password dots to the drawn ones' advance, so a selection and a click agree with what's seen. */
const bulletSpacing = () => {
  if (spacing != null || typeof document === "undefined" || !document.fonts?.check("17px Inter")) return spacing ?? 0;
  const g = document.createElement("canvas").getContext("2d");
  if (!g) return 0;
  g.font = "17px Inter";
  spacing = BULLET.advance - g.measureText("•").width;
  return spacing;
};

const linesOf = (lineLimit: TextFieldProps["lineLimit"]): readonly [number, number] | undefined => (lineLimit == null ? undefined : typeof lineLimit === "number" ? [1, lineLimit] : lineLimit);

/**
 * SwiftUI `TextField`: a real `<input>` (a `<textarea>` with `axis="vertical"`), so typing, IME, autofill, undo, forms
 * and selection are the browser's; the caret, the selection and its handles are drawn as iOS draws them.
 */
export function TextField({ axis, lineLimit, ...props }: TextFieldProps) {
  return axis === "vertical" ? <Engine {...props} kind="multi" axisLines={linesOf(lineLimit)} /> : <Engine {...props} kind="field" />;
}

/** SwiftUI `SecureField`: a real password input for the password manager; discs and the last character typed are drawn over it. */
export function SecureField(props: SecureFieldProps) {
  return <Engine autoCorrect={false} {...(props as EngineProps)} kind="secure" />;
}

/** SwiftUI `TextEditor`: a real `<textarea>` with the text view's insets. */
export function TextEditor({ minHeight, height, ...props }: TextEditorProps) {
  return <Engine {...(props as EngineProps)} kind="editor" minHeight={minHeight} height={height} />;
}
