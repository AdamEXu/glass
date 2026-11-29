"use client";

import { ChevronRight, ClipboardPaste, Copy, Info, Keyboard, Languages, Scissors, Search, Share } from "lucide-react";
import { type ChangeEvent, type CSSProperties, type FormEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePixelScale } from "../button/Button";
import { GlassEffect } from "../GlassEffect";
import { useGlassSettings } from "../GlassProvider";
import { EDIT_SPRING, EditSurface } from "../menu/EditSurface";
import { MenuAnchor, type MenuNode } from "../menu/Menu";
import { BULLET, CARD, CARET, COLORS, EDITOR, FIELD, LINE, MENU, REVEAL_MS, ROUNDED, SELECTION, selectionFill } from "./metrics";
import { useKeyboardInset } from "./keyboard";
import "./input.css";

export type TextFieldStyle = "automatic" | "plain" | "roundedBorder";

type Shared = {
  /** `text:` binding, controlled. Leave it out and the field keeps its own, from `defaultValue`. */
  text?: string;
  defaultValue?: string;
  onTextChange?: (text: string) => void;
  /** `.disabled(_:)`: looks the same, takes no touches. */
  disabled?: boolean;
  /** `.tint(_:)`: caret, handles, selection. */
  tint?: string;
  /** `.textContentType(_:)`, as the browser's autofill names it. */
  autoComplete?: string;
  /** `.keyboardType(_:)`, as the browser's on-screen keyboards name it. */
  inputMode?: "text" | "email" | "url" | "numeric" | "decimal" | "tel" | "search";
  /** `.textInputAutocapitalization(_:)`. */
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  autoCorrect?: boolean;
  /** `.onSubmit`: Return, which also ends editing (a vertical field and an editor take it as a new line). */
  onSubmit?: () => void;
  /** Off (default on): the glass text-edit menu after a selection is made. The browser's own context menu stays on a secondary click. */
  editMenu?: boolean;
  name?: string;
  id?: string;
  autoFocus?: boolean;
  onFocus?: () => void;
  onBlur?: () => void;
  "aria-label"?: string;
  className?: string;
  style?: CSSProperties;
};

export type TextFieldProps = Shared & {
  /** The title: the placeholder, unless `prompt` is given, and what's spoken. */
  title?: string;
  prompt?: string;
  /** `axis: .vertical`: grows with its text. */
  axis?: "horizontal" | "vertical";
  /** `.lineLimit(n)`, or `.lineLimit(a...b)` as `[a, b]`. */
  lineLimit?: number | readonly [number, number];
  textFieldStyle?: TextFieldStyle;
  /** `LabeledContent(label) { TextField }`: the label, the field beside it. */
  label?: ReactNode;
};

export type SecureFieldProps = Shared & Pick<TextFieldProps, "title" | "prompt" | "textFieldStyle" | "label">;

export type TextEditorProps = Shared & {
  /** `.frame(minHeight:)`. It grows with its text from there, unless `height` fixes it. */
  minHeight?: number;
  /** `.frame(height:)`: scrolls inside. */
  height?: number;
};

/** How far outside the field the handles' clip reaches, above and to the sides: only its bottom clips. */
const CLIP = { top: 60, side: 60 };

type Kind = "field" | "secure" | "multi" | "editor";

