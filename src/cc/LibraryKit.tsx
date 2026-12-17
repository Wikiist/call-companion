import { Check, ExternalLink, SearchX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  Button,
  Chip,
  DraftBlock,
  Menu,
  MenuItem,
  Overlay,
  ProofBadge,
  Skeleton,
  StageChip,
  Tip,
} from "./kit";
import {
  categoryApps,
  howItRuns,
  integrationClaim,
  stages,
  type useCases,
  vocab,
} from "./seed";
export type UseCase = (typeof useCases)[number];
export const term = (group: "teams" | "tools", id: string) =>
  vocab[group].find(t => t.id === id)?.label ?? id;
export function stageRanges(ids: number[]) {
  const groups: string[] = [];
  const sorted = [...ids].sort((a, b) => a - b);
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i];
    let end = start;
    while (sorted[i + 1] === end + 1) end = sorted[++i];
    groups.push(start === end ? `${start}` : `${start} to ${end}`);
  }
  return `Stages ${groups.join(", ")}`;
}
export function CompactStages({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (id: number | null) => void;
}) {
  return (
    <div
      className="cc-compact-stages"
      role="group"
      aria-label="Filter by stage"
    >
      <Chip selected={value === null} onClick={() => onChange(null)}>
        All stages
      </Chip>
      {stages.map(s => (
        <StageChip
          key={s.id}
          id={s.id}
          name={s.name}
          compact
          state={value === s.id ? "selected" : "default"}
          onClick={() => onChange(s.id)}
        />
      ))}
    </div>
  );
}
function Terms({
  group,
  ids,
  max,
}: {
  group: "teams" | "tools";
  ids: string[];
  max: number;
}) {
  return (
    <div className="cc-term-list">
      {ids.slice(0, max).map(id => (
        <Chip key={id}>{term(group, id)}</Chip>
      ))}
      {ids.length > max && (
        <Tip
          label={ids
            .slice(max)
            .map(id => term(group, id))
            .join(", ")}
        >
          <span className="cc-chip">+{ids.length - max}</span>
        </Tip>
      )}
    </div>
  );
}
export function UseCaseCard({
  item,
  onOpen,
}: {
  item: UseCase;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className="cc-use-case"
      onClick={onOpen}
      aria-label={`Open ${item.title}`}
    >
      <div className="cc-case-top">
        <ProofBadge type={item.proof.type} />
        <span className="small muted">{stageRanges(item.stages)}</span>
      </div>
      <h3 title={item.title}>{item.title}</h3>
      <p className="cc-case-summary muted" title={item.summary}>
        {item.summary}
      </p>
      {item.proof.stat && item.proof.type !== "consultant-idea" && (
        <div className="cc-case-proof">
          <strong>{item.proof.stat}</strong>
          {item.proof.customer && (
            <span className="small muted">{item.proof.customer}</span>
          )}
        </div>
      )}
      <p className="cc-case-teams small muted">
        {item.teams.map(t => term("teams", t)).join(" · ")}
      </p>
    </button>
  );
}
export function LibraryLoading() {
  return (
    <div
      className="cc-library-grid"
      role="status"
      aria-label="Loading use cases"
    >
      {[1, 2, 3, 4, 5, 6].map(i => (
        <Skeleton key={i} />
      ))}
    </div>
  );
}
export function LibraryEmpty({ clear }: { clear: () => void }) {
  return (
    <div className="cc-library-empty">
      <SearchX size={32} />
      <h2>No use cases match these filters</h2>
      <p className="muted">
        Try another search or start again with all use cases.
      </p>
      <Button variant="ghost" onClick={clear}>
        Clear filters
      </Button>
    </div>
  );
}
export function LibraryError({ retry }: { retry: () => void }) {
  return (
    <div className="cc-library-empty" role="alert">
      <SearchX size={32} />
      <h2>Couldn't load the library</h2>
      <p className="muted">Your library is still here. Try loading it again.</p>
      <Button onClick={retry}>Try again</Button>
    </div>
  );
}
export function UseCaseContent({ item }: { item: UseCase }) {
  const idea = item.proof.type === "consultant-idea";
  return (
    <div className="cc-case-content">
      <ProofBadge type={item.proof.type} />
      <section>
        <h3 className="micro muted">What Viktor does</h3>
        <p>{item.summary}</p>
      </section>
      <section>
        <h3 className="micro muted">How Viktor runs it</h3>
        <ul className="cc-runs">
          {howItRuns(item).map(t => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        {!!(item as { categories?: string[] }).categories?.length && (
          <p className="small muted">
            Works with the tools named below, and with any of{" "}
            {(item as { categories?: string[] }).categories
              ?.map(c => categoryApps(c))
              .filter(c => c.count)
              .map(c => `${c.count} ${c.label}`)
              .join(", ")}{" "}
            apps in{" "}
            <a
              href={integrationClaim.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Viktor's directory
            </a>
            .
          </p>
        )}
      </section>
      <section>
        <h3 className="micro muted">Proof</h3>
        {idea ? (
          <p>No public proof yet. A consultant idea to test with the client.</p>
        ) : (
          <>
            {item.proof.stat && (
              <blockquote>
                <h3>{item.proof.stat}</h3>
              </blockquote>
            )}
            {item.proof.customer && (
              <p className="small muted">{item.proof.customer}</p>
            )}
            {item.proof.url && (
              <a
                className="cc-source"
                href={item.proof.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Read on viktor.com <ExternalLink size={16} />
              </a>
            )}
          </>
        )}
      </section>
      <section>
        <h3 className="micro muted">Fits</h3>
        <Terms group="teams" ids={item.teams} max={99} />
        <Terms group="tools" ids={item.tools} max={99} />
        <div className="cc-term-list">
          {item.stages.map(id => (
            <span key={id} className="cc-stage">
              <span>{id}</span>
              {stages.find(s => s.id === id)?.name}
            </span>
          ))}
        </div>
      </section>
      <section>
        <h3 className="micro muted">First step</h3>
        <p>{item.firstStep}</p>
      </section>
      <section>
        <h3 className="micro muted">Drafts</h3>
        <DraftBlock label="Prompt for Viktor" text={item.drafts.viktorPrompt} />
        <DraftBlock
          label="Skill outline"
          text={
            item.drafts.skillOutline ??
            `Skill: {{useCase.id}}
- What Viktor does: {{useCase.summary}}
- Tools: {{client.tools}}
- First step: {{useCase.firstStep}}
- Approval: a person at {{client.name}} approves anything sent outside the company
- Output: a post in the {{team}} channel in Slack`
          }
        />
        <DraftBlock
          label="Slack intro"
          text={
            item.drafts.slackIntro ??
            "Hi {{owner.firstName}}, we're starting with Viktor on one thing for {{team}}: {{useCase.title}}. {{useCase.summary}} First step: {{useCase.firstStep}} Reply here with any questions."
          }
        />
      </section>
    </div>
  );
}
export function UseCaseDrawer({
  item,
  close,
  clientName,
  onPin,
}: {
  item: UseCase | undefined;
  close: () => void;
  clientName?: string;
  onPin?: () => void;
}) {
  return (
    <Overlay
      drawer
      open={!!item}
      onOpenChange={open => {
        if (!open) close();
      }}
      title={item?.title ?? "Use case"}
    >
      {item && (
        <>
          <UseCaseContent item={item} />
          {clientName && (
            <footer className="cc-case-footer">
              <Button variant="primary" onClick={onPin}>
                Pin for {clientName}
              </Button>
            </footer>
          )}
        </>
      )}
    </Overlay>
  );
}

export function TeamFilters({
  value,
  onChange,
}: {
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [limit, setLimit] = useState(7);
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setLimit(element.getBoundingClientRect().width < 1000 ? 7 : 10),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter(v => v !== id) : [...value, id]);
  const visible = vocab.teams.slice(0, limit),
    more = vocab.teams.slice(limit);
  return (
    <div
      ref={root}
      className="cc-team-filter-compact"
      role="group"
      aria-label="Filter by team"
    >
      {visible.map(t => (
        <Chip
          key={t.id}
          selected={value.includes(t.id)}
          onClick={() => toggle(t.id)}
        >
          {t.label}
        </Chip>
      ))}
      {!!more.length && (
        <Menu
          label={`+${more.length} more${more.some(t => value.includes(t.id)) ? " · filtered" : ""}`}
        >
          {more.map(t => (
            <MenuItem key={t.id} onSelect={() => toggle(t.id)}>
              {t.label}
              {value.includes(t.id) && <Check size={16} />}
            </MenuItem>
          ))}
        </Menu>
      )}
    </div>
  );
}
