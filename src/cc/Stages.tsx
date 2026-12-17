import { useState } from "react";
import { Link } from "react-router";
import { Card } from "./kit";
import { STAGE_COLORS, STAGE_PHASES, stages, useCases } from "./seed";
import {
  isCustomised,
  resetStageSignals,
  setStagePhrases,
  useStageSignals,
} from "./stageSignalStore";
import "./stages.css";

/**
 * The ten company stages, explained once, outside any client. Intake and the Live call only show
 * which stage a client is at; this page says what each stage means and how the app recognises it.
 * The phrases the app listens for are editable: they are what the call uses to pick a stage.
 */
export function Stages() {
  const signals = useStageSignals();
  return (
    <div className="stages-page">
      <p className="stages-intro">
        Each client sits at one of ten stages. The stage sets which questions to
        open with, what usually blocks them, and how to talk about Viktor. On a
        call the app picks the stage from headcount, or from two phrases that
        point to the same stage. Edit the phrases as you learn what clients
        really say.
        {isCustomised() && (
          <button
            type="button"
            className="link-button"
            onClick={resetStageSignals}
          >
            Reset phrases to default
          </button>
        )}
      </p>
      {STAGE_PHASES.map(phase => (
        <section key={phase.name} className="stage-phase">
          <header>
            <h2>{phase.name}</h2>
            <p className="small muted">{phase.about}</p>
          </header>
          <div className="stage-cards">
            {phase.ids.map(id => {
              const s = stages.find(x => x.id === id);
              if (!s) return null;
              const color = STAGE_COLORS[id];
              const fits = useCases.filter(u =>
                (u.stages as number[]).includes(id),
              ).length;
              return (
                <Card key={id} className="stage-card">
                  <div
                    className="stage-card-head"
                    style={{ background: color.bg, color: color.ink }}
                  >
                    <span className="stage-num">{id}</span>
                    <div>
                      <h3>{s.name}</h3>
                      <span className="small">{s.size}</span>
                    </div>
                  </div>
                  <dl>
                    <dt>Usually stuck on</dt>
                    <dd>{s.blockers}</dd>
                    <dt>Needs most</dt>
                    <dd>{s.needs}</dd>
                    <dt>How to pitch Viktor</dt>
                    <dd>{s.valueFraming}</dd>
                    <dt>Open with</dt>
                    <dd>
                      <ul>
                        {s.openingQuestions.map(q => (
                          <li key={q}>{q}</li>
                        ))}
                      </ul>
                    </dd>
                    <dt>The app listens for</dt>
                    <dd>
                      <SignalEditor
                        stageId={id}
                        size={
                          s.headcountMin !== null ? s.size.toLowerCase() : null
                        }
                        phrases={
                          signals.find(x => x.stageId === id)?.phrases ?? []
                        }
                      />
                    </dd>
                  </dl>
                  <Link className="small stage-fit" to={`/library?stage=${id}`}>
                    {fits} use cases fit this stage →
                  </Link>
                </Card>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

/** The phrases for one stage: remove with ×, add with Enter. */
function SignalEditor({
  stageId,
  size,
  phrases,
}: {
  stageId: number;
  size: string | null;
  phrases: string[];
}) {
  const [text, setText] = useState("");
  const add = () => {
    const phrase = text.trim().toLowerCase();
    if (phrase && !phrases.includes(phrase))
      setStagePhrases(stageId, [...phrases, phrase]);
    setText("");
  };
  return (
    <div className="stage-signals">
      {size && <span>{size}</span>}
      {phrases.map(p => (
        <span key={p}>
          “{p}”
          <button
            type="button"
            aria-label={`Stop listening for ${p}`}
            onClick={() =>
              setStagePhrases(
                stageId,
                phrases.filter(x => x !== p),
              )
            }
          >
            ×
          </button>
        </span>
      ))}
      <input
        value={text}
        placeholder="Add a phrase"
        aria-label={`Add a phrase for stage ${stageId}`}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => {
          if (e.key === "Enter") add();
        }}
        onBlur={add}
      />
    </div>
  );
}
