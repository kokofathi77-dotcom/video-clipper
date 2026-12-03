import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ChoiceSelect } from "@/client/components/ChoiceSelect";
import { errorText } from "@/client/components/StatusBadge";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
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
import { Textarea } from "@/client/components/ui/textarea";
import { readDuration, uploadAudio, uploadSource } from "@/client/lib/upload";
import { createProject, deleteProject, setAudio } from "@/serverFunctions/projects";

const ACCEPT = ".mp4,.mov,.mkv,.webm,.m4v,video/mp4,video/quicktime,video/x-matroska,video/webm,video/x-m4v";
const NONE = "none";

export function NewProjectDialog({
  open,
  onOpenChange,
  campaigns,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  campaigns: { id: string; name: string; brief: string | null }[];
}) {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [campaignId, setCampaignId] = useState(NONE);
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const options = [
    { value: NONE, label: "No campaign" },
    ...campaigns.map((c) => ({ value: c.id, label: c.name })),
  ];

  async function submit() {
    if (!file) return setError("Choose a video file.");
    setError(null);
    let id: string | null = null;
    try {
      setStep("Uploading video");
      const durationSec = await readDuration(file);
      ({ id } = await createProject({
        data: {
          title: title.trim() || file.name.replace(/\.[^.]+$/, ""),
          brief: brief.trim() || undefined,
          campaignId: campaignId === NONE ? null : campaignId,
          fileName: file.name,
          fileType: file.type,
          fileSize: file.size,
          durationSec,
        },
      }));
      const projectId = id;
      await uploadSource(projectId, file, setProgress);
      setStep("Extracting audio");
      const audio = await uploadAudio(projectId, file);
      await setAudio({
        data: { id: projectId, chunks: audio.chunks, durationSec: durationSec ?? audio.duration },
      });
      await navigate({ to: "/projects/$id", params: { id: projectId } });
    } catch (cause) {
      if (id) await deleteProject({ data: { id } }).catch(() => undefined);
      setError(errorText(cause));
      setStep(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !step && onOpenChange(next)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New project</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="project-file">Video</Label>
            <Input
              id="project-file"
              data-testid="project-file"
              type="file"
              accept={ACCEPT}
              disabled={!!step}
              onChange={(event) => {
                const chosen = event.target.files?.[0] ?? null;
                setFile(chosen);
                if (chosen && !title) setTitle(chosen.name.replace(/\.[^.]+$/, ""));
              }}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="project-title">Title</Label>
            <Input
              id="project-title"
              data-testid="project-title"
              value={title}
              maxLength={200}
              disabled={!!step}
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="project-campaign">Campaign brief</Label>
            <ChoiceSelect
              id="project-campaign"
              testId="project-campaign"
              value={campaignId}
              options={options}
              onChange={(value) => {
                setCampaignId(value);
                const campaign = campaigns.find((c) => c.id === value);
                if (campaign?.brief) setBrief(campaign.brief);
              }}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="project-brief">Brief</Label>
            <Textarea
              id="project-brief"
              data-testid="project-brief"
              rows={4}
              placeholder="What moments should the clips focus on?"
              value={brief}
              disabled={!!step}
              onChange={(event) => setBrief(event.target.value)}
            />
            <Input
              aria-label="Brief from a .txt file"
              data-testid="project-brief-file"
              type="file"
              accept=".txt,text/plain"
              disabled={!!step}
              onChange={async (event) => {
                const text = await event.target.files?.[0]?.text();
                if (text) setBrief(text.slice(0, 20000));
              }}
            />
          </div>
          {step ? (
            <div className="space-y-2" aria-live="polite">
              <p className="text-sm text-muted-foreground">{step}…</p>
              <Progress value={step === "Uploading video" ? Math.round(progress * 100) : null} />
            </div>
          ) : null}
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <DialogFooter>
            <Button type="submit" data-testid="create-project" pending={!!step}>
              Create project
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
