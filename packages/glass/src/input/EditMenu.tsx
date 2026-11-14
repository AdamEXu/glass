"use client";

import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { EDIT_SPRING, EditSurface } from "../menu/EditSurface";
import { MenuAnchor } from "../menu/Menu";
import type { MenuNode } from "../menu/nodes";
import { CHEVRON, ICONS } from "./icons";
import { MENU, MORE_OPENS_AFTER } from "./metrics";

export type MenuAt = { x: number; y: number; kind: "selection" | "caret"; below?: boolean };

type FieldElement = HTMLInputElement | HTMLTextAreaElement;

/** iOS offers Paste when there's something to paste; a page can only ask (a permission prompt), so text cut or copied on this page counts. */
let clipboardFilled = false;
/** That text, for Paste where the clipboard can't be read: outside a secure context, or the read refused. */
let clipboardText: string | null = null;
let watching = false;

export function watchClipboard() {
  if (watching || typeof document === "undefined") return;
  watching = true;
  const filled = () => {
    clipboardFilled = true;
    const el = document.activeElement;
    clipboardText = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0) : String(document.getSelection());
  };
  document.addEventListener("copy", filled);
  document.addEventListener("cut", filled);
}

/**
 * The text-edit menu: a glass capsule placed as iOS places it, and its chevron, which morphs the capsule into a menu
 * (Cut, Copy, Paste; AutoFill; Look Up, Translate, Search Web; Share) that fades on a tap outside, keeping the selection.
 * Look Up, Translate and Search Web open a search page in a new tab; Share is the browser's share sheet. AutoFill is drawn
 * off: a page can't call up the browser's autofill.
 */
