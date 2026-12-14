import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="space-page-header">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions}
    </header>
  );
}

export function StatusTag({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return <span className={cn("space-tag", className)} {...props} />;
}

export function Stat({
  label,
  value,
  delta,
  caption,
}: {
  label: string;
  value: React.ReactNode;
  delta?: string;
  caption: string;
}) {
  return (
    <div className="space-stat">
      <p className="space-stat-label">{label}</p>
      <p className="space-stat-value">{value}</p>
      {delta && <StatusTag>{delta}</StatusTag>}
      <p className="space-stat-caption">{caption}</p>
    </div>
  );
}

export function SettingsRow({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-settings-row">
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      {children}
    </div>
  );
}
