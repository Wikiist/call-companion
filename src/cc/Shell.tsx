import { useAuthActions } from "@convex-dev/auth/react";
import {
  BookOpen,
  BriefcaseBusiness,
  Check,
  ChevronRight,
  ClipboardList,
  Keyboard,
  Layers,
  LayoutDashboard,
  MonitorOff,
  MonitorUp,
  Radio,
  Users,
  UsersRound,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { getViktorSpaceIsPreviewDeployment } from "@/lib/viktor-spaces-access/config";
import { BoardActions } from "./Board";
import { internalOnly, setClientView, useClientView } from "./clientView";
import { NewClientButton } from "./Intake";
import {
  Button,
  Card,
  Menu,
  MenuItem,
  Overlay,
  ScreenBoundary,
  Skeleton,
  StageChip,
} from "./kit";
import { CopyLibraryLink } from "./Library";
import { LibraryLoading } from "./LibraryKit";
import { STAGE_COLORS, seedProblems, stages } from "./seed";
import { useWorkspace, WorkspaceProvider } from "./store";
import { VoicesProvider } from "./voices";

export const routeNames = [
  "Library",
  "Clients",
  "Intake",
  "Live call",
  "Work board",
  "People map",
];
export const routeSlugs = [
  "/library",
  "/clients",
  "intake",
  "live",
  "board",
  "people",
];
const icons = [
  BookOpen,
  Users,
  ClipboardList,
  Radio,
  BriefcaseBusiness,
  UsersRound,
];
export function Shell() {
  return (
    <ScreenBoundary fullPage title="Your workspace couldn't load">
      <WorkspaceProvider>
        <VoicesProvider>
          <ShellContent />
        </VoicesProvider>
      </WorkspaceProvider>
    </ScreenBoundary>
  );
}
/** Loading state shaped like the screen that is about to appear. */
function ScreenLoading({ index }: { index: number }) {
  if (index === 0) return <LibraryLoading />;
  const block = (className: string, key?: number) => (
    <div key={key} className={`cc-skeleton ${className}`} aria-hidden="true">
      <div />
      <div />
      <div />
    </div>
  );
  const layouts: Record<number, ReactNode> = {
    1: (
      <div className="cc-loading-stack">
        {[0, 1, 2].map(i => block("cc-loading-row", i))}
      </div>
    ),
    2: (
      <div className="cc-loading-stack">
        {block("cc-loading-band")}
        <div className="cc-loading-split">
          {block("cc-loading-panel")}
          {block("cc-loading-panel")}
        </div>
      </div>
    ),
    3: (
      <div className="cc-loading-stack">
        {block("cc-loading-strip")}
        <div className="cc-loading-split">
          {block("cc-loading-panel tall")}
          {block("cc-loading-panel tall")}
        </div>
      </div>
    ),
    4: (
      <div className="cc-loading-stack">
        {block("cc-loading-band")}
        <div className="cc-loading-columns">
          {[0, 1, 2].map(i => block("cc-loading-panel", i))}
        </div>
      </div>
    ),
    5: (
      <div className="cc-loading-stack">
        {block("cc-loading-strip")}
        <div className="cc-loading-split">
          {block("cc-loading-panel tall")}
          {block("cc-loading-panel tall")}
        </div>
      </div>
    ),
  };
  return (
    <div role="status" aria-label="Loading workspace">
      {layouts[index] ?? (
        <div className="cc-stack">
          <Skeleton />
          <Skeleton />
        </div>
      )}
    </div>
  );
}
function ShellContent() {
  const {
    clients,
    suggestions,
    ready,
    saving,
    reset,
    activeId,
    setActiveId,
    live,
  } = useWorkspace();
  const { signOut } = useAuthActions();
  const location = useLocation(),
    navigate = useNavigate();
  const [confirm, setConfirm] = useState(false),
    [shortcuts, setShortcuts] = useState(false);

  const requestedId = location.pathname.match(/^\/clients\/([^/]+)\//)?.[1];
  // While the workspace loads, keep the client links pointing at the requested client.
  const active =
    clients.find(c => c.id === (requestedId || activeId)) ??
    clients[0] ??
    (ready
      ? undefined
      : {
          id: requestedId || activeId,
          name: "",
          stageId: null,
          isDemo: false,
        });
  const sharing = useClientView();
  // A call keeps running while the consultant moves between screens; this pill leads back to it.
  const callRunning = live.sessions.find(
    s => s.state === "running" && s.clientId === active?.id,
  );
  const paths = useMemo(
    () =>
      routeSlugs.map((p, i) =>
        i < 2 ? p : `/clients/${active?.id ?? "none"}/${p}`,
      ),
    [active?.id],
  );
  const index = location.pathname.startsWith("/library")
    ? 0
    : location.pathname === "/clients"
      ? 1
      : routeSlugs.findIndex(
          (s, i) => i >= 2 && location.pathname.endsWith(`/${s}`),
        );
  const title =
    location.pathname === "/styleguide"
      ? "Styleguide"
      : location.pathname === "/settings"
        ? "Account"
        : location.pathname === "/stages"
          ? "Company stages"
          : (routeNames[index] ?? "Call Companion");
  useEffect(() => {
    document.title = `${title} · Call Companion`;
  }, [title]);
  useEffect(() => {
    let prefix = false;
    let timer: ReturnType<typeof setTimeout>;
    const handler = (event: KeyboardEvent) => {
      const target =
        event.target instanceof Element ? event.target : document.body;
      if (
        target.closest("input,textarea,select,[contenteditable=true]") ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      if (event.key === "?") {
        setShortcuts(true);
        return;
      }
      if (event.key === "g") {
        prefix = true;
        clearTimeout(timer);
        timer = setTimeout(() => {
          prefix = false;
        }, 1000);
        return;
      }
      if (prefix) {
        prefix = false;
        const n = ["l", "c", "i", "v", "w", "p"].indexOf(event.key);
        if (n >= 0 && (n < 2 || active)) {
          event.preventDefault();
          navigate(paths[n]);
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => {
      window.removeEventListener("keydown", handler);
      clearTimeout(timer);
    };
  }, [active, navigate, paths]);
  return (
    <>
      <div className="cc-notice">
        <p>
          Call Companion is built for a laptop screen. Make the window wider.
        </p>
      </div>
      <div className="cc-shell">
        <aside className="cc-sidebar" aria-label="App sidebar">
          <NavLink to="/" className="cc-brand">
            <img
              src={`${import.meta.env.BASE_URL}favicon.svg`}
              alt=""
              width={32}
              height={32}
            />
            <div>
              <h3>Call Companion</h3>
              <p className="small muted">for Viktor consultants</p>
            </div>
          </NavLink>
          <nav aria-label="Main navigation">
            {routeNames.map((name, i) => {
              const Icon = icons[i];
              if (sharing && (i < 2 || i === 5)) return null;
              return (
                <div key={name}>
                  {i === 2 && !sharing && (
                    <NavLink to="/stages" className="cc-nav">
                      <Layers size={18} />
                      Stages
                    </NavLink>
                  )}
                  {i === 2 && (
                    <div className={`cc-group micro ${ready ? "" : "loading"}`}>
                      {ready ? (active?.name ?? "Pick a client") : " "}
                    </div>
                  )}
                  {i >= 2 && !active ? (
                    <span className="cc-nav" aria-disabled="true">
                      <Icon size={18} />
                      {name}
                    </span>
                  ) : (
                    <NavLink to={paths[i]} end={i === 1} className="cc-nav">
                      <Icon size={18} />
                      {name}
                      {i === 3 &&
                        live.sessions.some(
                          s =>
                            s.clientId === active?.id && s.state === "running",
                        ) && (
                          <span
                            className="cc-nav-live"
                            role="img"
                            aria-label="Call running"
                          />
                        )}
                      {i === 4 &&
                        suggestions.filter(
                          s =>
                            s.clientId === active?.id &&
                            ["proposed", "agreed", "started"].includes(
                              s.status,
                            ),
                        ).length > 0 && (
                          <span className="cc-board-count">
                            {
                              suggestions.filter(
                                s =>
                                  s.clientId === active?.id &&
                                  ["proposed", "agreed", "started"].includes(
                                    s.status,
                                  ),
                              ).length
                            }
                          </span>
                        )}
                    </NavLink>
                  )}
                </div>
              );
            })}
          </nav>
          <div className="cc-sidebar-bottom">
            <SaveStatus saving={saving} />
            <p className="disclaimer">
              Concept, built with Viktor. Not an official Viktor product.
            </p>
            {!sharing && (
              <Button variant="ghost" onClick={() => setConfirm(true)}>
                Reset demo
              </Button>
            )}
            <div className="cc-account">
              <Button
                variant="ghost"
                aria-label="Keyboard shortcuts"
                onClick={() => setShortcuts(true)}
              >
                <Keyboard size={16} />
                <span>Shortcuts</span>
              </Button>
              <Button variant="ghost" onClick={() => void signOut()}>
                Sign out
              </Button>
              <ClientViewSwitch on={sharing} />
            </div>
          </div>
        </aside>
        <div className="cc-workspace">
          <header className="cc-topbar">
            <h1>{title}</h1>
            {callRunning && index !== 3 && (
              <NavLink to={paths[3]} className="cc-live-pill">
                <span className="live-dot" aria-hidden="true" />
                Call running · {mmss(callRunning.callTimeSec)}
              </NavLink>
            )}
            {index >= 2 && ready && active && (
              <div className="cc-switcher">
                {active.isDemo && (
                  <span className="cc-demo-tag">Demo client, made up</span>
                )}
                {sharing ? (
                  <strong>{active.name}</strong>
                ) : (
                  <Menu
                    label={
                      <>
                        <strong>{active.name}</strong>
                        <StageChipLabel id={active.stageId} />
                      </>
                    }
                  >
                    {clients.map(c => (
                      <MenuItem
                        key={c.id}
                        onSelect={() => {
                          setActiveId(c.id);
                          navigate(`/clients/${c.id}/${routeSlugs[index]}`);
                        }}
                      >
                        <span>{c.name}</span>
                        {c.isDemo && <span className="small muted">Demo</span>}
                        <StageChipLabel id={c.stageId} />
                      </MenuItem>
                    ))}
                    <MenuItem onSelect={() => navigate("/clients")}>
                      All clients
                      <ChevronRight size={16} />
                    </MenuItem>
                  </Menu>
                )}
              </div>
            )}
            {index === 0 && <CopyLibraryLink />}
            {index === 1 && (
              <div className="new-client-action">
                <NewClientButton />
              </div>
            )}
            {index === 4 && <BoardActions />}
          </header>
          <main className="cc-content">
            {(import.meta.env.DEV || getViktorSpaceIsPreviewDeployment()) &&
              seedProblems.length > 0 && (
                <div className="cc-banner" role="alert">
                  <strong>Seed data needs attention</strong>
                  {seedProblems.map(p => (
                    <p key={p}>{p}</p>
                  ))}
                </div>
              )}
            {ready && sharing && internalOnly(location.pathname) ? (
              <div className="cc-card cc-empty">
                <h2>Hidden while you share your screen</h2>
                <p>
                  This page is only for you. Turn client view off to see it.
                </p>
                <Button variant="primary" onClick={() => setClientView(false)}>
                  Turn client view off
                </Button>
              </div>
            ) : ready ? (
              <ScreenBoundary key={location.pathname}>
                <Outlet />
              </ScreenBoundary>
            ) : (
              <ScreenLoading index={index} />
            )}
          </main>
        </div>
      </div>
      <Overlay
        open={confirm}
        onOpenChange={setConfirm}
        title="Reset demo"
        description="Reset all data to the demo seed? Your edits will be lost."
      >
        <div className="cc-row" style={{ justifyContent: "flex-end" }}>
          <Button onClick={() => setConfirm(false)}>Cancel</Button>
          <Button
            variant="danger"
            onClick={() => {
              reset();
              setConfirm(false);
              navigate("/clients/northbeam/live");
            }}
          >
            Reset
          </Button>
        </div>
      </Overlay>
      <Overlay
        open={shortcuts}
        onOpenChange={setShortcuts}
        title="Keyboard shortcuts"
      >
        <div className="cc-stack">
          {routeNames.map((name, i) => (
            <div className="cc-row between" key={name}>
              <span>{name}</span>
              <kbd>g {["l", "c", "i", "v", "w", "p"][i]}</kbd>
            </div>
          ))}
          <div className="cc-row between">
            <span>Show shortcuts</span>
            <kbd>?</kbd>
          </div>
          <p className="small muted">
            Shortcuts stay out of your way while you type.
          </p>
        </div>
      </Overlay>
    </>
  );
}
function StageChipLabel({ id }: { id: number | null }) {
  return id ? (
    <span
      className="cc-stage confirmed small"
      style={{
        background: STAGE_COLORS[id]?.bg,
        borderColor: STAGE_COLORS[id]?.bg,
        color: STAGE_COLORS[id]?.ink,
      }}
    >
      <span>{id}</span>
      {stages.find(s => s.id === id)?.name}
      <Check size={12} />
    </span>
  ) : (
    <span className="small muted">Stage not set</span>
  );
}
export function Placeholder({ screen }: { screen: string }) {
  const { clients } = useWorkspace();
  const navigate = useNavigate();
  const copy: Record<string, [string, string]> = {
    Library: [
      "Start every call from proof.",
      "The use-case library arrives in M1.",
    ],
    Clients: [
      "Your clients, ready for a conversation.",
      "Client management arrives in M2.",
    ],
    Intake: [
      "Know the client before the call.",
      "The client profile and guided intake arrive in M2.",
    ],
    "Live call": [
      "Listen first. Let the ideas come to you.",
      "The replay, transcript and live suggestions arrive in M4.",
    ],
    "Work board": [
      "Turn a conversation into the next step.",
      "Client-ready drafts and the work board arrive in M5.",
    ],
    "People map": [
      "Who gains, who decides, who needs convincing.",
      "Your private people map arrives in M6.",
    ],
  };
  const index = routeNames.indexOf(screen),
    Icon = icons[index] ?? LayoutDashboard;
  return (
    <div>
      <div className="cc-milestone small">
        <span />
        Foundation · M0
      </div>
      <Card className="cc-placeholder">
        <div className="cc-empty">
          <Icon size={32} />
          <h2>{copy[screen][0]}</h2>
          <p>{copy[screen][1]}</p>
          <Button
            onClick={() =>
              navigate(screen === "Library" ? "/clients" : "/library")
            }
          >
            {screen === "Library" ? "View clients" : "Open library"}
          </Button>
          {index >= 2 && clients[0]?.isDemo && (
            <span className="cc-demo-tag">Demo client, made up</span>
          )}
        </div>
      </Card>
      {screen === "Clients" && (
        <div className="cc-card" style={{ marginTop: 24 }}>
          <div className="cc-row between">
            <div className="cc-stack">
              <h3>{clients[0]?.name ?? "No clients yet"}</h3>
              {clients[0] && (
                <p className="small muted">
                  {clients[0].headcount} people · {clients[0].industry}
                </p>
              )}
            </div>
            {clients[0] && (
              <>
                <span className="cc-demo-tag">Demo client, made up</span>
                <StageChip id={8} name="Getting organised" state="confirmed" />
                <Button onClick={() => navigate("/clients/northbeam/live")}>
                  Open client
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
export function Home() {
  const { clients } = useWorkspace();
  const navigate = useNavigate();
  useEffect(() => {
    navigate(
      clients.some(c => c.id === "northbeam")
        ? "/clients/northbeam/live"
        : "/library",
      { replace: true },
    );
  }, [clients, navigate]);
  return null;
}

/** Shows "Saving…" only when a save takes longer than a moment, so routine
 *  autosaves (every 2 s during a call) never flicker. Lives in the sidebar,
 *  in a reserved line, so nothing else moves. */
function SaveStatus({ saving }: { saving: boolean }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!saving) {
      setSlow(false);
      return;
    }
    const id = setTimeout(() => setSlow(true), 1200);
    return () => clearTimeout(id);
  }, [saving]);
  return (
    <p
      role="status"
      className={`cc-save-state small muted ${slow ? "show" : ""}`}
    >
      {slow ? "Saving…" : ""}
    </p>
  );
}

/** Presentation mode (client view): a quiet icon, the same grey whether on or off. */
function ClientViewSwitch({ on }: { on: boolean }) {
  return (
    <button
      type="button"
      className="client-view-switch"
      role="switch"
      aria-checked={on}
      aria-label="Presentation mode"
      title="Presentation mode"
      onClick={() => setClientView(!on)}
    >
      {on ? <MonitorOff size={15} /> : <MonitorUp size={15} />}
    </button>
  );
}

const mmss = (sec: number) =>
  `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
