"use client";

import { Alert, Button, ConfirmationDialog, GlassSurface, Menu, MenuItem, MenuSection, MenuSeparator, Popover, Sheet, Submenu } from "@adamexu/glass";
import { Archive, Copy, Ellipsis, Flag, Pencil, Share, Trash2 } from "lucide-react";
import { SectionHead } from "../ui/SectionHead";

export function Presentations() {
  return (
    <section className="section" aria-labelledby="present-title">
      <div className="wrap">
        <SectionHead id="present-title" index="04" kicker="Presentations" title="Panels that grow out of what you touched.">
          <p>
            Alerts lean after your finger. Menus open from their button and let you slide straight onto a row. Sheets follow the finger one to one and turn
            from glass to opaque at the top. Open them.
          </p>
        </SectionHead>
        <GlassSurface rigid className="stage">
          <div className="stage__art" aria-hidden="true">
            <span className="stage__word">Open</span>
            <span className="stage__disc" />
            <span className="stage__bars" />
          </div>
          <div className="stage__buttons">
            <Alert
              title="Delete this album?"
              message="Its photos stay in your library."
              actions={[{ label: "Cancel", role: "cancel" }, { label: "Delete", role: "destructive" }]}
              trigger={<Button variant="glass" size="large">Alert</Button>}
            />
            <Menu label="Menu" size="large">
              <MenuGroupRow />
              <MenuItem icon={<Pencil size={20} />}>Rename</MenuItem>
              <MenuItem icon={<Copy size={20} />}>Duplicate</MenuItem>
              <Submenu label="Move to" icon={<Archive size={20} />}>
                <MenuItem>Drafts</MenuItem>
                <MenuItem>Archive</MenuItem>
                <MenuItem>Shared</MenuItem>
              </Submenu>
              <MenuSeparator />
              <MenuItem role="destructive" icon={<Trash2 size={20} />}>
                Delete
              </MenuItem>
            </Menu>
            <Popover aria-label="About popovers" trigger={<Button variant="glass" size="large">Popover</Button>}>
              <div className="popover-body">
                <strong>Sized to its content</strong>
                <p>A glass bubble with a tail, placed above, below or beside what opened it.</p>
              </div>
            </Popover>
            <ConfirmationDialog
              title="Share this album?"
              actions={[{ label: "Share link" }, { label: "Invite people" }, { label: "Stop sharing", role: "destructive" }, { label: "Cancel", role: "cancel" }]}
              trigger={<Button variant="glass" size="large" icon={<Share size={20} strokeWidth={2.25} />} aria-label="Confirmation dialog" />}
            />
            <Sheet
              detents={["medium", "large"]}
              aria-label="Sheet demo"
              trigger={
                <Button variant="glassProminent" size="large" tint="#2b55ff">
                  Sheet
                </Button>
              }
            >
              <div className="sheet-body" data-sheet-scroll>
                <h3>Drag me</h3>
                <p>Pull up past the middle and the glass turns opaque. Fling down to dismiss, or tap the grabber to change detent.</p>
                {Array.from({ length: 8 }, (_, i) => (
                  <div key={i} className="sheet-body__row">
                    <span className="sheet-body__dot" style={{ background: ["#ff5a1f", "#2b55ff", "#ffcf33", "#18b56b"][i % 4] }} />
                    <span>Item {i + 1}</span>
                  </div>
                ))}
              </div>
            </Sheet>
          </div>
        </GlassSurface>
      </div>
    </section>
  );
}

function MenuGroupRow() {
  return (
    <MenuSection>
      <MenuItem icon={<Share size={20} />}>Share</MenuItem>
      <MenuItem icon={<Flag size={20} />}>Flag</MenuItem>
      <MenuItem icon={<Ellipsis size={20} />} keepOpen>
        More
      </MenuItem>
    </MenuSection>
  );
}
