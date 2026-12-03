import { Link } from "@tanstack/react-router";
import { AppShell } from "@/client/components/AppShell";
import { AppNav } from "@/client/components/AppNav";
import { EmptyState } from "@/client/components/EmptyState";
import { Button } from "@/client/components/ui/button";

export function NotFoundState({ what }: { what: string }) {
  return (
    <AppShell nav={<AppNav />}>
      <div data-testid="not-found">
        <EmptyState
          kind="filtered"
          title={`${what} not found`}
          description="It was deleted, or it belongs to someone else."
          action={<Button variant="outline" render={<Link to="/" />}>Back to projects</Button>}
        />
      </div>
    </AppShell>
  );
}
