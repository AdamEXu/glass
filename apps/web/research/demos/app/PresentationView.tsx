"use client";

import { useCallback, useRef, useState } from "react";
import { Button } from "@adamexu/glass";
import { Gauge } from "@adamexu/glass";
import { ProgressView } from "@adamexu/glass";
import { List, NavigationLink, Section, Text } from "@adamexu/glass";
import { NavigationPage, NavigationStack, SystemBackChevron, ToolbarItem } from "@adamexu/glass";
import { Alert, ConfirmationDialog, Popover } from "@adamexu/glass";
import { CloseGlyph, ConfirmGlyph } from "@adamexu/glass";
import { Sheet, useSheetMetrics } from "@adamexu/glass";
import { useDevice } from "./device";

const DETENTS = ["medium", "large"] as const;
const ROWS = Array.from({ length: 30 }, (_, i) => i + 1);
const ITEMS = Array.from({ length: 20 }, (_, i) => i + 1);

/** PresentationView.swift. */
export function PresentationView() {
  const device = useDevice();
  const [showingAlert, setShowingAlert] = useState(false);
  const [showingDialog, setShowingDialog] = useState(false);
  const [showingSheet, setShowingSheet] = useState(false);
  const [showingPopover, setShowingPopover] = useState(false);
  const dialogSource = useRef<HTMLSpanElement>(null);
  const popoverSource = useRef<HTMLSpanElement>(null);
  const destination = useCallback(
    () => (
      <NavigationPage title="Detail">
        <List>
          {ROWS.map((n) => (
            <Text key={n}>Row {n}</Text>
          ))}
        </List>
      </NavigationPage>
    ),
    [],
  );
  return (
    <NavigationStack
      idiom={device.tabs}
      metrics={device.metrics}
      tabBar={device.tabBar}
      backIcon={SystemBackChevron}
      inlineTitleOffset={-1}
      destination={destination as never}
      root={
        <NavigationPage title="Presentation">
          <List>
            <Section header="Alerts & Dialogs">
              <Button onClick={() => setShowingAlert(true)}>Show Alert</Button>
              <Button onClick={() => setShowingDialog(true)}>
                <span ref={dialogSource}>Show Confirmation Dialog</span>
              </Button>
            </Section>
            <Section header="Sheets & Popovers">
              <Button onClick={() => setShowingSheet(true)}>Show Sheet</Button>
              <Button onClick={() => setShowingPopover(true)}>
                <span ref={popoverSource}>Show Popover</span>
              </Button>
            </Section>
            <Section header="Navigation">
              <NavigationLink value="detail">
                <Text>Push a Detail View</Text>
              </NavigationLink>
            </Section>
            <Section header="Progress">
              <ProgressView />
              <ProgressView value={0.4} />
              <Gauge value={0.7}>
                <Text>Battery</Text>
              </Gauge>
            </Section>
          </List>
          <Alert title="Delete Item?" message="This action can't be undone." actions={[{ title: "Delete", role: "destructive" }, { title: "Cancel", role: "cancel" }]} isPresented={showingAlert} onDismiss={() => setShowingAlert(false)} />
          <ConfirmationDialog title="Choose an Option" titleVisibility="visible" actions={[{ title: "Save" }, { title: "Discard", role: "destructive" }]} source={dialogSource} isPresented={showingDialog} onDismiss={() => setShowingDialog(false)} />
          <Popover source={popoverSource} isPresented={showingPopover} onDismiss={() => setShowingPopover(false)} compactAdaptation="popover">
            <div style={{ padding: "16.5px 16px 15.5px", font: "400 16px/19.33px Inter, sans-serif", whiteSpace: "pre" }}>Hello from a popover</div>
          </Popover>
          <Sheet isPresented={showingSheet} onDismiss={() => setShowingSheet(false)} detents={DETENTS as never}>
            <SheetView dismiss={() => setShowingSheet(false)} />
          </Sheet>
        </NavigationPage>
      }
    />
  );
}

function SheetView({ dismiss }: { dismiss: () => void }) {
  const metrics = useSheetMetrics();
  const device = useDevice();
  return (
    <NavigationStack
      idiom={device.tabs}
      metrics={metrics}
      inlineTitleOffset={-1}
      root={
        <NavigationPage
          title="Sheet"
          titleDisplayMode="inline"
          toolbar={
            <>
              <ToolbarItem placement="topBarLeading" title="Close" icon={CloseGlyph} onAction={dismiss} />
              <ToolbarItem placement="topBarTrailing" title="Done" icon={ConfirmGlyph} prominent onAction={dismiss} />
            </>
          }
        >
          <List>
            {ITEMS.map((n) => (
              <Text key={n}>Item {n}</Text>
            ))}
          </List>
        </NavigationPage>
      }
    />
  );
}
