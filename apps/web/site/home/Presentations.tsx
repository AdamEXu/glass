"use client";

import {
  Alert,
  Button,
  CloseGlyph,
  ConfirmationDialog,
  ConfirmGlyph,
  List,
  Menu,
  MenuButton,
  MenuDivider,
  MenuSection,
  NavigationPage,
  NavigationStack,
  Popover,
  Section,
  Sheet,
  Submenu,
  Text,
  ToolbarItem,
  useSheetMetrics,
  type Frame,
} from "@adamexu/glass";
import { Archive, Copy, Flag, Pencil, Share, Trash2 } from "lucide-react";
import { type RefObject, useRef, useState } from "react";
import { SectionHead } from "../ui/SectionHead";

const DETENTS = ["medium", "large"] as const;

// A presentation measures a ref source once, when it mounts. On a page that scrolls, the source has moved by the time it opens,
// so it is handed the source's frame as it is at the tap.
function frameOf(source: RefObject<HTMLElement | null>): Frame | undefined {
  const box = source.current?.getBoundingClientRect();
  return box ? { x: box.x, y: box.y, width: box.width, height: box.height } : undefined;
}
const noop = () => {};

export function Presentations() {
  const [showingAlert, setShowingAlert] = useState(false);
  const [showingDialog, setShowingDialog] = useState(false);
  const [showingPopover, setShowingPopover] = useState(false);
  const [showingSheet, setShowingSheet] = useState(false);
  const dialogSource = useRef<HTMLSpanElement>(null);
  const popoverSource = useRef<HTMLSpanElement>(null);
  const [dialogFrame, setDialogFrame] = useState<Frame>();
  const [popoverFrame, setPopoverFrame] = useState<Frame>();
  return (
    <section className="section" aria-labelledby="present-title">
      <div className="wrap">
        <SectionHead id="present-title" index="04" kicker="Presentations" title="Panels that grow out of what you touched.">
          <p>
            Alerts lean after your finger. Menus open from their button and let you slide straight onto a row. Sheets follow the finger one to one and turn from
            glass to opaque at the top. Open them.
          </p>
        </SectionHead>
        <div className="stage">
          <div className="stage__art" aria-hidden="true">
            <span className="stage__word">Open</span>
            <span className="stage__disc" />
            <span className="stage__bars" />
          </div>
          <div data-snap className="stage__buttons">
            <Button buttonStyle="glass" onClick={() => setShowingAlert(true)}>
              Alert
            </Button>
            <Menu label="Menu">
              <MenuSection>
                <MenuButton title="Share" icon={<Share size={20} />} action={noop} />
                <MenuButton title="Flag" icon={<Flag size={20} />} action={noop} />
              </MenuSection>
              <MenuButton title="Rename" icon={<Pencil size={20} />} action={noop} />
              <MenuButton title="Duplicate" icon={<Copy size={20} />} action={noop} />
              <Submenu title="Move to" icon={<Archive size={20} />}>
                <MenuButton title="Drafts" action={noop} />
                <MenuButton title="Archive" action={noop} />
                <MenuButton title="Shared" action={noop} />
              </Submenu>
              <MenuDivider />
              <MenuButton title="Delete" role="destructive" icon={<Trash2 size={20} />} action={noop} />
            </Menu>
            <Button
              buttonStyle="glass"
              onClick={() => {
                setPopoverFrame(frameOf(popoverSource));
                setShowingPopover(true);
              }}
            >
              <span ref={popoverSource}>Popover</span>
            </Button>
            <Button
              buttonStyle="glass"
              onClick={() => {
                setDialogFrame(frameOf(dialogSource));
                setShowingDialog(true);
              }}
            >
              <span ref={dialogSource}>Dialog</span>
            </Button>
            <Button buttonStyle="glassProminent" tint="#2b55ff" onClick={() => setShowingSheet(true)}>
              Sheet
            </Button>
          </div>
        </div>
        <Alert
          title="Delete this album?"
          message="Its photos stay in your library."
          actions={[
            { title: "Delete", role: "destructive" },
            { title: "Cancel", role: "cancel" },
          ]}
          isPresented={showingAlert}
          onDismiss={() => setShowingAlert(false)}
        />
        <ConfirmationDialog
          title="Share this album?"
          titleVisibility="visible"
          actions={[{ title: "Share link" }, { title: "Invite people" }, { title: "Stop sharing", role: "destructive" }, { title: "Cancel", role: "cancel" }]}
          source={dialogFrame}
          isPresented={showingDialog}
          onDismiss={() => setShowingDialog(false)}
        />
        <Popover source={popoverFrame} isPresented={showingPopover} onDismiss={() => setShowingPopover(false)}>
          <div className="popover-body">
            <strong>Sized to its content</strong>
            <p>A glass bubble with a tail, placed above, below or beside what opened it.</p>
          </div>
        </Popover>
        <Sheet isPresented={showingSheet} onDismiss={() => setShowingSheet(false)} detents={DETENTS as never} aria-label="Sheet demo">
          <SheetView dismiss={() => setShowingSheet(false)} />
        </Sheet>
      </div>
    </section>
  );
}

const ITEMS = Array.from({ length: 20 }, (_, i) => i + 1);

function SheetView({ dismiss }: { dismiss: () => void }) {
  const metrics = useSheetMetrics();
  return (
    <NavigationStack
      metrics={metrics}
      root={
        <NavigationPage
          title="Drag me"
          titleDisplayMode="inline"
          toolbar={
            <>
              <ToolbarItem placement="topBarLeading" title="Close" icon={CloseGlyph} onAction={dismiss} />
              <ToolbarItem placement="topBarTrailing" title="Done" icon={ConfirmGlyph} prominent onAction={dismiss} />
            </>
          }
        >
          <List>
            <Section footer="Pull up past the middle and the glass turns opaque. Fling down to dismiss, or tap the grabber to change detent.">
              {ITEMS.map((n) => (
                <Text key={n}>Item {n}</Text>
              ))}
            </Section>
          </List>
        </NavigationPage>
      }
    />
  );
}