export function FieldEditMenu({ kind, at: given, input, close, host, scroller, readOnly }: { kind: "selection" | "caret"; at: MenuAt | null; input: RefObject<FieldElement | null>; close: () => void; host: RefObject<HTMLElement | null>; scroller: RefObject<HTMLElement | null> | null; readOnly: boolean }) {
  const menu = useRef<HTMLDivElement>(null);
  const [canPaste, setCanPaste] = useState(false);
  const [gone, setGone] = useState(false);
  const paste = canPaste && !readOnly;
  const width = kind === "selection" ? MENU.widthSelection : MENU.widthCaret + (paste ? MENU.pasteItem : 0);
  const last = useRef(given);
  if (given) last.current = given;
  const at = last.current;
  const [originX, setOriginX] = useState(width / 2);
  useEffect(() => {
    if (!given) return;
    setGone(false);
    setCanPaste(clipboardFilled);
    let live = true;
    void navigator.permissions
      ?.query({ name: "clipboard-read" as PermissionName })
      .then(async (state) => {
        if (state.state !== "granted") return;
        const text = await navigator.clipboard.readText();
        if (live && text) setCanPaste(true);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [given]);
  useLayoutEffect(() => {
    if (!given) return;
    const box = host.current!.getBoundingClientRect();
    const frame = scroller?.current?.getBoundingClientRect() ?? { left: 0, right: window.innerWidth };
    const wanted = box.left + given.x - width / 2;
    const x = Math.max(frame.left + MENU.margin, Math.min(frame.right - MENU.margin - width, wanted)) - box.left;
    menu.current!.style.transform = `translate(${x}px, ${given.y}px)`;
    setOriginX(given.x - x);
  }, [given, host, scroller, width]);
  const act = (what: () => void) => () => {
    what();
    close();
  };
  const command = (name: "cut" | "copy") => () => {
    input.current?.focus();
    document.execCommand(name);
  };
  const pasteText = () => {
    const insert = (text: string | null) => {
      if (text === null) return;
      input.current?.focus();
      document.execCommand("insertText", false, text);
    };
    if (!navigator.clipboard) return insert(clipboardText);
    void navigator.clipboard.readText().then(insert, () => insert(clipboardText));
  };
  const selectAll = () => input.current?.select();
  const selectWord = () => {
    const el = input.current!;
    const v = el.value;
    const i = el.selectionStart ?? 0;
    const isWord = (c?: string) => !!c && /\S/.test(c);
    let a = i;
    let b = i;
    while (isWord(v[a - 1])) a -= 1;
    while (isWord(v[b])) b += 1;
    el.setSelectionRange(a, b);
  };
  const selected = () => {
    const el = input.current;
    return el ? el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0) : "";
  };
  const open = (url: (text: string) => string) => () => void window.open(url(encodeURIComponent(selected())), "_blank", "noopener");
  const lookUp = open((text) => `https://www.google.com/search?q=define+${text}`);
  const translate = open((text) => `https://translate.google.com/?sl=auto&op=translate&text=${text}`);
  const searchWeb = open((text) => `https://www.google.com/search?q=${text}`);
  const share = () => void navigator.share?.({ text: selected() }).catch(() => {});
  const canShare = typeof navigator !== "undefined" && !!navigator.share;
  const cut = readOnly ? null : command("cut");
  // A null action is drawn off and takes no tap.
  const items: [string, (() => void) | null][] =
    kind === "selection"
      ? paste
        ? [["Cut", cut], ["Copy", command("copy")], ["Paste", pasteText], ["AutoFill", null]]
        : [["Cut", cut], ["Copy", command("copy")], ["AutoFill", null], ["Look Up", lookUp]]
      : [["Select", selectWord], ["Select All", selectAll], ...(paste ? ([["Paste", pasteText]] as [string, () => void][]) : []), ["AutoFill", null]];
  const more: MenuNode[] = [
    {
      kind: "group",
      size: "medium",
      items: [
        { kind: "button", title: "Cut", text: "Cut", icon: ICONS.scissors, disabled: !cut, action: cut ?? undefined },
        { kind: "button", title: "Copy", text: "Copy", icon: ICONS.copy, action: command("copy") },
        ...(paste ? [{ kind: "button" as const, title: "Paste", text: "Paste", icon: ICONS.paste, action: pasteText }] : []),
      ],
    },
    { kind: "button", title: "AutoFill", text: "AutoFill", icon: ICONS.keyboard, disabled: true },
    { kind: "divider" },
    { kind: "button", title: "Look Up", text: "Look Up", icon: ICONS.info, action: lookUp },
    { kind: "button", title: "Translate", text: "Translate", icon: ICONS.languages, action: translate },
    { kind: "button", title: "Search Web", text: "Search Web", icon: ICONS.search, action: searchWeb },
    { kind: "divider" },
    { kind: "button", title: "Share...", text: "Share...", icon: ICONS.share, disabled: !canShare, action: share },
  ];
  return (
    <div ref={menu} className="glass-input-menu" role={given ? "menu" : undefined} aria-label={given ? "Edit" : undefined} aria-hidden={given ? undefined : true} onMouseDown={(e) => e.preventDefault()}>
      <EditSurface open={!!given} gone={gone} width={width} origin={{ x: originX, y: at?.below === false ? MENU.height : 0 }} after={kind === "caret" ? EDIT_SPRING.caretAfter : 0}>
        <div className="glass-input-menu__items">
          {items.map(([label, action], i) => (
            <span key={label} style={{ display: "contents" }}>
              {i ? <span className="glass-input-menu__sep" /> : null}
              <button type="button" className="glass-input-menu__item" role="menuitem" aria-disabled={action ? undefined : true} tabIndex={given && action ? 0 : -1} onClick={action ? act(action) : undefined}>
                {label}
              </button>
            </span>
          ))}
          {kind === "selection" ? (
            <>
              <span style={{ flex: 1 }} />
              <MenuAnchor
                items={more}
                align="trailing"
                anchor={menu}
                openAfter={MORE_OPENS_AFTER}
                keepFocus
                fadeOut
                aria-label="More"
                onMorph={() => {
                  setGone(true);
                  close();
                }}
              >
                {(source) => (
                  <button {...source} type="button" className="glass-input-menu__more" role="menuitem" aria-label="More" tabIndex={given ? 0 : -1}>
                    {CHEVRON}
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
