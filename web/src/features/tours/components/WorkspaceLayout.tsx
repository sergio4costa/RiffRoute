import { Route } from "lucide-react";
import type { ReactNode } from "react";
import { AUTH_LOGOUT_API_PATH, ICON_SIZE } from "@/constants";

interface WorkspaceLayoutProps {
  readonly children: ReactNode;
  readonly onTours: () => void;
  readonly saving: boolean;
}

export const WorkspaceLayout = ({ children, onTours, saving }: WorkspaceLayoutProps) => (
  <div className="app-shell">
    <aside className="app-sidebar">
      <div className="app-brand"><span className="brand-mark">R</span><span>RiffRoute</span></div>
      <nav aria-label="Workspace" className="workspace-nav">
        <p className="nav-heading">WORKSPACE</p>
        <button className="workspace-link" type="button" aria-current="page" onClick={onTours} disabled={saving}><Route size={ICON_SIZE.navigation} aria-hidden="true" /> Tours</button>
      </nav>
      <div className="sidebar-note"><span className="status-dot" /> Shared workspace
        <p>Everyone can view and edit these plans.</p>
      </div>
    </aside>
    <div className="app-main">
      <header className="app-header">
        <span>Workspace <span aria-hidden="true">/</span> <strong>Tours</strong></span>
        <form action={AUTH_LOGOUT_API_PATH} method="post">
          <button className="tour-button-secondary" type="submit" disabled={saving}>Sign out</button>
        </form>
      </header>
      <main className="app-content">{children}</main>
    </div>
  </div>
);
