import { Copy, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { Button, ComboBox } from "./kit";
import {
  CompactStages,
  LibraryEmpty,
  TeamFilters,
  UseCaseCard,
  UseCaseDrawer,
} from "./LibraryKit";
import { filterUseCases } from "./libraryModel";
import { useCases, vocab } from "./seed";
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
export function Library() {
  const { clients, pin, activeId } = useWorkspace();
  const client = clients.find(c => c.id === activeId) ?? clients[0];
  const [stage, setStage] = useState<number | null>(client?.stageId ?? null),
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
        <div className="cc-filter-row cc-search-row cc-primary-filters">
          <CompactStages value={stage} onChange={setStage} />
          <ComboBox
            id="library-tools"
            options={vocab.tools.map(t => t.label)}
            value={tools.map(
              id => vocab.tools.find(t => t.id === id)?.label ?? id,
            )}
            onChange={labels =>
              setTools(
                vocab.tools
                  .filter(t => labels.includes(t.label))
                  .map(t => t.id),
              )
            }
          />
          <label className="cc-search">
            <Search size={18} />
            <input
              className="cc-input"
              ref={search}
              aria-label="Search use cases"
              placeholder="Search use cases"
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
          </label>
          <span className="small muted cc-result-count" role="status">
            {results.length} of {useCases.length}
          </span>
        </div>
        <div className="cc-filter-row cc-team-lane">
          <TeamFilters value={teams} onChange={setTeams} />
          <Button variant="ghost" onClick={clear}>
            Clear filters
          </Button>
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
