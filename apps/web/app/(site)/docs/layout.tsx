import { DocsNav } from "@/site/docs/DocsNav";
import "./docs.css";

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="wrap docs">
      <aside className="docs__side">
        <DocsNav />
      </aside>
      <main className="docs__main">{children}</main>
    </div>
  );
}