function Engine({ kind, title, prompt, axisLines, textFieldStyle = "automatic", label, text, defaultValue = "", onTextChange, disabled = false, tint, autoComplete, inputMode, autoCapitalize, autoCorrect, onSubmit, editMenu = true, name, id, autoFocus, onFocus, onBlur, minHeight, height, "aria-label": ariaLabel, className, style }: Shared & { kind: Kind; title?: string; prompt?: string; axisLines?: readonly [number, number]; textFieldStyle?: TextFieldStyle; label?: ReactNode; minHeight?: number; height?: number }) {
  const { scheme } = useGlassSettings();
  const pixel = usePixelScale();
  const colors = COLORS[scheme];
  const [own, setOwn] = useState(defaultValue);
  const value = text ?? own;
  const root = useRef<HTMLSpanElement>(null);
  const input = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const caret = useRef<HTMLSpanElement>(null);
  const clip = useRef<HTMLSpanElement>(null);
  const handleStart = useRef<HTMLSpanElement>(null);
  const handleEnd = useRef<HTMLSpanElement>(null);
  const mirror = useRef<HTMLSpanElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const [focused, setFocused] = useState(false);
  const [reveal, setReveal] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; kind: "selection" | "caret"; below?: boolean } | null>(null);
  // Its glass is ready from the field's first focus (EditSurface).
  const [armed, setArmed] = useState(false);
  const shownAt = useRef(0);
  const edited = useRef(false);
  const pressed = useRef<{ was: number } | null>(null);
  const last = useRef({ start: -1, end: -1, x: -1, y: -1, value: "" });
  const rounded = textFieldStyle === "roundedBorder";
  const secure = kind === "secure";
  const vertical = kind === "multi";
  const blocky = vertical || kind === "editor";
  const placeholder = prompt ?? title ?? "";

  // (Secure) What's drawn: a disc per character, the revealed one as itself. Its pieces are also where the caret is measured.
  const nodes = useRef<{ pre: Text; a: HTMLElement; mid: Text; b: HTMLElement; post: Text } | null>(null);

  const writeMirror = useCallback((start: number, end: number, v: string) => {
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
    // (A trailing new line needs something on its line to have a place.)
    n.post.data = `${v.slice(end)}​`;
    return m;
  }, []);

  const measure = useCallback((start: number, end: number, v: string) => {
    const m = writeMirror(start, end, v);
    const n = nodes.current;
    if (!m || !n) return null;
    const box = m.getBoundingClientRect();
    const ra = n.a.getBoundingClientRect();
    const rb = n.b.getBoundingClientRect();
    return { start: { x: ra.left - box.left, y: ra.top - box.top }, end: { x: rb.left - box.left, y: rb.top - box.top }, height: box.height };
  }, [writeMirror]);

  /** The secure field's positions come from its discs, not the mirror. */
  const secureAt = useCallback((i: number) => {
    const host = root.current?.querySelector<HTMLElement>(".glass-input__secure");
    if (!host) return 0;
    const child = host.children[i - 1] as HTMLElement | undefined;
    if (!child) return 0;
    return child.getBoundingClientRect().right - host.getBoundingClientRect().left;
  }, []);

  const sync = useCallback((restart: boolean) => {
    const el = input.current;
    const bar = caret.current;
    if (!el || !bar) return;
    const live = document.activeElement === el;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const collapsed = start === end;
    const hs = handleStart.current!;
    const he = handleEnd.current!;
    if (!live) {
      bar.hidden = true;
      hs.hidden = he.hidden = true;
      fill.current?.replaceChildren();
      last.current.start = -1;
      return;
    }
    const v = el.value;
    const at = secure
      ? { start: { x: secureAt(start), y: 0 }, end: { x: secureAt(end), y: 0 } }
      : measure(start, end, v);
    if (!at) return;
    const left = (rounded ? ROUNDED.padX : 0) + (kind === "editor" ? EDITOR.insetX : 0);
    const topInset = kind === "editor" ? EDITOR.insetY : rounded ? (ROUNDED.height - 22.33) / 2 : 0;
    const sx = blocky ? 0 : el.scrollLeft;
    const sy = blocky ? el.scrollTop : 0;
    const snap = (x: number) => Math.round(x / CARET.snap) * CARET.snap;
    // UIKit's caret stands 1 pt before the character's edge, no further left than the text view's bounds. (A one-line field's line is the bar's own.)
    const place = (p: { x: number; y: number }) => [snap(Math.max(p.x + left - sx - CARET.back, kind === "editor" ? left - CARET.back : left)), (blocky ? p.y - CARET.lineAbove - sy : 0) + topInset] as const;
    if (collapsed) {
      const [x, y] = place(at.start);
      bar.style.transform = `translate(${x}px, ${y}px)`;
      const moved = last.current.start !== start || last.current.value !== v || last.current.x !== x || last.current.y !== y;
      // Only the first time it's shown waits; afterwards it goes where the text goes, that frame.
      if (bar.hidden && performance.now() >= shownAt.current) bar.hidden = false;
      if ((moved || restart) && !bar.hidden) {
        const blink = bar.getAnimations()[0];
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
      // Handles' clip starts where the field does, so they keep its coordinates.
      hs.style.transform = `translate(${x0 + CLIP.side}px, ${y0 + CLIP.top}px)`;
      he.style.transform = `translate(${x1 + CLIP.side}px, ${y1 + CLIP.top}px)`;
      hs.style.height = he.style.height = `${SELECTION.height}px`;
      // The fill's ours too: Chrome's `::selection` is the font's height, not the line's, and stops at the last glyph of a line.
      const host = fill.current!;
      const lines = Math.round((y1 - y0) / LINE) + 1;
      const right = el.clientWidth - (kind === "editor" ? EDITOR.insetX : rounded ? ROUNDED.padX : 0);
      while (host.children.length < lines) host.append(document.createElement("span"));
      while (host.children.length > lines) host.lastChild!.remove();
      for (let i = 0; i < lines; i++) {
        const span = host.children[i] as HTMLElement;
        const a = i === 0 ? x0 : left, b = i === lines - 1 ? x1 : right;
        span.style.transform = `translate(${a}px, ${y0 + i * LINE}px)`;
        span.style.width = `${Math.max(0, b - a)}px`;
        span.style.height = `${i === lines - 1 ? SELECTION.height : LINE}px`;
      }
    }
    if (collapsed) fill.current!.replaceChildren();
    last.current.start = start;
    last.current.end = end;
    last.current.value = v;
  }, [blocky, kind, measure, rounded, secure, secureAt]);

  // A block's height goes with its lines, at once: a row jumps (no animation on iOS).
  const fit = useCallback(() => {
    const el = input.current;
    if (!el || !blocky) return;
    if (height != null) {
      el.style.height = `${height}px`;
      return;
    }
    const m = writeMirror(el.value.length, el.value.length, el.value);
    if (!m) return;
    const n = Math.max(1, Math.round(m.getBoundingClientRect().height / LINE));
    const [low, high] = axisLines ?? [1, Infinity];
    if (kind === "editor") {
      // (Text it's mounted with lays out against SwiftUI's first estimate: two thirds of its lines, on 4 sizes tried. The first edit makes it true.)
      const text = edited.current ? n * LINE : (Math.round((n * 2) / 3) * 62) / 3;
      el.style.height = !el.value && minHeight == null ? `${FIELD.empty}px` : `${Math.max(minHeight ?? 0, Math.ceil(text + EDITOR.insetY * 2 - 0.05))}px`;
    } else {
      el.style.height = `${n >= high ? Math.ceil(high * LINE * 3) / 3 : Math.ceil(Math.max(low, n) * LINE)}px`;
    }
  }, [axisLines, blocky, height, kind, writeMirror, minHeight]);

  useLayoutEffect(() => {
    const el = root.current!;
    if (secure) el.style.setProperty("--input-bullet-spacing", `${bulletSpacing()}px`);
    // The fill is opaque, over what's behind: a row's card, else the page.
    el.style.setProperty("--input-selection", selectionFill(tint, scheme, el.closest(".list-row") ? CARD[scheme] : COLORS[scheme].surface));
  });
  useLayoutEffect(() => {
    fit();
    sync(false);
    // The caret stays put when the text is taken away from under it.
  }, [value, fit, sync, reveal, focused]);

  const onChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const next = e.target.value;
    edited.current = true;
    if (secure) {
      const ev = e.nativeEvent as InputEvent;
      const typed = ev.inputType === "insertText" && next.length === value.length + 1;
      // The first into an empty field goes at once, the rest show for a while.
      if (typed && value.length > 0) setReveal(e.target.selectionStart != null ? e.target.selectionStart - 1 : null);
      else setReveal(null);
    }
    if (text === undefined) setOwn(next);
    onTextChange?.(next);
  };
  useEffect(() => {
    if (reveal == null) return;
    const t = setTimeout(() => setReveal(null), REVEAL_MS);
    return () => clearTimeout(t);
  }, [reveal, value]);

  useEffect(() => {
    if (!focused) return;
    const change = () => {
      if (document.activeElement === input.current) sync(false);
    };
    document.addEventListener("selectionchange", change);
    // A touch outside any field keeps the focus: on iOS only another field or the end of editing takes it.
    const keep = (e: MouseEvent) => {
      const target = e.target as Element;
      if (target === input.current || target.closest?.(".glass-input-menu, .menu-layer")) return;
      if (target.closest?.("input, textarea, select, [contenteditable]")) return;
      if (target.closest?.(".list, .nav-bar, .nav-page")) e.preventDefault();
    };
    document.addEventListener("mousedown", keep, true);
    return () => {
      document.removeEventListener("selectionchange", change);
      document.removeEventListener("mousedown", keep, true);
    };
  }, [focused, sync]);

  useKeyboardInset(focused, root);

  const focus = () => {
    setArmed(true);
    shownAt.current = performance.now() + CARET.appearAfter;
    setFocused(true);
    onFocus?.();
    setTimeout(() => sync(true), CARET.appearAfter);
  };
  const blur = () => {
    setFocused(false);
    setMenu(null);
    setReveal(null);
    onBlur?.();
    sync(false);
  };
  const keyDown = (e: KeyboardEvent) => {
    setMenu(null);
    root.current?.removeAttribute("data-touched");
    if (e.key === "Enter" && !blocky && !e.nativeEvent.isComposing) {
      e.preventDefault();
      onSubmit?.();
      input.current?.blur();
    }
  };

  const openMenu = useCallback(() => {
    const el = input.current;
    if (!editMenu || !el || secure) return;
    const start = el.selectionStart ?? 0, end = el.selectionEnd ?? 0;
    const collapsed = start === end;
    // A press on the caret where it already is opens its own short menu; any other press only moves it.
    if (collapsed && !(pressed.current && pressed.current.was === start)) return;
    const at = measure(start, end, el.value);
    if (!at) return;
    const page = root.current!.closest<HTMLElement>(".nav-page__scroller, .list[data-standalone]");
    const box = root.current!.getBoundingClientRect();
    const pageTop = page?.getBoundingClientRect().top ?? 0;
    const sy = blocky ? el.scrollTop : 0;
    const startY = at.start.y - sy, endY = at.end.y - sy;
    const gap = collapsed ? MENU.aboveCaret : MENU.above;
    const above = box.top + startY - pageTop - gap - MENU.height >= MENU.aboveFrom;
    const y = above ? startY - gap - MENU.height : endY + (blocky ? LINE : 22) + MENU.below;
    setMenu({ x: (at.start.x + at.end.x) / 2, y, kind: collapsed ? "caret" : "selection", below: !above });
  }, [blocky, editMenu, measure, secure]);

  const scrolled = () => sync(false);

  // The handles move the selection's ends (the browser's own drag does the rest).
  const dragHandle = (e: ReactPointerEvent<HTMLElement>) => {
    const el = input.current;
    if (!el) return;
    const which = e.currentTarget.dataset.end;
    e.preventDefault();
    e.stopPropagation();
    setMenu(null);
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const p = document.caretPositionFromPoint?.(ev.clientX, ev.clientY);
      if (!p) return;
      const shadowHost = p.offsetNode as Node;
      if (shadowHost !== el && !el.contains(shadowHost)) return;
      const i = p.offset;
      const s = el.selectionStart ?? 0, t = el.selectionEnd ?? 0;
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

  const pointerDown = () => {
    const el = input.current!;
    setMenu(null);
    pressed.current = document.activeElement === el && el.selectionStart === el.selectionEnd ? { was: el.selectionStart ?? 0 } : null;
  };
  const pointerUp = () => {
    requestAnimationFrame(() => {
      const el = input.current;
      // Handles of a selection made by touch stand on a soft shadow; one made otherwise doesn't.
      if (el && root.current) root.current.toggleAttribute("data-touched", el.selectionStart !== el.selectionEnd);
      openMenu();
    });
  };

  const line = kind === "field" ? (value ? FIELD.filled : FIELD.empty) : secure ? (value ? (reveal != null ? FIELD.secureRevealed : FIELD.secureBullets) : FIELD.secureEmpty) : LINE;
  const vars = {
    "--input-text": colors.text,
    "--input-placeholder": colors.placeholder,
    "--input-border": colors.border,
    "--input-field": colors.field,
    "--input-hairline": `${1 / pixel}px`,
    "--input-surface-color": `rgb(${COLORS[scheme].surface.join(",")})`,
    "--input-line": `${blocky ? LINE : line}px`,
    "--input-caret": tint ?? CARET.colorDefault,
    "--input-caret-height": `${secure && reveal == null ? CARET.secureHeight : CARET.height}px`,
    "--input-handle": tint ?? SELECTION.handleDefault,
    "--input-menu-fill": scheme === "light" ? "rgba(255, 255, 255, 0.72)" : "rgba(44, 44, 46, 0.8)",
    "--input-menu-sep": scheme === "light" ? "rgba(60, 60, 67, 0.2)" : "rgba(235, 235, 245, 0.2)",
    "--input-menu-disabled": scheme === "light" ? "rgba(60, 60, 67, 0.3)" : "rgba(235, 235, 245, 0.3)",
    "--input-menu-more": scheme === "light" ? "rgba(120, 120, 128, 0.09)" : "rgba(120, 120, 128, 0.24)",
    ...style,
  } as CSSProperties;
  const fieldProps = {
    ref: input,
    className: "glass-input__field",
    value,
    onChange,
    placeholder,
    disabled,
    name,
    id,
    autoFocus,
    autoComplete,
    inputMode,
    autoCapitalize,
    autoCorrect: autoCorrect === false ? "off" : undefined,
    spellCheck: autoCorrect === false ? false : undefined,
    "aria-label": ariaLabel ?? title,
    onFocus: focus,
    onBlur: blur,
    onKeyDown: keyDown,
    onScroll: scrolled,
    onPointerDown: pointerDown,
    onPointerUp: pointerUp,
    onSelect: (e: FormEvent) => e.stopPropagation(),
  };
  const fieldHeight = !blocky ? (rounded ? ROUNDED.height : line) : undefined;
  const padY = rounded && !blocky ? 0 : undefined;
  const body = (
    <span ref={root} data-kind={kind} data-axis={vertical ? "vertical" : undefined} data-style={textFieldStyle} data-focused={focused ? "" : undefined} data-input="field" className={`glass-input${className ? ` ${className}` : ""}`} style={{ ...vars, padding: rounded && vertical ? `${ROUNDED.multiPadY}px ${ROUNDED.multiPadX}px` : undefined }}>
      <span ref={fill} className="glass-input__fill" aria-hidden="true" />
      {blocky ? (
        <textarea {...fieldProps} rows={1} style={kind === "editor" ? { padding: `${EDITOR.insetY}px ${EDITOR.insetX}px`, height: height ?? minHeight } : undefined} />
      ) : (
        <input {...fieldProps} type={secure ? "password" : "text"} style={{ height: fieldHeight, lineHeight: rounded ? `${ROUNDED.height}px` : undefined, padding: padY }} />
      )}
      {secure ? (
        <span className="glass-input__secure" aria-hidden="true" style={{ left: rounded ? ROUNDED.padX : 0, right: rounded ? ROUNDED.padX : 0, lineHeight: rounded ? `${ROUNDED.height}px` : undefined }}>
          {Array.from(value, (c, i) => (i === reveal ? <span key={i} className="glass-input__revealed">{c}</span> : <span key={i} className="glass-input__bullet" />))}
        </span>
      ) : (
        <span ref={mirror} className="glass-input__mirror" aria-hidden="true" style={kind === "editor" ? { paddingRight: EDITOR.insetX * 2 } : undefined} />
      )}
      <span ref={clip} className="glass-input__clip" aria-hidden="true" style={{ overflow: blocky ? "hidden" : "visible" }}>
        <span ref={caret} className="glass-input__caret" hidden style={{ left: 1, top: 2 }} />
      </span>
      <span className="glass-input__handles" aria-hidden="true" style={{ top: -CLIP.top, left: -CLIP.side, right: -CLIP.side }}>
        <span ref={handleStart} className="glass-input__handle" data-end="start" hidden onPointerDown={dragHandle} />
        <span ref={handleEnd} className="glass-input__handle" data-end="end" hidden onPointerDown={dragHandle} />
      </span>
      {armed && !secure && editMenu ? (
        <>
          <EditMenu kind="selection" at={menu?.kind === "selection" ? menu : null} input={input} close={() => setMenu(null)} host={root} />
          <EditMenu kind="caret" at={menu?.kind === "caret" ? menu : null} input={input} close={() => setMenu(null)} host={root} />
        </>
      ) : null}
    </span>
  );
  if (label == null) return body;
  return (
    <span className="glass-input-labeled">
      <span className="list-text">{label}</span>
      {body}
    </span>
  );
}

