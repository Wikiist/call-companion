import { Copy, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { toast } from "sonner";
import { Button, FilterMenu } from "./kit";
import { LibraryEmpty, term, UseCaseCard, UseCaseDrawer } from "./LibraryKit";
import { filterUseCases } from "./libraryModel";
import { menuTools, stages, useCases, vocab } from "./seed";
import { useWorkspace } from "./store";
export function CopyLibraryLink() {
  return (
    <Button
      className="cc-library-copy"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(`${location.origin}/library`);
          toast("Copied");
        } catch {
          toast("Couldn't copy. Try again.");
        }
      }}
    >
      <Copy size={16} />
      Copy library link
    </Button>
  );
}
const toggle = (list: string[], id: string) =>
  list.includes(id) ? list.filter(x => x !== id) : [...list, id];
const stageLabel = (id: number | null) => {
  const s = stages.find(x => x.id === id);
  return s ? `${s.id} · ${s.name}` : null;
};
const listLabel = (ids: string[], group: "teams" | "tools") =>
  ids.length === 0
    ? null
    : ids.length === 1
      ? term(group, ids[0])
      : `${term(group, ids[0])} +${ids.length - 1}`;
export function Library() {
  const { clients, pin, activeId } = useWorkspace();
  const client = clients.find(c => c.id === activeId) ?? clients[0];
  const [linkParams] = useSearchParams();
  const [stage, setStage] = useState<number | null>(
      Number(linkParams.get("stage")) || (client?.stageId ?? null),
    ),
    [teams, setTeams] = useState<string[]>([]),
    [tools, setTools] = useState<string[]>([]),
    [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { useCaseId } = useParams();
  const selected = useCases.find(c => c.id === useCaseId);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !(e.target as HTMLElement).closest(
          "input,textarea,select,[contenteditable=true]",
        ) &&
        !document.querySelector('[role="dialog"]')
      ) {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  const clear = () => {
    setStage(null);
    setTeams([]);
    setTools([]);
    setQuery("");
  };
  const results = filterUseCases({ stage, teams, tools, query });
  return (
    <div className="cc-library">
      <div className="cc-library-filters">
        <div className="cc-filter-row">
          <FilterMenu
            label="Stage"
            summary={stageLabel(stage)}
            options={[
              { id: "all", label: "All stages" },
              ...stages.map(s => ({
                id: String(s.id),
                label: `${s.id} · ${s.name}`,
                hint: s.size,
              })),
            ]}
            selected={[stage === null ? "all" : String(stage)]}
            onToggle={id => setStage(id === "all" ? null : Number(id))}
          />
          <FilterMenu
            label="Team"
            multiple
            summary={listLabel(teams, "teams")}
            options={vocab.teams.map(t => ({ id: t.id, label: t.label }))}
            selected={teams}
            onToggle={id => setTeams(toggle(teams, id))}
          />
          <FilterMenu
            label="Tools"
            multiple
            summary={listLabel(tools, "tools")}
            options={menuTools.map(t => ({ id: t.id, label: t.label }))}
            selected={tools}
            onToggle={id => setTools(toggle(tools, id))}
          />
          <label className="cc-search">
            <Search size={18} />
            <input
              className="cc-input"
              ref={search}
              aria-label="Search use cases"
              placeholder="Search"
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
          </label>
          <span className="small muted cc-result-count" role="status">
            {results.length} of {useCases.length}
          </span>
          {(stage !== null ||
            teams.length > 0 ||
            tools.length > 0 ||
            query) && (
            <Button variant="ghost" onClick={clear}>
              Clear
            </Button>
          )}
        </div>
      </div>
      {useCaseId && !selected && (
        <div className="cc-banner" role="alert">
          Use case not found. Pick a card below.
        </div>
      )}
      {results.length ? (
        <div className="cc-library-grid">
          {results.map(item => (
            <UseCaseCard
              key={item.id}
              item={item}
              onOpen={() => navigate(`/library/${item.id}`)}
            />
          ))}
        </div>
      ) : (
        <LibraryEmpty clear={clear} />
      )}
      <UseCaseDrawer
        item={selected}
        close={() => navigate("/library")}
        clientName={client?.name}
        onPin={() => selected && client && pin(client.id, selected.id)}
      />
    </div>
  );
}
