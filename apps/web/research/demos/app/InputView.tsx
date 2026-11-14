"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { SecureField, TextEditor, TextField } from "@adamexu/glass";
import { Form, Section } from "@adamexu/glass";
import { NavigationPage, NavigationStack, SystemBackChevron, ToolbarItem } from "@adamexu/glass";
import { useDevice } from "./device";

/** InputView.swift. */
export function InputView() {
  const device = useDevice();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [bio, setBio] = useState("");
  const [notes, setNotes] = useState("");
  const clear = () => {
    setName("");
    setEmail("");
    setPassword("");
    setBio("");
    setNotes("");
  };
  return (
    <NavigationStack
      idiom={device.tabs}
      metrics={device.metrics}
      tabBar={device.tabBar}
      backIcon={SystemBackChevron}
      inlineTitleOffset={-1}
      root={
        <NavigationPage title="Input" toolbar={<ToolbarItem placement="topBarTrailing" title="Clear" icon={X} onAction={clear} />}>
          <Form>
            <Section header="Text Field">
              <TextField title="Name" text={name} onTextChange={setName} />
              <TextField title="Email" text={email} onTextChange={setEmail} />
            </Section>
            <Section header="Secure Field">
              <SecureField title="Password" text={password} onTextChange={setPassword} />
            </Section>
            <Section header="Multiline Text Field">
              <TextField title="Bio" text={bio} onTextChange={setBio} axis="vertical" lineLimit={[3, 6]} />
            </Section>
            <Section header="Text Editor">
              <TextEditor text={notes} onTextChange={setNotes} minHeight={120} />
            </Section>
          </Form>
        </NavigationPage>
      }
    />
  );
}
