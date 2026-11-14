"use client";

import { Form, NavigationPage, NavigationStack, SecureField, Section, TextEditor, TextField } from "@adamexu/glass";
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

<TextField
  variant="roundedBorder"
  placeholder="Search"
  value={query}
  onValueChange={setQuery}
  onSubmit={setSubmitted}
  enterKeyHint="search"
/>
<SecureField variant="roundedBorder" placeholder="Password" autoComplete="current-password" />
<TextField variant="roundedBorder" placeholder="Notes" axis="vertical" lineLimit={[2, 5]} />`}
    >
      <div className="doc-stack">
        <TextField variant="roundedBorder" placeholder="Search" value={query} onValueChange={setQuery} onSubmit={setSubmitted} enterKeyHint="search" />
        <SecureField variant="roundedBorder" placeholder="Password" autoComplete="current-password" />
        <TextField variant="roundedBorder" placeholder="Notes" axis="vertical" lineLimit={[2, 5]} />
        <span className="doc-readout">{submitted === null ? "press Return in Search" : `submitted "${submitted}"`}</span>
      </div>
    </Example>
  );
}

function InForm() {
  return (
    <Example
      backdrop="plain"
      code={`<NavigationStack>
  <NavigationPage title="Account">
    <Form>
      <Section header="Profile">
        <TextField key="name" label="Name" placeholder="Required" autoComplete="name" />
        <TextField key="email" placeholder="Email" autoComplete="email" inputMode="email" autoCapitalize="none" autoCorrect={false} />
        <SecureField key="password" placeholder="Password" autoComplete="new-password" />
      </Section>
      <Section header="About">
        <TextField key="bio" placeholder="A short bio" axis="vertical" lineLimit={[1, 4]} />
      </Section>
      <Section header="Notes" footer="The editor grows with its text from 120 px.">
        <TextEditor key="notes" minHeight={120} aria-label="Notes" />
      </Section>
    </Form>
  </NavigationPage>
