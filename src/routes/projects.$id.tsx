import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { Check, Pencil, Sparkles, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { ChoiceSelect } from "@/client/components/ChoiceSelect";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { EmptyState } from "@/client/components/EmptyState";
import { NotFoundState } from "@/client/components/NotFoundState";
import { PageHeader } from "@/client/components/PageHeader";
import { errorText, StatusBadge } from "@/client/components/StatusBadge";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/client/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Progress } from "@/client/components/ui/progress";
import { Switch } from "@/client/components/ui/switch";
import { Textarea } from "@/client/components/ui/textarea";
import { formatDuration, LOW_SCORE } from "@/lib/moments";
import { decideClip } from "@/serverFunctions/clips";
import {
  deleteProject,
  findMoments,
  getProjectPage,
  startAnalysis,
  transcribeNext,
  updateProject,
} from "@/serverFunctions/projects";

export const Route = createFileRoute("/projects/$id")({
  loader: ({ params }) => getProjectPage({ data: { id: params.id } }),
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.project.title ?? "Project"} · Video Clipper` }],
  }),
  component: ProjectPage,
});

type Data = NonNullable<Awaited<ReturnType<typeof getProjectPage>>>;

function ProjectPage() {
  const data = Route.useLoaderData();
  if (!data) return <NotFoundState what="Project" />;
  return <Project data={data} />;
}

function Project({ data }: { data: Data }) {
  const { project, clips, campaigns } = data;
  const router = useRouter();
  const navigate = useNavigate();
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pending, setPending] = useState(false);
  const [hideLow, setHideLow] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const running = useRef(false);

  // Runs the analysis steps one request at a time; resumes if the page reopens mid-way.
  async function drive() {
    if (running.current) return;
    running.current = true;
    try {
      for (;;) {
        const step = await transcribeNext({ data: { id: project.id } });
        setProgress({ done: step.done, total: step.total });
        if (step.status !== "processing") break;
        if (step.done >= step.total) {
          await findMoments({ data: { id: project.id } });
          break;
        }
      }
    } catch (cause) {
      toast.error(errorText(cause));
    } finally {
      running.current = false;
      setProgress(null);
      await router.invalidate();
    }
  }

  useEffect(() => {
    if (project.status === "processing") void drive();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.status, project.id]);

  async function start() {
    setPending(true);
    try {
      const result = await startAnalysis({ data: { id: project.id } });
      await router.invalidate();
      if (result.status === "processing") void drive();
    } catch (cause) {
      toast.error(errorText(cause));
    } finally {
      setPending(false);
    }
  }

  async function decide(id: string, decision: "none" | "approved" | "discarded") {
    try {
      await decideClip({ data: { id, decision } });
      await router.invalidate();
    } catch (cause) {
      toast.error(errorText(cause));
    }
  }

  const shown = hideLow ? clips.filter((c) => c.virality >= LOW_SCORE) : clips;
  const processing = project.status === "processing";

  return (
    <AppShell nav={<AppNav />}>
      <PageHeader
        title={project.title}
        description={`${formatDuration(project.durationSec)} · ${project.sourceName}`}
        actions={
          <>
            <Button variant="outline" data-testid="rename-project" onClick={() => setRenaming(true)}>
              <Pencil />
              Rename
            </Button>
            <Button variant="destructive" data-testid="delete-project" onClick={() => setDeleting(true)}>
              <Trash2 />
              Delete
            </Button>
          </>
        }
      />

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CardTitle>Clips</CardTitle>
            <StatusBadge status={project.status} sourceReady={project.sourceReady} testId="project-status" />
          </div>
          <Button
            data-testid="start-analysis"
            onClick={() => void start()}
            pending={pending || processing}
            disabled={!project.sourceReady}
          >
            <Sparkles />
            {project.status === "failed" ? "Try again" : project.status === "ready" ? "Find clips again" : "Find clips"}
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {processing ? (
            <div className="space-y-2" aria-live="polite">
              <p className="text-sm text-muted-foreground">
                {progress && progress.done >= progress.total
                  ? "Picking and scoring moments…"
                  : `Transcribing${progress ? ` part ${Math.min(progress.done + 1, progress.total)} of ${progress.total}` : ""}…`}
              </p>
              <Progress value={progress ? Math.round((progress.done / Math.max(progress.total, 1)) * 90) : null} />
            </div>
          ) : null}
          {project.status === "failed" && project.error ? (
            <Alert variant="destructive" data-testid="analysis-error">
              <AlertDescription>{project.error}</AlertDescription>
            </Alert>
          ) : null}
          {project.status === "ready" && clips.length > 0 ? (
            <p className="text-sm text-muted-foreground">Running again replaces clips you haven't edited.</p>
          ) : null}
        </CardContent>
      </Card>

      <BriefSection projectId={project.id} brief={project.brief} campaignId={project.campaignId} campaigns={campaigns} />

      {clips.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold tracking-tight">
              {shown.length === 1 ? "1 clip" : `${shown.length} clips`}
            </h2>
            <label className="flex items-center gap-2 text-sm">
              <Switch data-testid="hide-low" checked={hideLow} onCheckedChange={setHideLow} />
              Hide scores under {LOW_SCORE}
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {shown.map((clip) => (
              <Card key={clip.id} data-testid="clip-card" className={clip.decision === "discarded" ? "opacity-60" : undefined}>
                <CardHeader className="flex flex-row items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <CardTitle className="leading-snug">{clip.headline}</CardTitle>
                    <p className="text-sm text-muted-foreground tabular-nums">
                      {formatDuration(clip.startSec)}–{formatDuration(clip.endSec)} · {Math.round(clip.endSec - clip.startSec)}s
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-center rounded-lg bg-primary/10 px-3 py-1 text-primary">
                    <span data-testid="clip-virality" className="text-xl font-semibold tabular-nums">{clip.virality}</span>
                    <span className="text-xs">score</span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {clip.reason ? <p className="text-sm">{clip.reason}</p> : null}
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <Badge variant="outline">Hook {clip.hook}</Badge>
                    <Badge variant="outline">Retention {clip.retention}</Badge>
                    <Badge variant="outline">Story {clip.story}</Badge>
                    <Badge variant="outline">Shareability {clip.shareability}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {clip.decision === "approved" ? <Badge variant="soft">Approved</Badge> : null}
                    {clip.decision === "discarded" ? <Badge variant="secondary">Discarded</Badge> : null}
                    {clip.hasExport ? <Badge variant="outline">Exported</Badge> : null}
                    <div className="ml-auto flex gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        data-testid="approve-clip"
                        aria-pressed={clip.decision === "approved"}
                        onClick={() => void decide(clip.id, clip.decision === "approved" ? "none" : "approved")}
                      >
                        <Check />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        data-testid="discard-clip"
                        aria-pressed={clip.decision === "discarded"}
                        onClick={() => void decide(clip.id, clip.decision === "discarded" ? "none" : "discarded")}
                      >
                        <X />
                        Discard
                      </Button>
                      <Button size="sm" variant="outline" data-testid="edit-clip" render={<Link to="/clips/$id" params={{ id: clip.id }} />}>
                        Edit
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      ) : project.status !== "processing" ? (
        <EmptyState
          icon={Sparkles}
          title="No clips yet"
          description="Find clips to transcribe the video and pick its best moments."
        />
      ) : null}

      {renaming ? (
        <RenameDialog
          title={project.title}
          onClose={() => setRenaming(false)}
          onSave={async (title) => {
            await updateProject({ data: { id: project.id, title } });
            setRenaming(false);
            await router.invalidate();
          }}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title="Delete this project?"
          confirmLabel="Delete project"
          destructive
          pending={pending}
          confirmTestId="confirm-delete"
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            setPending(true);
            try {
              await deleteProject({ data: { id: project.id } });
              await navigate({ to: "/" });
            } catch (cause) {
              toast.error(errorText(cause));
              setPending(false);
            }
          }}
        >
          The video, its clips and their exports are deleted for good.
        </ConfirmDialog>
      ) : null}
    </AppShell>
  );
}

function RenameDialog({ title, onClose, onSave }: { title: string; onClose: () => void; onSave: (title: string) => Promise<void> }) {
  const [value, setValue] = useState(title);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename project</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            setPending(true);
            try {
              await onSave(value.trim());
            } catch (cause) {
              setError(errorText(cause));
              setPending(false);
            }
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="rename-title">Title</Label>
            <Input id="rename-title" data-testid="rename-title" value={value} maxLength={200} onChange={(e) => setValue(e.target.value)} />
          </div>
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <DialogFooter>
            <Button type="submit" data-testid="save-rename" pending={pending} disabled={!value.trim()}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const NONE = "none";

function BriefSection({
  projectId,
  brief,
  campaignId,
  campaigns,
}: {
  projectId: string;
  brief: string | null;
  campaignId: string | null;
  campaigns: Data["campaigns"];
}) {
  const router = useRouter();
  const [text, setText] = useState(brief ?? "");
  const [campaign, setCampaign] = useState(campaignId ?? NONE);
  const [pending, setPending] = useState(false);
  const changed = text !== (brief ?? "") || campaign !== (campaignId ?? NONE);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Brief</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <ChoiceSelect
          testId="brief-campaign"
          value={campaign}
          options={[{ value: NONE, label: "No campaign" }, ...campaigns.map((c) => ({ value: c.id, label: c.name }))]}
          onChange={(value) => {
            setCampaign(value);
            const found = campaigns.find((c) => c.id === value);
            if (found?.brief) setText(found.brief);
          }}
        />
        <Textarea
          aria-label="Brief"
          rows={3}
          placeholder="What moments should the clips focus on?"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Brief from a .txt file"
            type="file"
            accept=".txt,text/plain"
            className="max-w-xs"
            onChange={async (event) => {
              const loaded = await event.target.files?.[0]?.text();
              if (loaded) setText(loaded.slice(0, 20000));
            }}
          />
          <Button
            className="ml-auto"
            variant="outline"
            disabled={!changed}
            pending={pending}
            onClick={async () => {
              setPending(true);
              try {
                await updateProject({ data: { id: projectId, brief: text, campaignId: campaign === NONE ? null : campaign } });
                await router.invalidate();
                toast.success("Brief saved");
              } catch (cause) {
                toast.error(errorText(cause));
              } finally {
                setPending(false);
              }
            }}
          >
            Save brief
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
