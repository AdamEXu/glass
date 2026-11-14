import type { ComponentType } from "react";
import AlertDoc from "./alert";
import ButtonDoc from "./button";
import ConfirmationDialogDoc from "./confirmation-dialog";
import GaugeDoc from "./gauge";
import GlassEffectDoc from "./glass-effect";
import GlassEffectContainerDoc from "./glass-effect-container";
import GlassProviderDoc from "./glass-provider";
import GlassGroupDoc from "./glass-group";
import LinkDoc from "./link";
import ListDoc from "./list";
import MenuDoc from "./menu";
import NavigationStackDoc from "./navigation-stack";
import PickersDoc from "./pickers";
import PopoverDoc from "./popover";
import ProgressViewDoc from "./progress-view";
import SegmentedPickerDoc from "./segmented-picker";
import SheetDoc from "./sheet";
import SliderDoc from "./slider";
import StepperDoc from "./stepper";
import ToggleDoc from "./toggle";
import TabViewDoc from "./tab-view";
import TextFieldDoc from "./text-field";

export const PAGES: Record<string, ComponentType> = {
  "glass-provider": GlassProviderDoc,
  "glass-effect": GlassEffectDoc,
  "glass-effect-container": GlassEffectContainerDoc,
  "glass-group": GlassGroupDoc,
  button: ButtonDoc,
  toggle: ToggleDoc,
  slider: SliderDoc,
  "segmented-picker": SegmentedPickerDoc,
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
