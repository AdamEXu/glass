"use client";

import { Check, Copy } from "lucide-react";
import { highlight } from "./highlight";
import { useCopy } from "./useCopy";

export function CodeBlock({ code, label, className }: { code: string; label?: string; className?: string }) {
  const [copied, copy] = useCopy();
  const text = code.replace(/\n$/, "");
  return (
    <div className={`code ${className ?? ""}`}>
      {label ? <div className="code__label mono">{label}</div> : null}
      <pre>
        <code>
          {highlight(text).map((token, i) =>
            token.kind ? (
              <span key={i} className={`tk-${token.kind}`}>
                {token.text}
              </span>
            ) : (
              token.text
            ),
          )}
        </code>
      </pre>
      <button type="button" className="code__copy" onClick={() => copy(text)} aria-label={copied ? "Copied" : "Copy code"}>
        {copied ? <Check size={16} strokeWidth={2.25} /> : <Copy size={16} strokeWidth={2} />}
      </button>
    </div>
  );
}
