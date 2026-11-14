import type { ComponentType } from "react";
import AlertDoc from "./alert";
import ButtonDoc from "./button";
import ConfirmationDialogDoc from "./confirmation-dialog";
import GaugeDoc from "./gauge";
import GlassDoc from "./glass";
import GlassContainerDoc from "./glass-container";
import GlassProviderDoc from "./glass-provider";
import GlassSurfaceDoc from "./glass-surface";
import LinkDoc from "./link";
import ListDoc from "./list";
import MenuDoc from "./menu";
import NavigationStackDoc from "./navigation-stack";
import PickersDoc from "./pickers";
import PopoverDoc from "./popover";
import ProgressViewDoc from "./progress-view";
import SegmentedControlDoc from "./segmented-control";
import SheetDoc from "./sheet";
import SliderDoc from "./slider";
import StepperDoc from "./stepper";
import SwitchDoc from "./switch";
import TabViewDoc from "./tab-view";
import TextFieldDoc from "./text-field";

export const PAGES: Record<string, ComponentType> = {
  "glass-provider": GlassProviderDoc,
  glass: GlassDoc,
  "glass-container": GlassContainerDoc,
  "glass-surface": GlassSurfaceDoc,
  button: ButtonDoc,
  switch: SwitchDoc,
  slider: SliderDoc,
  "segmented-control": SegmentedControlDoc,
  stepper: StepperDoc,
  "progress-view": ProgressViewDoc,
  gauge: GaugeDoc,
  link: LinkDoc,
  "text-field": TextFieldDoc,
  pickers: PickersDoc,
  alert: AlertDoc,
  "confirmation-dialog": ConfirmationDialogDoc,
  popover: PopoverDoc,
  sheet: SheetDoc,
  menu: MenuDoc,
  "tab-view": TabViewDoc,
  "navigation-stack": NavigationStackDoc,
  list: ListDoc,
};
