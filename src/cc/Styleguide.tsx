import {
  Check,
  CircleAlert,
  Copy,
  ExternalLink,
  Pin,
  Play,
  X,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import {
  Avatar,
  Button,
  Card,
  Chip,
  ComboBox,
  DraftBlock,
  IconButton,
  Menu,
  MenuItem,
  Overlay,
  ProofBadge,
  ScoreDots,
  Segmented,
  Skeleton,
  StageChip,
  Tip,
} from "./kit";
import { LibrarySpecimens } from "./LibrarySpecimens";
import { stages } from "./seed";

function Section({
  number,
  title,
  children,
}: {
  number: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="cc-guide-section">
      <header>
        <span className="micro">{number}</span>
        <h2>{title}</h2>
      </header>
      {children}
    </section>
  );
}
export function Styleguide() {
  const [modal, setModal] = useState(false),
    [drawer, setDrawer] = useState(false),
    [confirm, setConfirm] = useState(false),
    [selected, setSelected] = useState(true),
    [speed, setSpeed] = useState("4x");
  const [stage, setStage] = useState(8);
  return (
    <div className="cc-guide">
      <LibrarySpecimens />
      <div className="cc-guide-intro">
        <span className="micro muted">Foundation / component system</span>
        <h1>Built for the conversation.</h1>
        <p className="muted">
          Call Companion's tokens, controls and states. A quiet foundation for
          proof-led calls.
        </p>
      </div>
      <Section number="01" title="Type & surfaces">
        <div className="cc-grid">
          <Card className="cc-stack">
            <h1>Listen first.</h1>
            <h2>Start from proof.</h2>
            <h3>A useful idea, at the right time.</h3>
            <p>Figtree body · 15 / 22. Warm, clear and confident.</p>
            <p className="small muted">
              Small · 13 / 18. Context, not distraction.
            </p>
            <span className="micro muted">Micro · 12 / 16</span>
            <time className="cc-mono">05:16 · Roboto Mono</time>
          </Card>
          <Card className="cc-stack">
            <div className="cc-row">
              <span className="cc-swatch canvas" />
              Canvas <code>--c-bg</code>
            </div>
            <div className="cc-row">
              <span className="cc-swatch ink" />
              Ink <code>--c-ink</code>
            </div>
            <div className="cc-row">
              <span className="cc-swatch accent" />
              Accent <code>--c-accent</code>
            </div>
            <div className="cc-row">
              <span className="cc-swatch peach" />
              Peach <code>--c-peach</code>
            </div>
            <p className="small muted">
              Flat cards. Hairline borders. Floating surfaces alone have a
              shadow.
            </p>
          </Card>
        </div>
      </Section>
      <Section number="02" title="Buttons">
        <Card className="cc-stack">
          {["primary", "secondary", "ghost", "cta"].map(variant => (
            <div className="cc-state-row" key={variant}>
              <span className="cc-state-label small">{variant}</span>
              {["Default", "Hover", "Focus", "Pressed"].map((state, i) => (
                <Button
                  key={state}
                  variant={variant}
                  className={["", "is-hover", "is-focus", "is-pressed"][i]}
                  onClick={() => toast(`${state} button`)}
                >
                  {variant === "cta" && <Play size={16} />} {state}
                </Button>
              ))}
              <Button variant={variant} disabled>
                Disabled
              </Button>
              <Button variant={variant} loading>
                Loading
              </Button>
            </div>
          ))}
          <div className="cc-row">
            <span className="cc-state-label small">Icon</span>
            <IconButton label="Copy (c)" onClick={() => toast("Copied")}>
              <Copy size={18} />
            </IconButton>
            <IconButton label="Pin" disabled>
              <Pin size={18} />
            </IconButton>
            <Button className="sm">Small</Button>
            <Button onClick={() => setConfirm(true)}>
              Danger in confirm dialog
            </Button>
          </div>
        </Card>
      </Section>
      <Section number="03" title="Chips, stages & proof">
        <Card className="cc-stack">
          <div className="cc-row">
            <Chip onClick={() => setSelected(!selected)} selected={selected}>
              Sales
            </Chip>
            <Chip onClick={() => setSelected(!selected)}>Operations</Chip>
            <Chip selected remove={() => toast("Chip removed")}>
              HubSpot
            </Chip>
            <Chip disabled onClick={() => {}}>
              Disabled
            </Chip>
          </div>
          <div className="cc-row">
            {["default", "suggested", "selected", "confirmed", "passed"].map(
              state => (
                <div className="cc-stack" key={state}>
                  <span className="micro muted">{state}</span>
                  <StageChip id={8} name="Getting organised" state={state} />
                </div>
              ),
            )}
          </div>
          <div className="cc-row">
            {stages.map(s => (
              <StageChip
                key={s.id}
                id={s.id}
                name={s.name}
                compact
                state={stage === s.id ? "selected" : "default"}
                onClick={() => setStage(s.id)}
              />
            ))}
          </div>
          <div className="cc-row">
            <ProofBadge type="customer-story" />
            <ProofBadge type="viktor-page" />
            <ProofBadge type="consultant-idea" />
            <span className="cc-demo-tag">Demo client, made up</span>
          </div>
        </Card>
      </Section>
      <Section number="04" title="Inputs & selection">
        <div className="cc-grid">
          <Card className="cc-stack">
            <div className="cc-field">
              <label htmlFor="name-default">Client name</label>
              <input
                id="name-default"
                className="cc-input"
                placeholder="Company name"
              />
              <p className="small muted">Use made-up client data only.</p>
            </div>
            <div className="cc-field">
              <label htmlFor="name-error">Error state</label>
              <input
                id="name-error"
                aria-invalid="true"
                aria-describedby="name-error-help"
                className="cc-input"
                defaultValue=""
              />
              <p id="name-error-help" className="cc-error">
                <CircleAlert size={16} aria-hidden="true" />
                Enter a client name.
              </p>
            </div>
            <div className="cc-field">
              <label htmlFor="name-disabled">Disabled</label>
              <input
                id="name-disabled"
                className="cc-input"
                value="Northbeam Furniture"
                disabled
              />
            </div>
          </Card>
          <Card className="cc-stack">
            <ComboBox
              options={[
                "Slack",
                "Google Workspace",
                "HubSpot",
                "Shopify",
                "Xero",
              ]}
            />
            <div className="cc-stack">
              <span className="small">Replay speed · use arrow keys</span>
              <Segmented
                options={["1x", "2x", "4x"]}
                value={speed}
                onChange={setSpeed}
              />
            </div>
            <div className="cc-row">
              <Menu label="Open menu">
                <MenuItem onSelect={() => toast("Open selected")}>
                  Open
                </MenuItem>
                <MenuItem onSelect={() => toast("Copy selected")}>
                  Copy link
                </MenuItem>
              </Menu>
              <Tip label="Proof is one click away.">
                <Button>Hover for tooltip</Button>
              </Tip>
            </div>
          </Card>
        </div>
      </Section>
      <Section number="05" title="Cards & evidence">
        <div className="cc-grid">
          <button
            type="button"
            className="cc-card cc-use-card"
            onClick={() => setDrawer(true)}
          >
            <div className="cc-row between">
              <Chip>Sales</Chip>
              <ProofBadge type="customer-story" />
            </div>
            <h3>Live revenue board</h3>
            <p className="muted">
              A shared view of revenue, ready before the weekly meeting.
            </p>
            <p className="small muted">
              Component sample · content comes from the seed library in M1.
            </p>
            <div className="cc-row between">
              <Chip>HubSpot</Chip>
              <span className="micro muted">Stages 5 to 10</span>
            </div>
          </button>
          <Card className="cc-suggestion">
            <div className="cc-row between">
              <h3>Live revenue board</h3>
              <ScoreDots score={14} />
            </div>
            <div className="cc-row">
              <Chip>Sales</Chip>
              <span className="small muted">Pinned</span>
            </div>
            <blockquote>
              “Every Monday we pull the numbers by hand.”
              <p className="small muted">Illustrative component text</p>
            </blockquote>
            <div className="cc-row between">
              <ProofBadge type="viktor-page" />
              <div className="cc-row">
                <IconButton label="Unpin">
                  <Pin size={18} />
                </IconButton>
                <IconButton label="Dismiss">
                  <X size={18} />
                </IconButton>
                <IconButton
                  label="Open use case"
                  onClick={() => setDrawer(true)}
                >
                  <ExternalLink size={18} />
                </IconButton>
              </div>
            </div>
          </Card>
        </div>
        <Card>
          <div className="cc-row">
            {[2, 5, 8, 11, 14].map(score => (
              <div className="cc-stack" key={score}>
                <ScoreDots score={score} />
                <span className="small muted">
                  {score < 7
                    ? "Early"
                    : score < 10
                      ? "Fair"
                      : score < 13
                        ? "Good"
                        : "Strong"}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </Section>
      <Section number="06" title="Avatars & transcript">
        <Card className="cc-stack">
          <div className="cc-row">
            {["champion", "neutral", "sceptic", "unknown"].map((stance, i) => (
              <div className="cc-stack" key={stance}>
                <div className="cc-row">
                  <Avatar
                    name={["Anna", "Tomasz", "Piotr", "Marta"][i]}
                    tint={i + 1}
                    stance={stance}
                  />
                  <Avatar
                    name={["Anna", "Tomasz", "Piotr", "Marta"][i]}
                    tint={i + 1}
                    stance={stance}
                    large
                  />
                </div>
                <span className="small muted">{stance}</span>
              </div>
            ))}
            <Avatar name="Kasia" tint={5} />
            <Avatar name="Bartek" tint={6} />
          </div>
          <div className="cc-transcript">
            <Avatar name="Wiktor" />
            <div>
              <strong>Wiktor</strong>
              <time>00:00</time>
              <p>Where does your team lose the most time?</p>
            </div>
          </div>
        </Card>
      </Section>
      <Section number="07" title="Drafts & chat">
        <div className="cc-grid">
          <Card>
            <DraftBlock />
          </Card>
          <Card className="cc-stack">
            <div className="cc-chat">How many people work there today?</div>
            <div className="cc-chat answer">About 60 people.</div>
            <div className="cc-row">
              <Chip onClick={() => toast("Quick reply selected")}>
                50 to 99
              </Chip>
              <Chip onClick={() => toast("Quick reply selected")}>
                100 to 249
              </Chip>
            </div>
          </Card>
        </div>
      </Section>
      <Section number="08" title="Table & board">
        <Card>
          <div
            className="cc-table-wrap"
            role="region"
            // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users must be able to scroll the table region.
            tabIndex={0}
            aria-label="Sample clients table"
          >
            <table className="cc-table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Stage</th>
                  <th>Headcount</th>
                  <th>Last call</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Northbeam Furniture</td>
                  <td>
                    <StageChip
                      id={8}
                      name="Getting organised"
                      state="confirmed"
                    />
                  </td>
                  <td>60</td>
                  <td className="muted">No calls yet</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
        <div className="cc-grid">
          <div className="cc-kanban">
            <div className="cc-row between">
              <h3>Proposed</h3>
              <Chip>1</Chip>
            </div>
            <Card className="cc-stack">
              <h3>Live revenue board</h3>
              <p className="small muted">Work card · collapsed</p>
              <Button onClick={() => setDrawer(true)}>Show drafts</Button>
            </Card>
          </div>
          <div className="cc-kanban drop">
            <h3>Agreed</h3>
            <p className="small muted">Drop target state</p>
          </div>
        </div>
      </Section>
      <Section number="09" title="Stage surfaces & people">
        <Card className="cc-panel cc-stack">
          <div className="cc-row">
            <span className="cc-stage-number">8</span>
            <h2>Getting organised</h2>
            <span className="small muted">{stages[7].size}</span>
          </div>
          <div className="cc-grid">
            <div>
              <p className="micro muted">What usually blocks them</p>
              <p>{stages[7].blockers}</p>
            </div>
            <div>
              <p className="micro muted">What they need most</p>
              <p>{stages[7].needs}</p>
            </div>
          </div>
          <p>{stages[7].valueFraming}</p>
          <p className="micro muted">Open with</p>
          {stages[7].openingQuestions.map(q => (
            <div className="cc-row between" key={q}>
              <p>{q}</p>
              <IconButton
                label="Copy opening question"
                onClick={() =>
                  void navigator.clipboard
                    .writeText(q)
                    .then(() => toast("Copied"))
                }
              >
                <Copy size={18} />
              </IconButton>
            </div>
          ))}
        </Card>
        <div className="cc-inset small">
          <Check size={16} /> Stage 8 fits. A confirmation banner stays quiet.
        </div>
        <div className="cc-inset cc-peach cc-row between">
          <span className="small">Sounds like stage 9. Switch?</span>
          <div className="cc-row">
            <Button className="sm">Switch</Button>
            <Button variant="ghost" className="sm">
              Keep 8
            </Button>
          </div>
        </div>
        <div className="cc-grid">
          <div className="cc-kanban">
            <p className="micro muted">Decision makers</p>
            <button
              className="cc-person"
              type="button"
              aria-label="Anna, champion"
            >
              <Avatar name="Anna" stance="champion" large />
              <strong className="small">Anna</strong>
              <span className="micro muted">COO</span>
            </button>
          </div>
          <Card className="cc-panel cc-stack">
            <h2>Anna</h2>
            <p className="small muted">Person panel · Operations</p>
            <Segmented
              options={["Champion", "Neutral", "Sceptic", "Unknown"]}
              value="Champion"
              onChange={() => toast("Sample stance selected")}
            />
            <div className="cc-field">
              <label htmlFor="gains">What they gain</label>
              <textarea
                id="gains"
                className="cc-input cc-textarea"
                placeholder="A calmer Monday morning."
              />
            </div>
          </Card>
        </div>
      </Section>
      <Section number="10" title="Loading, empty & error">
        <div className="cc-grid">
          <Skeleton />
          <Card className="cc-empty">
            <h3>No use cases match these filters</h3>
            <p>Try a different team or tool.</p>
            <Button variant="ghost" onClick={() => toast("Filters cleared")}>
              Clear filters
            </Button>
          </Card>
        </div>
        <div className="cc-banner" role="status">
          <strong>Couldn't save. Retrying…</strong>
          <p className="small">
            Your changes stay in memory while we reconnect.
          </p>
        </div>
      </Section>
      <Section number="11" title="Toasts & floating surfaces">
        <Card className="cc-stack">
          <div className="cc-row">
            <div className="cc-toast-sample">Copied</div>
            <div className="cc-toast-sample">
              Suggestion dismissed{" "}
              <button type="button" onClick={() => toast("Restored")}>
                Undo
              </button>
            </div>
          </div>
          <div className="cc-row">
            <Button onClick={() => toast("Copied", { duration: 3000 })}>
              Show toast
            </Button>
            <Button
              onClick={() =>
                toast("Suggestion dismissed", {
                  duration: 5000,
                  action: { label: "Undo", onClick: () => toast("Restored") },
                })
              }
            >
              Show Undo toast
            </Button>
            <Button onClick={() => setDrawer(true)}>Open drawer</Button>
            <Button onClick={() => setModal(true)}>Open modal</Button>
            <Button onClick={() => setConfirm(true)}>
              Open confirm dialog
            </Button>
          </div>
        </Card>
      </Section>
      <Overlay
        open={drawer}
        onOpenChange={setDrawer}
        drawer
        title="Use-case drawer"
      >
        <ProofBadge type="consultant-idea" />
        <p>No public proof yet. A consultant idea to test with the client.</p>
        <DraftBlock />
        <Button
          variant="primary"
          onClick={() => {
            toast("Styleguide sample only");
            setDrawer(false);
          }}
        >
          Close sample
        </Button>
      </Overlay>
      <Overlay
        open={modal}
        onOpenChange={setModal}
        title="New client"
        description="A modal sample. Use made-up data only."
      >
        <div className="cc-field">
          <label htmlFor="modal-name">Name</label>
          <input
            id="modal-name"
            className="cc-input"
            placeholder="Company name"
          />
        </div>
        <div className="cc-row">
          <Button onClick={() => setModal(false)}>Cancel</Button>
          <Button variant="primary" onClick={() => setModal(false)}>
            Create
          </Button>
        </div>
      </Overlay>
      <Overlay
        open={confirm}
        onOpenChange={setConfirm}
        title="Reset demo"
        description="Reset all data to the demo seed? Your edits will be lost."
      >
        <div className="cc-row">
          <Button onClick={() => setConfirm(false)}>Cancel</Button>
          <Button
            variant="danger"
            onClick={() => {
              setConfirm(false);
              toast("Styleguide sample only");
            }}
          >
            Reset
          </Button>
        </div>
      </Overlay>
    </div>
  );
}
