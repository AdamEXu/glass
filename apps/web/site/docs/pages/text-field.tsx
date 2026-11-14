"use client";

import { Form, NavigationPage, NavigationStack, SecureField, Section, TextEditor, TextField, ToolbarItem } from "@adamexu/glass";
import { X } from "lucide-react";
import { useState } from "react";
import { DocHeader, Example, MappingTable, PropsTable } from "../ui";
import { Phone } from "./Phone";

function Fields() {
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState<string | null>(null);
  return (
    <Example
      backdrop="plain"
      code={`const [query, setQuery] = useState("");
const [submitted, setSubmitted] = useState<string | null>(null);

<TextField title="Name" autoComplete="name" />
<TextField
  title="Search"
  textFieldStyle="roundedBorder"
  text={query}
  onTextChange={setQuery}
  onSubmit={() => setSubmitted(query)}
/>
<SecureField title="Password" textFieldStyle="roundedBorder" autoComplete="current-password" />
<TextField title="Notes" axis="vertical" lineLimit={[2, 5]} />`}
    >
      <div className="doc-alone">
        <TextField title="Name" autoComplete="name" />
        <TextField title="Search" textFieldStyle="roundedBorder" text={query} onTextChange={setQuery} onSubmit={() => setSubmitted(query)} />
        <SecureField title="Password" textFieldStyle="roundedBorder" autoComplete="current-password" />
        <TextField title="Notes" axis="vertical" lineLimit={[2, 5]} />
        <span className="doc-readout">{submitted === null ? "press Return in Search" : `submitted "${submitted}"`}</span>
      </div>
    </Example>
  );
}

const EMPTY = { name: "", email: "", password: "", bio: "", notes: "" };

function InForm() {
  const [values, setValues] = useState(EMPTY);
  const set = (patch: Partial<typeof EMPTY>) => setValues((v) => ({ ...v, ...patch }));
  return (
    <Example
      backdrop="plain"
      code={`const [values, setValues] = useState(EMPTY);
const set = (patch) => setValues((v) => ({ ...v, ...patch }));

<NavigationStack
  root={
    <NavigationPage title="Input" toolbar={<ToolbarItem title="Clear" icon={X} onAction={() => setValues(EMPTY)} />}>
      <Form>
        <Section header="Text Field">
          <TextField title="Name" text={values.name} onTextChange={(name) => set({ name })} autoComplete="name" />
          <TextField title="Email" text={values.email} onTextChange={(email) => set({ email })} inputMode="email" autoComplete="email" autoCapitalize="none" />
        </Section>
        <Section header="Secure Field">
          <SecureField title="Password" text={values.password} onTextChange={(password) => set({ password })} autoComplete="current-password" />
        </Section>
        <Section header="Multiline Text Field">
          <TextField title="Bio" text={values.bio} onTextChange={(bio) => set({ bio })} axis="vertical" lineLimit={[3, 6]} />
        </Section>
        <Section header="Text Editor">
          <TextEditor text={values.notes} onTextChange={(notes) => set({ notes })} minHeight={120} aria-label="Notes" />
        </Section>
      </Form>
    </NavigationPage>
  }
/>`}
    >
      <Phone>
        <NavigationStack
          root={
            <NavigationPage title="Input" toolbar={<ToolbarItem title="Clear" icon={X} onAction={() => setValues(EMPTY)} />}>
              <Form>
                <Section header="Text Field">
                  <TextField title="Name" text={values.name} onTextChange={(name) => set({ name })} autoComplete="name" />
                  <TextField title="Email" text={values.email} onTextChange={(email) => set({ email })} inputMode="email" autoComplete="email" autoCapitalize="none" />
                </Section>
                <Section header="Secure Field">
                  <SecureField title="Password" text={values.password} onTextChange={(password) => set({ password })} autoComplete="current-password" />
                </Section>
                <Section header="Multiline Text Field">
                  <TextField title="Bio" text={values.bio} onTextChange={(bio) => set({ bio })} axis="vertical" lineLimit={[3, 6]} />
                </Section>
                <Section header="Text Editor">
                  <TextEditor text={values.notes} onTextChange={(notes) => set({ notes })} minHeight={120} aria-label="Notes" />
                </Section>
              </Form>
            </NavigationPage>
          }
        />
      </Phone>
    </Example>
  );
}

const SHARED_ROWS = [
  { name: "text", type: "string", description: "Controlled text: SwiftUI's text: binding." },
  { name: "defaultValue", type: "string", default: '""', description: "Initial text when uncontrolled." },
  { name: "onTextChange", type: "(text: string) => void", description: "Every edit." },
  { name: "tint", type: "string", default: "caret blue", description: "Caret, handles and selection." },
  { name: "disabled", type: "boolean", default: "false", description: "Takes no touches. It looks the same, as on iOS." },
  { name: "autoComplete", type: "string", description: "SwiftUI's .textContentType, as the browser's autofill names it." },
  { name: "inputMode", type: '"text" | "email" | "url" | "numeric" | "decimal" | "tel" | "search"', description: "SwiftUI's .keyboardType, for on-screen keyboards." },
  { name: "autoCapitalize", type: '"none" | "sentences" | "words" | "characters"', description: ".textInputAutocapitalization." },
  { name: "autoCorrect", type: "boolean", description: 'false: autocorrect="off" and spellCheck off.' },
  { name: "onSubmit", type: "() => void", description: "Return in a one-line field, which also ends editing. A vertical field and an editor take Return as a new line." },
  { name: "editMenu", type: "boolean", default: "true", description: "The glass text-edit menu (never on a secure field)." },
  { name: "name, id, autoFocus", type: "string, string, boolean", description: "On the element." },
  { name: "onFocus, onBlur", type: "() => void", description: "Editing begins and ends." },
  { name: "aria-label", type: "string", description: "The accessible name; title otherwise." },
  { name: "className, style", type: "string, CSSProperties", description: "On the field's box." },
];

