import * as Dialog from "@radix-ui/react-dialog";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  LoaderCircle,
  X,
} from "lucide-react";
import {
  type ButtonHTMLAttributes,
  Component,
  type ReactNode,
  useState,
} from "react";
import { toast } from "sonner";

export function Button({
  variant = "secondary",
  className = "",
  loading = false,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: string;
  loading?: boolean;
}) {
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || loading}
      className={`cc-button ${variant} ${className}`}
      aria-busy={loading || undefined}
    >
      {loading && <LoaderCircle className="spin" size={16} />} {children}
    </button>
  );
}
export function Tip({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <Tooltip.Provider delayDuration={400}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content className="cc-tooltip" sideOffset={8}>
            {label}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
export function IconButton({
  label,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <Tip label={label}>
      <button
        type="button"
        {...props}
        aria-label={label}
        className="cc-button icon"
      >
        {children}
      </button>
    </Tip>
  );
}
export function Chip({
  children,
  selected = false,
  onClick,
  disabled = false,
  remove,
}: {
  children: ReactNode;
  selected?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  remove?: () => void;
}) {
  const cls = `cc-chip ${selected ? "selected" : ""}`;
  if (remove)
    return (
      <span className={cls}>
        {children}
        <button
          type="button"
          aria-label={`Remove ${children}`}
          onClick={remove}
        >
          <X size={14} />
        </button>
      </span>
    );
  return onClick ? (
    <button
      type="button"
      className={cls}
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  ) : (
    <span className={cls}>{children}</span>
  );
}
export function StageChip({
  id,
  name,
  state = "default",
  compact = false,
  onClick,
}: {
  id: number;
  name: string;
  state?: string;
  compact?: boolean;
  onClick?: () => void;
}) {
  return (
    <Tip
      label={`Stage ${id}: ${name}${state === "suggested" ? " · Suggested from headcount" : ""}`}
    >
      <button
        type="button"
        onClick={onClick}
        className={`cc-stage ${state}`}
        aria-pressed={state === "selected" || state === "confirmed"}
      >
        <span>{id}</span>
        {(!compact || state === "selected" || state === "confirmed") && (
          <span className="cc-stage-label">{name}</span>
        )}
        {state === "confirmed" && <Check size={12} />}
      </button>
    </Tip>
  );
}
export function ProofBadge({ type }: { type: string }) {
  return (
    <span className={`cc-proof ${type}`}>
      {type === "customer-story"
        ? "Customer story"
        : type === "viktor-page"
          ? "Viktor page"
          : "Consultant idea"}
    </span>
  );
}
export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`cc-card ${className}`}>{children}</div>;
}
export function Skeleton() {
  return (
    <div className="cc-skeleton" role="status" aria-label="Loading">
      <div />
      <div />
      <div />
    </div>
  );
}
export function Avatar({
  name,
  tint = 1,
  stance = "unknown",
  large = false,
}: {
  name: string;
  tint?: number;
  stance?: string;
  large?: boolean;
}) {
  return (
    <Tip label={`${name} · ${stance}`}>
      <span
        role="img"
        className={`cc-avatar tint-${tint} ${stance} ${large ? "large" : ""}`}
        aria-label={`${name}, ${stance}`}
      >
        {name
          .split(" ")
          .map(n => n[0])
          .join("")
          .slice(0, 2)}
      </span>
    </Tip>
  );
}
export function ScoreDots({ score }: { score: number }) {
  const dots = Math.min(5, Math.ceil(score / 3));
  return (
    <Tip
      label={`Fit: ${dots === 5 ? "strong" : dots === 4 ? "good" : dots === 3 ? "fair" : "early"}`}
    >
      <span
        role="img"
        className="score-dots"
        aria-label={`${dots} of 5 fit dots`}
      >
        {[1, 2, 3, 4, 5].map(i => (
          <i key={i} className={i <= dots ? "filled" : ""} />
        ))}
      </span>
    </Tip>
  );
}
export function Overlay({
  open,
  onOpenChange,
  title,
  children,
  drawer = false,
  description,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  drawer?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="cc-overlay" />
        <Dialog.Content
          onOpenAutoFocus={event => {
            // Focus the dialog itself, so the close button's tooltip does not pop up on open.
            event.preventDefault();
            (event.currentTarget as HTMLElement | null)?.focus();
          }}
          onKeyDown={event => {
            if (event.key === "Escape") {
              event.stopPropagation();
              onOpenChange(false);
            }
          }}
          className={`cc-dialog ${drawer ? "drawer" : ""}`}
          aria-describedby={description ? "cc-dialog-description" : undefined}
        >
          <div className="cc-row between">
            <Dialog.Title asChild>
              <h2>{title}</h2>
            </Dialog.Title>
            <Dialog.Close asChild>
              <IconButton label="Close">
                <X size={18} />
              </IconButton>
            </Dialog.Close>
          </div>
          {description && (
            <Dialog.Description id="cc-dialog-description">
              {description}
            </Dialog.Description>
          )}
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Menu({
  label,
  ariaLabel,
  children,
}: {
  label: ReactNode;
  /** Spoken name when the visible label is short, for example an icon and a first name. */
  ariaLabel?: string;
  children: ReactNode;
}) {
  return (
    <Dropdown.Root>
      <Dropdown.Trigger asChild>
        <Button variant="ghost" aria-label={ariaLabel}>
          {label}
          <ChevronDown size={16} />
        </Button>
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content className="cc-menu" sideOffset={8}>
          {children}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}
/** A filter as one compact button; its options open in a menu (single or multiple choice). */
export function FilterMenu({
  label,
  summary,
  options,
  selected,
  onToggle,
  multiple = false,
}: {
  label: string;
  /** What is chosen, shown on the button; null shows "All". */
  summary: string | null;
  options: { id: string; label: string; hint?: string }[];
  selected: string[];
  onToggle: (id: string) => void;
  multiple?: boolean;
}) {
  return (
    <Dropdown.Root>
      <Dropdown.Trigger asChild>
        <Button
          className={`cc-filter ${summary ? "active" : ""}`}
          aria-label={`${label}: ${summary ?? "All"}`}
        >
          <span className="cc-filter-label">{label}</span>
          <span className="cc-filter-value">{summary ?? "All"}</span>
          <ChevronDown size={16} />
        </Button>
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content
          className="cc-menu cc-filter-menu"
          sideOffset={8}
          align="start"
        >
          {options.map(o => {
            const on = selected.includes(o.id);
            return (
              <Dropdown.CheckboxItem
                key={o.id}
                className="cc-menu-item"
                checked={on}
                onCheckedChange={() => onToggle(o.id)}
                onSelect={e => {
                  if (multiple) e.preventDefault();
                }}
              >
                <span className="cc-filter-option">
                  <span className="cc-filter-check">
                    {on && <Check size={14} />}
                  </span>
                  {o.label}
                </span>
                {o.hint && <span className="small muted">{o.hint}</span>}
              </Dropdown.CheckboxItem>
            );
          })}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}
export function MenuItem({
  children,
  onSelect,
}: {
  children: ReactNode;
  onSelect: () => void;
}) {
  return (
    <Dropdown.Item className="cc-menu-item" onSelect={onSelect}>
      {children}
    </Dropdown.Item>
  );
}
export function Segmented({
  options,
  value,
  onChange,
  label = "Select option",
}: {
  options: string[];
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="cc-segmented">
      {options.map((option, index) => (
        <button
          type="button"
          key={option}
          role="radio"
          aria-checked={value === option}
          tabIndex={value === option ? 0 : -1}
          onClick={() => onChange(option)}
          onKeyDown={e => {
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              e.preventDefault();
              const next =
                options[
                  (index + (e.key === "ArrowRight" ? 1 : options.length - 1)) %
                    options.length
                ];
              onChange(next);
              (
                e.currentTarget.parentElement?.children[
                  options.indexOf(next)
                ] as HTMLElement
              )?.focus();
            }
          }}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
export function DraftBlock({
  label = "Prompt for Viktor",
  text = "Prepare a weekly report for {{client.name}}.",
}: {
  label?: string;
  text?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="cc-inset">
      <div className="cc-row between">
        <span className="micro">{label}</span>
        <IconButton
          label="Copy draft"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setCopied(true);
              toast("Copied");
              setTimeout(() => setCopied(false), 1200);
            } catch {
              toast("Couldn't copy. Try again.");
            }
          }}
        >
          {copied ? <Check size={18} /> : <Copy size={18} />}
        </IconButton>
      </div>
      <p>
        {text
          .split(/(\{\{.*?\}\})/g)
          .map((part, i) =>
            part.startsWith("{{") ? (
              <code key={`${i}-${part}`}>{part}</code>
            ) : (
              part
            ),
          )}
      </p>
    </div>
  );
}
export function ComboBox({
  options,
  value: controlled,
  onChange,
  id = "tools-combo",
  label = "Tools",
}: {
  options: string[];
  value?: string[];
  onChange?: (value: string[]) => void;
  id?: string;
  label?: string;
}) {
  const [local, setLocal] = useState<string[]>([]);
  const value = controlled ?? local;
  const setValue = (update: (v: string[]) => string[]) => {
    const next = update(value);
    setLocal(next);
    onChange?.(next);
  };
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const filtered = options.filter(o =>
    o.toLowerCase().includes(query.toLowerCase()),
  );
  const toggle = (option: string) =>
    setValue(v =>
      v.includes(option) ? v.filter(s => s !== option) : [...v, option],
    );
  return (
    <div className="cc-combo">
      <label className="small" htmlFor={id}>
        {label}
      </label>
      <div className="cc-combo-input">
        {value.map(v => (
          <Chip key={v} selected remove={() => toggle(v)}>
            {v}
          </Chip>
        ))}
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-options`}
          aria-activedescendant={
            open && filtered[index] ? `${id}-tool-${index}` : undefined
          }
          value={query}
          placeholder="Choose tools"
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={e => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={e => {
            if (e.key === "Escape") setOpen(false);
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setIndex(i => (i + 1) % Math.max(1, filtered.length));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setIndex(
                i => (i + filtered.length - 1) % Math.max(1, filtered.length),
              );
            }
            if (e.key === "Enter" && filtered[index]) {
              e.preventDefault();
              toggle(filtered[index]);
            }
            if (e.key === "Backspace" && !query) setValue(v => v.slice(0, -1));
          }}
        />
      </div>
      {open && (
        <div
          className="cc-menu"
          role="listbox"
          id={`${id}-options`}
          aria-multiselectable="true"
        >
          {filtered.length ? (
            filtered.map((option, i) => (
              <div
                key={option}
                id={`${id}-tool-${i}`}
                role="option"
                aria-selected={value.includes(option)}
                className={`cc-menu-item ${index === i ? "highlighted" : ""}`}
                onMouseDown={e => {
                  e.preventDefault();
                  toggle(option);
                }}
              >
                {option}
                {value.includes(option) && <Check size={16} />}
              </div>
            ))
          ) : (
            <p className="small">No tools match</p>
          )}
        </div>
      )}
    </div>
  );
}

/** Error state for one screen (03-design-system.md: every screen has loading, empty and error states). */
export class ScreenBoundary extends Component<
  { children: ReactNode; title?: string; fullPage?: boolean },
  { error: Error | null }
> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    const card = (
      <div className="cc-card cc-empty cc-error-state" role="alert">
        <AlertTriangle size={32} />
        <h2>{this.props.title ?? "This screen couldn't load"}</h2>
        <p>Your data is safe. Try again, or reload the page.</p>
        <div className="cc-row">
          <Button
            variant="primary"
            onClick={() => this.setState({ error: null })}
          >
            Try again
          </Button>
          <Button variant="ghost" onClick={() => window.location.reload()}>
            Reload page
          </Button>
        </div>
      </div>
    );
    return this.props.fullPage ? (
      <div className="cc-error-page">{card}</div>
    ) : (
      card
    );
  }
}
