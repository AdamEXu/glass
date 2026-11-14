"use client";

import { cloneElement, type CSSProperties, isValidElement, type ReactElement, type ReactNode, type Ref, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button, type ButtonSize, type ButtonVariant } from "../button/Button";
import { useOpenState } from "../internal/open-state";
import { useGlassSettings } from "../internal/settings";
import { type EngineOptions, MenuEngine, type SourceProps } from "./engine";
import { collect, type MenuNode, type MenuOrder } from "./nodes";
import { DISABLED } from "./rows";

export { MenuCheckboxItem, type MenuCheckboxItemProps, MenuGroup, type MenuGroupProps, MenuItem, type MenuItemProps, type MenuOrder, MenuRadioGroup, type MenuRadioGroupProps, MenuRadioItem, type MenuRadioItemProps, MenuSection, type MenuSectionProps, MenuSeparator, Submenu, type SubmenuProps } from "./nodes";

type OpenProps = {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export type MenuProps = OpenProps & {
  /** The trigger's label, drawn as a `Button`. */
  label?: ReactNode;
  /** Your own trigger instead of a `Button`: it gets the handlers, the ref and the aria attributes. */
  trigger?: ReactElement;
  /** `MenuItem`, `MenuCheckboxItem`, `MenuSection`, `MenuSeparator`, `Submenu`, `MenuGroup`, `MenuRadioGroup`. */
  children?: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  tint?: string;
  icon?: ReactNode;
  order?: MenuOrder;
  /** How the panel lines up with the trigger. */
  align?: "center" | "trailing";
  disabled?: boolean;
  "aria-label"?: string;
  className?: string;
  style?: CSSProperties;
};

function setRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === "function") ref(value);
  else if (ref) (ref as { current: T | null }).current = value;
}

type Handler<E> = ((event: E) => void) | undefined;
const chain =
  <E extends { defaultPrevented: boolean }>(own: Handler<E>, ours: Handler<E>) =>
  (event: E) => {
    own?.(event);
    if (!event.defaultPrevented) ours?.(event);
  };

/** `trigger` cloned with the source's handlers, its own handlers first. */
function useCloned(trigger: ReactElement | undefined) {
  const own = trigger && isValidElement(trigger) ? (trigger.props as Record<string, unknown> & { ref?: Ref<HTMLElement> }) : null;
  return useCallback(
    (source: SourceProps) => {
      if (!trigger || !own) return trigger ?? null;
      return cloneElement(trigger as ReactElement<Record<string, unknown>>, {
        ...source,
        ref: (el: HTMLElement | null) => {
          source.ref(el);
          setRef(own.ref, el);
        },
        onPointerDown: chain(own.onPointerDown as Handler<React.PointerEvent>, source.onPointerDown),
        onKeyDown: chain(own.onKeyDown as Handler<React.KeyboardEvent>, source.onKeyDown),
        onClick: chain(own.onClick as Handler<React.MouseEvent>, source.onClick),
        ...(source.onContextMenu ? { onContextMenu: chain(own.onContextMenu as Handler<React.MouseEvent>, source.onContextMenu) } : null),
      });
    },
    [trigger, own],
  );
}

/**
 * SwiftUI `Menu`. A press on the trigger swells it and, lifted or held, opens the menu about 270 ms in: the trigger goes
 * round and the panel grows out of it. A finger still down can slide on to a row and lift there to choose it; lifted, a tap
 * on a row chooses and a tap outside closes. Enter, Space or ArrowDown open it from the keyboard.
 */
export function Menu({ label, trigger, children, variant = "glass", size, tint, icon, order = "automatic", align = "center", disabled = false, open, defaultOpen, onOpenChange, className, style, "aria-label": ariaLabel }: MenuProps) {
  const nodes = useMemo(() => collect(children), [children]);
  const [isOpen, setOpen] = useOpenState(open, defaultOpen, onOpenChange);
  const cloned = useCloned(trigger);
  return (
    <MenuEngine nodes={nodes} order={order} align={align} disabled={disabled} ariaLabel={ariaLabel ?? (typeof label === "string" ? label : undefined)} open={isOpen} controlled={open !== undefined} setOpen={setOpen}>
      {(source) =>
        trigger ? (
          cloned(source)
        ) : (
          <span ref={source.ref} className={`glass-menu-source${className ? ` ${className}` : ""}`} style={style} onPointerDown={source.onPointerDown} onKeyDown={source.onKeyDown}>
            <Button variant={variant} size={size} tint={tint} icon={icon} disabled={disabled} aria-label={ariaLabel} aria-haspopup="menu" aria-expanded={source["aria-expanded"]} aria-controls={source["aria-controls"]} onClick={source.onClick}>
              {label}
            </Button>
          </span>
        )
      }
    </MenuEngine>
  );
}

export type ContextMenuProps = OpenProps & {
  /** What a long press (or a secondary click, or the context-menu key) lifts. */
  children: ReactNode;
  /** The menu's items. */
  menu: ReactNode;
  /** Shown, 240 x 160, in place of the lifted content. */
  preview?: ReactNode;
  disabled?: boolean;
  "aria-label"?: string;
  className?: string;
  style?: CSSProperties;
};

