import { PageHeader } from "@/ui/space";

export function RecordsPage() {
  return (
    <main className="space-page">
      <PageHeader
        title="Records"
        description="Your team’s work, in one place."
      />
      <p className="text-sm text-muted-foreground">No records yet.</p>
    </main>
  );
}
