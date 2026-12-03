import { createFileRoute, Link } from "@tanstack/react-router";
import { Film, Plus } from "lucide-react";
import { useState } from "react";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { EmptyState } from "@/client/components/EmptyState";
import { NewProjectDialog } from "@/client/components/NewProjectDialog";
import { PageHeader } from "@/client/components/PageHeader";
import { StatusBadge } from "@/client/components/StatusBadge";
import { Button } from "@/client/components/ui/button";
import { formatDuration } from "@/lib/moments";
import { getProjects } from "@/serverFunctions/projects";

export const Route = createFileRoute("/")({
  loader: () => getProjects(),
  head: () => ({ meta: [{ title: "Projects · Video Clipper" }] }),
  component: Projects,
});

function Projects() {
  const { projects, campaigns } = Route.useLoaderData();
  const [open, setOpen] = useState(false);
  return (
    <AppShell nav={<AppNav />}>
      <PageHeader
        title="Projects"
        actions={
          <Button data-testid="new-project" onClick={() => setOpen(true)}>
            <Plus />
            New project
          </Button>
        }
      />
      {projects.length === 0 ? (
        <EmptyState
          icon={Film}
          title="No projects yet"
          description="Upload a long video and the best moments become clips you can edit and export."
          action={<Button onClick={() => setOpen(true)}>New project</Button>}
        />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          {projects.map((project) => (
            <li key={project.id} data-testid="project-row">
              <Link
                to="/projects/$id"
                params={{ id: project.id }}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 transition-colors hover:bg-muted/50"
              >
                <span className="min-w-0 flex-1 truncate font-medium">{project.title}</span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {formatDuration(project.durationSec)}
                </span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {project.clipCount === 1 ? "1 clip" : `${project.clipCount} clips`}
                </span>
                <StatusBadge status={project.status} sourceReady={project.sourceReady} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <NewProjectDialog open={open} onOpenChange={setOpen} campaigns={campaigns} />
    </AppShell>
  );
}