/** What brings the browser's own password dots to the drawn ones' advance, so a selection and a click agree with what's seen. */
let spacing: number | null = null;
const bulletSpacing = () => {
  if (spacing != null || typeof document === "undefined" || !document.fonts?.check("17px Inter")) return spacing ?? 0;
  const g = document.createElement("canvas").getContext("2d")!;
  g.font = "17px Inter";
  spacing = BULLET.advance - g.measureText("\u2022").width;
  return spacing;
};

/** Text a Cut or Copy on this page put on the clipboard: iOS shows Paste when there's something to paste; the web can only ask (a prompt) unless already allowed. */
let clipboardFilled = false;
/** Its text, for Paste where the page can't read the clipboard: no navigator.clipboard outside a secure context (plain http on a LAN address), or the read refused. */
let clipboardText: string | null = null;
if (typeof document !== "undefined") {
  const filled = () => {
    clipboardFilled = true;
    const el = document.activeElement;
    clipboardText = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
      ? el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0)
      : String(document.getSelection());
  };
  document.addEventListener("copy", filled);
  document.addEventListener("cut", filled);
}

type EditableInput = { current: HTMLInputElement | HTMLTextAreaElement | null };

const commandAction = (input: EditableInput, name: "cut" | "copy") => () => {
  input.current?.focus();
  document.execCommand(name);
};

