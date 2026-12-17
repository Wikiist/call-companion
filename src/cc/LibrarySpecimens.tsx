import { useState } from "react";
import { Button, Chip, ComboBox } from "./kit";
import {
  CompactStages,
  LibraryEmpty,
  LibraryError,
  LibraryLoading,
  UseCaseCard,
  UseCaseDrawer,
} from "./LibraryKit";
import { menuTools, useCases, vocab } from "./seed";
export function LibrarySpecimens() {
  const [stage, setStage] = useState<number | null>(8),
    [open, setOpen] = useState(false);
  return (
    <section className="cc-library-specimens" id="library-components">
      <h2>Library / M1 components</h2>
      <div className="cc-filter-row">
        <CompactStages value={stage} onChange={setStage} />
      </div>
      <div className="cc-filter-row cc-team-filter">
        {vocab.teams.map(t => (
          <Chip key={t.id}>{t.label}</Chip>
        ))}
      </div>
      <div className="cc-filter-row">
        <ComboBox
          id="specimen-library-tools"
          label="Library tools"
          options={menuTools.map(t => t.label)}
        />
        <input
          className="cc-input"
          aria-label="Library search specimen"
          placeholder="Search use cases"
        />
      </div>
      <div className="cc-library-grid">
        {[
          useCases[0],
          ...useCases.filter(c => c.proof.type === "consultant-idea"),
        ].map(item => (
          <UseCaseCard key={item.id} item={item} onOpen={() => setOpen(true)} />
        ))}
      </div>
      <Button onClick={() => setOpen(true)}>
        Open Library drawer specimen
      </Button>
      <LibraryLoading />
      <LibraryEmpty clear={() => setStage(null)} />
      <LibraryError retry={() => setStage(8)} />
      <UseCaseDrawer
        item={open ? useCases[0] : undefined}
        close={() => setOpen(false)}
        clientName="Northbeam Furniture"
        onPin={() => setOpen(false)}
      />
    </section>
  );
}