/**
 * SwiftUI `.contextMenu { } preview: { }`. A long press lifts what it wraps out of the page: it creeps up under the finger,
 * at 0.7 s the page dims and the panel grows under it. Lifted or moved before that, nothing happens.
 */
export function ContextMenu({ children, menu, preview, disabled = false, open, defaultOpen, onOpenChange, className, style, "aria-label": ariaLabel }: ContextMenuProps) {
  const nodes = useMemo(() => collect(menu), [menu]);
  const [isOpen, setOpen] = useOpenState(open, defaultOpen, onOpenChange);
  return (
    <MenuEngine nodes={nodes} order="fixed" align="center" disabled={disabled} ariaLabel={ariaLabel} mode="lift" preview={preview} open={isOpen} controlled={open !== undefined} setOpen={setOpen}>
      {(source) => (
        <span {...source} className={`glass-menu-context${className ? ` ${className}` : ""}`} style={style}>
          {children}
        </span>
      )}
    </MenuEngine>
  );
}

export type MenuPickerOption<T extends string = string> = { value: T; label: string; icon?: ReactNode; disabled?: boolean };

export type MenuPickerProps<T extends string = string> = OpenProps & {
  options: MenuPickerOption<T>[];
  value?: T;
  defaultValue?: T;
  onValueChange?: (value: T) => void;
  /** The trigger's colour: the accent blue by default. */
  tint?: string;
  order?: MenuOrder;
  disabled?: boolean;
  /** A hidden input holding the value. */
  name?: string;
  "aria-label"?: string;
  className?: string;
  style?: CSSProperties;
};

function useValue<T>(value: T | undefined, defaultValue: T, onChange: ((value: T) => void) | undefined): [T, (next: T) => void] {
  const [own, setOwn] = useState(defaultValue);
  const current = value ?? own;
  const latest = useRef({ value, onChange });
  useLayoutEffect(() => {
    latest.current = { value, onChange };
  });
  const set = useCallback((next: T) => {
    if (latest.current.value === undefined) setOwn(next);
    latest.current.onChange?.(next);
  }, []);
  return [current, set];
}

/**
 * SwiftUI `Picker` with `.pickerStyle(.menu)`: the value and an up-down chevron in the accent colour (or `tint`); the menu
 * checks the selection.
 */
export function MenuPicker<T extends string = string>({ options, value, defaultValue, onValueChange, tint, order = "fixed", disabled = false, name, open, defaultOpen, onOpenChange, className, style, "aria-label": ariaLabel }: MenuPickerProps<T>) {
  const { scheme } = useGlassSettings();
  const [selected, setSelected] = useValue<T | undefined>(value, defaultValue ?? options[0]?.value, onValueChange as ((value: T | undefined) => void) | undefined);
  const [isOpen, setOpen] = useOpenState(open, defaultOpen, onOpenChange);
  const items = useMemo<MenuNode[]>(() => options.map((o) => ({ kind: "button", title: o.label, text: o.label, icon: o.icon, disabled: o.disabled, checkable: true, radio: true, checked: o.value === selected, action: () => setSelected(o.value) })), [options, selected, setSelected]);
  const shown = options.find((o) => o.value === selected);
  const color = disabled ? DISABLED[scheme] : (tint ?? (scheme === "dark" ? "rgb(0, 145, 255)" : "rgb(0, 136, 255)"));
  return (
    <MenuEngine nodes={items} order={order} align="center" disabled={disabled} ariaLabel={ariaLabel} picker open={isOpen} controlled={open !== undefined} setOpen={setOpen}>
      {(source) => (
        <>
          <button {...source} type="button" className={`glass-menu-picker${className ? ` ${className}` : ""}`} aria-label={ariaLabel} disabled={disabled} style={{ color, ...style }}>
            <span className="glass-menu-picker__value">{shown?.label}</span>
            <svg width={12.33} height={14.67} viewBox="0 0 12.33 14.67" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 5.3 6.17 1.6l4.16 3.7M2 9.4l4.17 3.67L10.33 9.4" />
            </svg>
          </button>
          {name ? <input type="hidden" name={name} value={selected ?? ""} /> : null}
        </>
      )}
    </MenuEngine>
  );
}

/** A menu out of any element: `children` gets the handlers. For sources like a text-edit menu's chevron. */
export function MenuAnchor({ items, order = "automatic", align = "center", disabled = false, open, defaultOpen, onOpenChange, "aria-label": ariaLabel, children, ...options }: OpenProps & { items: MenuNode[]; order?: MenuOrder; align?: "center" | "trailing"; disabled?: boolean; "aria-label"?: string; children: (source: SourceProps) => ReactNode } & EngineOptions) {
  const [isOpen, setOpen] = useOpenState(open, defaultOpen, onOpenChange);
  return (
    <MenuEngine nodes={items} order={order} align={align} disabled={disabled} ariaLabel={ariaLabel} open={isOpen} controlled={open !== undefined} setOpen={setOpen} {...options}>
      {children}
    </MenuEngine>
  );
}