const pasteInto = (input: EditableInput) => {
  const insert = (text: string | null) => {
    if (text === null) return;
    input.current?.focus();
    document.execCommand("insertText", false, text);
  };
  if (!navigator.clipboard) return insert(clipboardText);
  void navigator.clipboard.readText().then(insert, () => insert(clipboardText));
};

const selectWordIn = (input: EditableInput) => {
  const el = input.current!;
  const v = el.value, i = el.selectionStart ?? 0;
  const isWord = (c?: string) => !!c && /\S/.test(c);
  let a = i, b = i;
  while (isWord(v[a - 1])) a -= 1;
  while (isWord(v[b])) b += 1;
  el.setSelectionRange(a, b);
};

const selectedText = (input: EditableInput) => {
  const el = input.current;
  return el ? el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0) : "";
};

const openSelected = (input: EditableInput, url: (text: string) => string) => () => void window.open(url(encodeURIComponent(selectedText(input))), "_blank", "noopener");
const shareSelected = (input: EditableInput) => void navigator.share?.({ text: selectedText(input) }).catch(() => {});

/** Touch-down on the chevron to its panel setting off (filmed, the real field). */
const MORE_OPENS_AFTER = 420;

/**
 * The text-edit menu: a real glass capsule, its size and place as on iOS, and its chevron's panel: iOS 27.2's chevron has no second row, it morphs the capsule into a menu (Cut, Copy, Paste; AutoFill; Look Up, Translate, Search Web; Share),
 * gone by a fade on a tap outside, with the selection kept and no capsule back. Cut, Copy, Paste, Select, Select All act on the field. Look Up, Translate and Search Web open the page that does it, in a new tab; Share is the browser's share sheet, off where there is none.
 * AutoFill is off: a page can't call up the browser's autofill. iOS's Replace needs its speller: not shown, as iOS doesn't when there's nothing to replace with.
 */
