import type { ReactNode } from "react";

export function SectionHead({ index, kicker, title, children, id }: { index: string; kicker: string; title: ReactNode; children?: ReactNode; id: string }) {
  return (
    <header className="section-head">
      <p className="section-head__kicker mono">
        <span>{index}</span>
        {kicker}
      </p>
      <h2 id={id} className="section-head__title">
        {title}
      </h2>
      {children ? <div className="section-head__lead">{children}</div> : null}
    </header>
  );
}
