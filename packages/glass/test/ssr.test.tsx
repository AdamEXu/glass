// @vitest-environment node
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Gauge, Glass, GlassContainer, GlassGroup, GlassProvider, GlassSurface, isGlassSupported, Link, List, NavigationLink, NavigationPage, NavigationStack, ProgressView, Section, SecureField, Stepper, Switch, Text, TextEditor, TextField, ToolbarItem } from "../src";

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

  it("renders the flat controls without a window", () => {
    const html = renderToString(
      <GlassProvider scheme="dark">
        <Stepper label="Quantity" defaultValue={2} />
        <ProgressView label="Loading" />
        <ProgressView value={0.4} />
        <Gauge value={0.7} label="Battery" variant="accessoryCircularCapacity" />
        <Link href="/a">A</Link>
      </GlassProvider>,
    );
    expect(html).toContain('role="spinbutton"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('role="meter"');
    expect(html).toContain('href="/a"');
  });

  it("renders text fields without a window", () => {
    const html = renderToString(
      <GlassProvider scheme="light">
        <TextField placeholder="Name" label="Label" name="n" />
        <TextField axis="vertical" lineLimit={[2, 4]} defaultValue="a" />
        <SecureField placeholder="Password" />
        <TextEditor minHeight={120} />
      </GlassProvider>,
    );
    expect(html).toContain('placeholder="Name"');
    expect(html).toContain('type="password"');
    expect(html.match(/<textarea/g)?.length).toBe(2);
  });

  it("renders a navigation stack with a list without a window", () => {
    const html = renderToString(
      <GlassProvider scheme="light">
        <NavigationStack>
          <NavigationPage title="Settings" toolbar={<ToolbarItem role="close" />}>
            <List>
              <Section header="General">
                <Text key="a">About</Text>
                <Switch key="b">Wi-Fi</Switch>
                <NavigationLink key="c" value={1}>
                  Detail
                </NavigationLink>
              </Section>
            </List>
          </NavigationPage>
        </NavigationStack>
      </GlassProvider>,
    );
    expect(html).toContain("Settings");
    expect(html).toContain("General");
    expect(html).toContain('role="listitem"');
  });
});