</NavigationStack>`}
    >
      <Phone title="Account">
        <NavigationStack aria-label="Account">
          <NavigationPage title="Account">
            <Form>
              <Section header="Profile">
                <TextField key="name" label="Name" placeholder="Required" autoComplete="name" />
                <TextField key="email" placeholder="Email" autoComplete="email" inputMode="email" autoCapitalize="none" autoCorrect={false} />
                <SecureField key="password" placeholder="Password" autoComplete="new-password" />
              </Section>
              <Section header="About">
                <TextField key="bio" placeholder="A short bio" axis="vertical" lineLimit={[1, 4]} />
              </Section>
              <Section header="Notes" footer="The editor grows with its text from 120 px.">
                <TextEditor key="notes" minHeight={120} aria-label="Notes" />
              </Section>
            </Form>
          </NavigationPage>
        </NavigationStack>
      </Phone>
    </Example>
  );
}

const SHARED_ROWS = [
  { name: "value", type: "string", description: "Controlled text." },
  { name: "defaultValue", type: "string", description: "Initial text when uncontrolled." },
  { name: "onValueChange", type: "(value: string) => void", description: "Every edit." },
  { name: "tint", type: "string", default: "caret blue", description: "Caret, handles and selection." },
  { name: "autoCorrect", type: "boolean", description: 'false: autocorrect="off" and spellCheck false.' },
  { name: "editMenu", type: "boolean", default: "true", description: "The glass text-edit menu after a selection or a tap on the caret." },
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
        Forms, autofill, IME, undo, spell checking and native selection are the browser&apos;s. Return in a one-line field calls <code>onSubmit</code> and ends
        editing; inside a form the browser&apos;s own submission still runs, and composition never submits. A vertical field grows with its text up to its{" "}
        <code>lineLimit</code>, then scrolls.
      </p>
      <Fields />

      <h2>In a Form</h2>
      <p>
        The default variant is plain, which is how a field sits in a Form row. A <code>label</code> is drawn 8 px before the field, as LabeledContent. The other
        input attributes (<code>autoComplete</code>, <code>inputMode</code>, <code>autoCapitalize</code>, <code>enterKeyHint</code> and so on) go on the element.
      </p>
      <InForm />

      <h2>Props</h2>
      <PropsTable
        title="TextField"
        rows={[
          ...SHARED_ROWS,
          { name: "placeholder", type: "string", description: "SwiftUI's title or prompt." },
          { name: "label", type: "ReactNode", description: "Drawn beside the field, 8 px before it; names the field." },
          { name: "variant", type: '"automatic" | "plain" | "roundedBorder"', default: '"automatic"', description: "automatic is plain." },
          { name: "axis", type: '"horizontal" | "vertical"', default: '"horizontal"', description: "vertical is a <textarea> that grows with its text." },
          { name: "lineLimit", type: "number | [min: number, max: number]", description: "Vertical only: rows jump (no animation); past max it scrolls." },
          { name: "onSubmit", type: "(value: string) => void", description: "Return in a one-line field, which also ends editing." },
          { name: "ref", type: "Ref<HTMLInputElement | HTMLTextAreaElement>", description: "The element." },
          {
            name: "...rest",
            type: "InputHTMLAttributes",
            description: "name, form, required, disabled, readOnly, autoFocus, autoComplete, inputMode, autoCapitalize, spellCheck, enterKeyHint, maxLength, pattern, aria-*, handlers: on the element.",
          },
          { name: "className, style", type: "string, CSSProperties", description: "On the outer box (the label's row when label is given)." },
        ]}
      />
      <PropsTable
        title="SecureField"
        rows={[
          { name: "all of TextField's", type: "", description: "Except axis and lineLimit. A real type=\"password\" input, with autoCorrect off." },
        ]}
      />
      <PropsTable
        title="TextEditor"
        rows={[
          ...SHARED_ROWS,
          { name: "minHeight", type: "number", description: "Grows with its text from here." },
          { name: "height", type: "number", description: "Fixed: scrolls inside." },
          { name: "ref", type: "Ref<HTMLTextAreaElement>", description: "The element." },
          { name: "...rest", type: "TextareaHTMLAttributes", description: "name, form, required, disabled, readOnly, aria-*. No placeholder, as in SwiftUI." },
          { name: "className, style", type: "string, CSSProperties", description: "On the outer box." },
        ]}
      />

      <h2>What is drawn</h2>
      <ul>
        <li>
          A 2 px caret that blinks in iOS&apos;s discrete steps: 1 s, restarted solid by any move or key, first shown 180 ms after focus, gone at once on blur. It keeps
          blinking under reduced motion, as iOS&apos;s does.
        </li>
        <li>The selection fill, line-tall and out to the text view&apos;s edge on wrapped lines, and its handles.</li>
        <li>A secure field&apos;s discs. The last character typed shows for 2 s (not the first into an empty field, never on backspace or while composing).</li>
      </ul>

      <h2>The edit menu</h2>
      <p>
        The text-edit menu is glass, like a menu. A press-and-lift that makes a selection opens Cut, Copy, (Paste,) AutoFill, Look Up and a chevron; a tap on the
        caret where it already stood opens Select, Select All, (Paste,) AutoFill 305 ms later. Paste shows only when this page cut or copied text, or the clipboard
        can be read without a prompt. The chevron morphs the capsule into a menu of the rest. Look Up, Translate and Search Web open a search page in a new tab;
        Share is the browser&apos;s share sheet; AutoFill is drawn off. The browser&apos;s own context menu stays on a secondary click.
      </p>

      <h2>Accessibility</h2>
      <p>
        The accessible name is <code>aria-label</code>, else <code>label</code>, else the placeholder. <code>disabled</code> looks the same, as on iOS. The menu
        follows the fallback modes and reduced motion as menus do.
      </p>

      <h2>SwiftUI</h2>
      <MappingTable
        rows={[
          ['TextField("Name", text: $name)', '<TextField placeholder="Name" value onValueChange>'],
          ['TextField(..., prompt: Text("..."))', 'placeholder="..."'],
          ["TextField(..., axis: .vertical).lineLimit(3...6)", '<TextField axis="vertical" lineLimit={[3, 6]}>'],
          [".textFieldStyle(.roundedBorder / .plain)", 'variant="roundedBorder" / "plain"'],
          ['LabeledContent("Label") { TextField(...) }', '<TextField label="Label">'],
          [".onSubmit { }", "onSubmit"],
          [".textContentType(.emailAddress) / .keyboardType(.emailAddress)", 'autoComplete="email" / inputMode="email"'],
          [".textInputAutocapitalization(.never) / .autocorrectionDisabled()", 'autoCapitalize="none" / autoCorrect={false}'],
          [".submitLabel(.search)", 'enterKeyHint="search"'],
          [".tint(c) on a field", "tint={c}"],
          ['SecureField("Password", text:)', '<SecureField placeholder="Password" value onValueChange>'],
          ["TextEditor(text:).frame(minHeight: 120) / .frame(height: 80)", "<TextEditor minHeight={120}> / height={80}"],
          [".disabled(true) on a field", "disabled"],
        ]}
      />
    </article>
  );
}
