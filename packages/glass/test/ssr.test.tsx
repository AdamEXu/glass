// @vitest-environment node
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Glass, GlassContainer, GlassGroup, GlassProvider, GlassSurface, isGlassSupported } from "../src";

describe("server rendering", () => {
  it("says glass is unsupported on the server", () => {
    expect(isGlassSupported()).toBe(false);
  });

  it("renders every public component without a window", () => {
    const html = renderToString(
      <GlassProvider scheme="system">
        <GlassSurface rigid>
          <GlassGroup>
            <Glass width={120} height={44} interactive>
              fixed
            </Glass>
            <Glass className="auto">auto</Glass>
          </GlassGroup>
          <GlassContainer>
            <Glass glassId="a" width={40} height={40} />
          </GlassContainer>
        </GlassSurface>
      </GlassProvider>,
    );
    expect(html).toContain("fixed");
    expect(html).toContain('class="glass-effect auto"');
    expect(html).not.toContain("data-fallback");
    expect(html).not.toContain("<svg");
  });
});
