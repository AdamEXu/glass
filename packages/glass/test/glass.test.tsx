import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { Glass, GlassContainer, GlassProvider } from "../src";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function mount(node: React.ReactNode) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return { host, unmount: () => act(() => root.unmount()) };
}

describe("Glass", () => {
  it("renders standalone glass with its content and DOM props", () => {
    const { host, unmount } = mount(
      <GlassProvider scheme="dark">
        <Glass width={120} height={44} id="pill" aria-label="pill" shape={{ radius: 12, corners: "circular" }}>
          hi
        </Glass>
      </GlassProvider>,
    );
    const glass = host.querySelector<HTMLElement>(".glass-effect")!;
    expect(glass.id).toBe("pill");
    expect(glass.getAttribute("aria-label")).toBe("pill");
    expect(glass.style.borderRadius).toBe("12px");
    expect(glass.dataset.ready).toBe("false");
    expect(glass.textContent).toBe("hi");
    unmount();
  });

  it("renders members inside a container", () => {
    const { host, unmount } = mount(
      <GlassContainer spacing={20}>
        <Glass glassId="a" width={60} height={60} shape="circle" />
        <Glass glassId="b" width={60} height={60} shape="circle" />
      </GlassContainer>,
    );
    expect(host.querySelectorAll(".glass-container .glass-effect--member")).toHaveLength(2);
    unmount();
  });
});
