import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { useCurrentUser } from "../auth/useCurrentUser";
import { ChevronDown, Menu } from "../components/brand";
import { LogoutIcon } from "../components/icons";
import { Badge, initials } from "../components/ui";

export function AppShell() {
  const { user, logout, mode } = useAuth();
  const me = useCurrentUser();
  const name = me.data?.name ?? user?.name ?? "";
  const email = me.data?.email ?? user?.email ?? "";
  return (
    <>
      <header className="topbar">
        <NavLink to="/" className="brand" style={{ textDecoration: "none" }}>
          <img src="/maersk-logo.png" alt="Maersk" />
          <span className="divider" />
          <span className="brand-name">AOT Playbook <b>Deliverables</b></span>
        </NavLink>
        <nav>
          <NavLink to="/" end>Home</NavLink>
        </nav>
        <div className="spacer" />
        {mode === "dev" && <Badge tone="amber">Dev sign-in</Badge>}
        {me.data && <Badge tone="navy">{me.data.role}</Badge>}
        <Menu label="Account" trigger={(open) => (
          <button className="menu-trigger" aria-haspopup="menu" aria-expanded={open} title={email}>
            <span className="avatar" style={{ marginLeft: 0 }}>{initials(name || "?")}</span>
            <span>{name}</span>
            <ChevronDown />
          </button>
        )}>
          {(close) => (
            <>
              <div className="menu-head">
                <strong>{name || "Signed in"}</strong>
                <small>{email}</small>
                {me.data && <div style={{ marginTop: 6 }}><Badge>{me.data.role}</Badge></div>}
              </div>
              <button className="menu-item danger" role="menuitem" onClick={() => { close(); void logout(); }}>
                <LogoutIcon /> Sign out
              </button>
            </>
          )}
        </Menu>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </>
  );
}