export default function TextFieldDoc() {
  return (
    <article className="doc">
      <DocHeader
        title="Text fields"
        summary="TextField, SecureField and TextEditor are real input and textarea elements, drawn with the iOS caret, selection, handles and glass edit menu."
        importLine={`import { SecureField, TextEditor, TextField } from "@adamexu/glass";`}
      />

      <h2>Fields</h2>
      <p>
        Autofill, IME, undo, spell checking and native selection are the browser&apos;s. <code>title</code> is the placeholder (unless <code>prompt</code> is given)
        and the accessible name. Return in a one-line field calls <code>onSubmit</code> and ends editing; composition never submits. A vertical field grows with
        its text up to its <code>lineLimit</code>, then scrolls.
      </p>
      <Fields />

      <h2>In a Form</h2>
      <p>
        The default style is plain, which is how a field sits in a Form row. A <code>label</code> is drawn 8 px before the field, as LabeledContent. A{" "}
        <code>TextEditor</code> has no placeholder, as in SwiftUI, and grows with its text from <code>minHeight</code>.
      </p>
      <InForm />

      <h2>Props</h2>
      <PropsTable
        title="TextField"
        rows={[
          ...SHARED_ROWS,
          { name: "title", type: "string", description: "The placeholder, unless prompt is given, and the accessible name." },
          { name: "prompt", type: "string", description: "The placeholder in place of the title." },
          { name: "label", type: "ReactNode", description: "LabeledContent's label, drawn 8 px before the field." },
          { name: "textFieldStyle", type: '"automatic" | "plain" | "roundedBorder"', default: '"automatic"', description: "automatic is plain." },
          { name: "axis", type: '"horizontal" | "vertical"', default: '"horizontal"', description: "vertical is a <textarea> that grows with its text." },
          { name: "lineLimit", type: "number | readonly [number, number]", description: "Vertical only: rows jump (no animation); past the most it scrolls." },
        ]}
      />
      <PropsTable
        title="SecureField"
        rows={[
          { name: "all of TextField's", type: "", description: 'Except axis and lineLimit. A real type="password" input; no edit menu.' },
        ]}
      />
      <PropsTable
        title="TextEditor"
        rows={[
          ...SHARED_ROWS.filter((r) => r.name !== "onSubmit"),
          { name: "minHeight", type: "number", description: "SwiftUI's .frame(minHeight:): grows with its text from here." },
          { name: "height", type: "number", description: ".frame(height:): fixed, scrolls inside." },
        ]}
      />

      <h2>What is drawn</h2>
      <ul>
        <li>
          A 2 px caret that blinks in iOS&apos;s discrete steps: 1 s, restarted solid by any move or key, first shown 180 ms after focus, gone at once on blur.
        </li>
        <li>The selection fill, line-tall and out to the text view&apos;s edge on wrapped lines, and its handles.</li>
        <li>A secure field&apos;s discs. The last character typed shows for 2 s (not the first into an empty field).</li>
      </ul>

      <h2>The edit menu</h2>
      <p>
        The text-edit menu is glass. A press-and-lift that makes a selection opens Cut, Copy, AutoFill, Look Up and a chevron (Cut, Copy, Paste, AutoFill when there is something to paste); a tap on the caret where it
        already stood opens Select, Select All, (Paste,) AutoFill 305 ms later. Paste shows only when this page cut or copied text, or the clipboard can be read
        without a prompt. The chevron morphs the capsule into a menu of the rest: Look Up, Translate and Search Web open a search page in a new tab; Share is the
        browser&apos;s share sheet; AutoFill is drawn off. The browser&apos;s own context menu stays on a secondary click.
      </p>

      <h2>Accessibility</h2>
      <p>
        The accessible name is <code>aria-label</code>, else <code>title</code>. <code>disabled</code> looks the same, as on iOS.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ['TextField("Name", text: $name)', '<TextField title="Name" text onTextChange>'],
          ['TextField("Name", text:, prompt: Text("..."))', 'prompt="..."'],
          ["TextField(..., axis: .vertical).lineLimit(3...6)", '<TextField axis="vertical" lineLimit={[3, 6]}>'],
          [".textFieldStyle(.roundedBorder / .plain)", 'textFieldStyle="roundedBorder" / "plain"'],
          ['LabeledContent("Label") { TextField(...) }', '<TextField label="Label">'],
          [".onSubmit { }", "onSubmit"],
          [".textContentType(.emailAddress) / .keyboardType(.emailAddress)", 'autoComplete="email" / inputMode="email"'],
          [".textInputAutocapitalization(.never) / .autocorrectionDisabled()", 'autoCapitalize="none" / autoCorrect={false}'],
          [".tint(c) on a field", "tint={c}"],
          ['SecureField("Password", text:)', '<SecureField title="Password" text onTextChange>'],
          ["TextEditor(text:).frame(minHeight: 120) / .frame(height: 80)", "<TextEditor minHeight={120}> / height={80}"],
          [".disabled(true) on a field", "disabled"],
        ]}
      />
    </article>
  );
}
