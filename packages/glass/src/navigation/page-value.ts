import type { ReactElement } from "react";
import type { NavigationPageProps } from "./NavigationStack";

export abstract class PageValue {
  abstract render(): ReactElement<NavigationPageProps>;
}