function EditMenu({ kind, at: given, input, close, host }: { kind: "selection" | "caret"; at: { x: number; y: number; kind: "selection" | "caret"; below?: boolean } | null; input: { current: HTMLInputElement | HTMLTextAreaElement | null }; close: () => void; host: { current: HTMLElement | null } }) {
  const menu = useRef<HTMLDivElement>(null);
  const [canPaste, setCanPaste] = useState(false);
  const [gone, setGone] = useState(false);
  // (A wider capsule by one more item.)
  const width = kind === "selection" ? MENU.widthSelection : MENU.widthCaret + (canPaste ? MENU.pasteItem : 0);
  // Going, it stays where it was.
  const last = useRef(given);
  if (given) last.current = given;
  const at = last.current;
  const [originX, setOriginX] = useState(width / 2);
  useEffect(() => {
    if (!given) return;
    setGone(false);
    setCanPaste(clipboardFilled);
    let live = true;
    void navigator.permissions?.query({ name: "clipboard-read" as PermissionName }).then(async (state) => {
      if (state.state !== "granted") return;
      const text = await navigator.clipboard.readText();
      if (live && text) setCanPaste(true);
    }).catch(() => {});
    return () => {
      live = false;
    };
  }, [given]);
  useLayoutEffect(() => {
    if (!given) return;
    const box = host.current!.getBoundingClientRect();
    const frame = host.current!.closest<HTMLElement>(".nav-page__scroller, .list[data-standalone]")?.getBoundingClientRect() ?? { left: 0, right: window.innerWidth };
    const wanted = box.left + given.x - width / 2;
    const x = Math.max(frame.left + MENU.margin, Math.min(frame.right - MENU.margin - width, wanted)) - box.left;
    menu.current!.style.transform = `translate(${x}px, ${given.y}px)`;
    setOriginX(given.x - x);
  }, [given, host, width]);
  const act = (what?: () => void) => () => {
    what?.();
    close();
  };
  const command = (name: "cut" | "copy") => commandAction(input, name);
  const paste = () => pasteInto(input);
  const selectAll = () => input.current?.select();
  const selectWord = () => selectWordIn(input);
  const lookUp = openSelected(input, (text) => `https://www.google.com/search?q=define+${text}`);
  const canShare = typeof navigator !== "undefined" && !!navigator.share;
  // (A null action: drawn off, takes no tap.)
  const items: [string, (() => void) | null][] = kind === "selection"
    ? canPaste
      ? [["Cut", command("cut")], ["Copy", command("copy")], ["Paste", paste], ["AutoFill", null]]
      : [["Cut", command("cut")], ["Copy", command("copy")], ["AutoFill", null], ["Look Up", lookUp]]
    : [["Select", selectWord], ["Select All", selectAll], ...(canPaste ? ([["Paste", paste]] as [string, () => void][]) : []), ["AutoFill", null]];
  const more: MenuNode[] = useMemo(() => [
    { kind: "group", size: "medium", items: [
      { kind: "button", title: "Cut", icon: <Scissors size={24} strokeWidth={1.75} />, action: commandAction(input, "cut") },
      { kind: "button", title: "Copy", icon: <Copy size={24} strokeWidth={1.75} />, action: commandAction(input, "copy") },
      ...(canPaste ? [{ kind: "button" as const, title: "Paste", icon: <ClipboardPaste size={24} strokeWidth={1.75} />, action: () => pasteInto(input) }] : []),
    ] },
    { kind: "button", title: "AutoFill", icon: <Keyboard size={24} strokeWidth={1.75} />, disabled: true },
    { kind: "divider" },
    { kind: "button", title: "Look Up", icon: <Info size={24} strokeWidth={1.75} />, action: openSelected(input, (text) => `https://www.google.com/search?q=define+${text}`) },
    { kind: "button", title: "Translate", icon: <Languages size={24} strokeWidth={1.75} />, action: openSelected(input, (text) => `https://translate.google.com/?sl=auto&op=translate&text=${text}`) },
    { kind: "button", title: "Search Web", icon: <Search size={24} strokeWidth={1.75} />, action: openSelected(input, (text) => `https://www.google.com/search?q=${text}`) },
    { kind: "divider" },
    { kind: "button", title: "Share...", icon: <Share size={24} strokeWidth={1.75} />, disabled: !canShare, action: () => shareSelected(input) },
  ], [canPaste, canShare, input]);
  return (
    <div ref={menu} className="glass-input-menu" role={given ? "menu" : undefined} aria-hidden={given ? undefined : true} onMouseDown={(e) => e.preventDefault()}>
      <EditSurface open={!!given} gone={gone} width={width} origin={{ x: originX, y: at?.below === false ? MENU.height : 0 }} after={kind === "caret" ? EDIT_SPRING.caretAfter : 0}>
        <div className="glass-input-menu__items">
          {items.map(([label, action], i) => (
            <span key={label} style={{ display: "contents" }}>
              {i ? <span className="glass-input-menu__sep" /> : null}
              <button className="glass-input-menu__item" role="menuitem" aria-disabled={action ? undefined : true} tabIndex={given && action ? 0 : -1} onClick={action ? act(action) : undefined}>{label}</button>
            </span>
          ))}
          {kind === "selection" ? (
            <>
              <span style={{ flex: 1 }} />
              <MenuAnchor items={more} align="trailing" anchor={menu} openAfter={MORE_OPENS_AFTER} keepFocus fadeOut aria-label="More" onMorph={() => {
                setGone(true);
                close();
              }}>
                {(source) => (
                  <button {...source} type="button" className="glass-input-menu__more" role="menuitem" aria-label="More" tabIndex={given ? 0 : -1}>
                    <ChevronRight size={22} />
                  </button>
                )}
              </MenuAnchor>
            </>
          ) : null}
        </div>
      </EditSurface>
    </div>
  );
}

const linesOf = (lineLimit: TextFieldProps["lineLimit"]): readonly [number, number] | undefined => (lineLimit == null ? undefined : typeof lineLimit === "number" ? [1, lineLimit] : lineLimit);

/** SwiftUI's `TextField`: a real `<input>` (or a `<textarea>`, `axis: "vertical"`), so typing, IME, autofill, undo and selection are the browser's; the caret and the handles are drawn. */
export function TextField({ axis, lineLimit, ...props }: TextFieldProps) {
  return axis === "vertical" ? <Engine {...props} kind="multi" axisLines={linesOf(lineLimit)} /> : <Engine {...props} kind="field" />;
}

/** SwiftUI's `SecureField`: a real password input, for its password manager and its protections; discs and the last character typed are drawn over it. */
export function SecureField(props: SecureFieldProps) {
  return <Engine autoCorrect={false} {...props} kind="secure" />;
}

/** SwiftUI's `TextEditor`: a real `<textarea>` with UITextView's insets. */
export function TextEditor({ minHeight, height, ...props }: TextEditorProps) {
  return <Engine {...props} kind="editor" minHeight={minHeight} height={height} />;
}

export { useKeyboardInset };
