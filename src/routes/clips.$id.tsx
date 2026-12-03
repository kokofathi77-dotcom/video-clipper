import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ChevronLeft, Download, Pause, Play, ScanFace } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { NotFoundState } from "@/client/components/NotFoundState";
import { PageHeader } from "@/client/components/PageHeader";
import { errorText } from "@/client/components/StatusBadge";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/client/components/ui/card";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Progress } from "@/client/components/ui/progress";
import { Switch } from "@/client/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/client/components/ui/toggle-group";
import { trackFace } from "@/client/lib/faces";
import {
  CAPTION_STYLES,
  drawFrame,
  drawSample,
  type CaptionStyle,
  type FrameOptions,
  type Framing,
} from "@/client/lib/frame";
import { renderClip } from "@/client/lib/render";
import { formatDuration, wordsBetween, type Word } from "@/lib/moments";
import { getClipEditor, saveClip } from "@/serverFunctions/clips";

export const Route = createFileRoute("/clips/$id")({
  // The editor draws on a canvas and plays the video: browser only.
  ssr: false,
  loader: ({ params }) => getClipEditor({ data: { id: params.id } }),
  head: () => ({ meta: [{ title: "Edit clip · Video Clipper" }] }),
  component: EditorPage,
});

type Data = NonNullable<Awaited<ReturnType<typeof getClipEditor>>>;

function EditorPage() {
  const data = Route.useLoaderData();
  if (!data) return <NotFoundState what="Clip" />;
  return <Editor key={data.clip.id} data={data} />;
}

const FRAMINGS: { value: Framing; label: string }[] = [
  { value: "face", label: "Follow face" },
  { value: "blur", label: "Blurred fill" },
  { value: "letterbox", label: "Letterbox" },
];

/** Corrections keyed by a word's timing, so they survive a trim. */
const keyOf = (w: Word) => `${w.s}:${w.e}`;

function Editor({ data }: { data: Data }) {
  const { clip, project } = data;
  const router = useRouter();
  const source = `/api/projects/${project.id}/source`;
  const [start, setStart] = useState(clip.startSec);
  const [end, setEnd] = useState(clip.endSec);
  const [headline, setHeadline] = useState(clip.headline);
  const [style, setStyle] = useState<CaptionStyle>(clip.captionStyle as CaptionStyle);
  const [highlightCurrent, setHighlightCurrent] = useState(clip.highlightCurrent);
  const [dimPrevious, setDimPrevious] = useState(clip.dimPrevious);
  const [framing, setFraming] = useState<Framing>(clip.framing);
  const [faceTrack, setFaceTrack] = useState(clip.faceTrack);
  const [tracking, setTracking] = useState<number | null>(null);
  const [corrections, setCorrections] = useState<Record<string, string>>(() =>
    Object.fromEntries(clip.words.map((w) => [keyOf(w), w.t])),
  );
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState<number | null>(null);
  const [hasExport, setHasExport] = useState(clip.hasExport);
  const [exportVersion, setExportVersion] = useState(clip.exportedAt ?? "");
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // The transcript around the clip, with this clip's corrections applied.
  const pool = useMemo(() => {
    const byKey = new Map<string, Word>();
    for (const w of [...data.transcript, ...clip.words]) byKey.set(keyOf(w), w);
    return [...byKey.values()].sort((a, b) => a.s - b.s);
  }, [data.transcript, clip.words]);
  const words = useMemo(
    () => wordsBetween(pool, start, end).map((w) => ({ ...w, t: corrections[keyOf(w)] ?? w.t })),
    [pool, start, end, corrections],
  );
  const options: FrameOptions = { headline, words, style, highlightCurrent, dimPrevious, framing, faceTrack };
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const range = useRef({ start, end });
  range.current = { start, end };

  // The live preview: redraw every frame from the player.
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const video = videoRef.current;
      const ctx = canvasRef.current?.getContext("2d");
      if (video && ctx) {
        if (!video.paused && video.currentTime >= range.current.end) {
          video.pause();
          video.currentTime = range.current.start;
        }
        drawFrame(ctx, video, optionsRef.current, video.currentTime);
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      if (video.currentTime < start || video.currentTime >= end) video.currentTime = start;
      void video.play();
    } else video.pause();
  }

  async function chooseFraming(next: Framing) {
    setFraming(next);
    if (next !== "face" || faceTrack || !videoRef.current) return;
    const video = videoRef.current;
    video.pause();
    setTracking(0);
    try {
      setFaceTrack(await trackFace(video, start, end, setTracking));
    } catch {
      setFaceTrack([{ t: start, x: 0.5 }]);
      toast.error("No face could be tracked; the crop stays centred.");
    } finally {
      setTracking(null);
      video.currentTime = start;
    }
  }

  async function save() {
    setError(null);
    const saved = await saveClip({
      data: {
        id: clip.id,
        startSec: start,
        endSec: end,
        headline,
        words,
        captionStyle: style,
        highlightCurrent,
        dimPrevious,
        framing,
        faceTrack: framing === "face" ? faceTrack : faceTrack,
      },
    });
    return saved;
  }

  async function onSave() {
    setSaving(true);
    try {
      await save();
      toast.success("Saved");
      await router.invalidate();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  }

  async function onExport() {
    setError(null);
    setExporting(0);
    try {
      await save();
      const blob = await renderClip(source, start, end, options, setExporting);
      const response = await fetch(`/api/clips/${clip.id}/export`, {
        method: "PUT",
        headers: { "content-type": blob.type },
        body: blob,
      });
      if (!response.ok) throw new Error("The rendered clip couldn't be stored.");
      setHasExport(true);
      setExportVersion(String(Date.now()));
      toast.success("Clip exported");
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setExporting(null);
    }
  }

  const duration = project.durationSec ?? Math.max(end, clip.endSec) + 90;
  const busy = exporting !== null || tracking !== null;

  return (
    <AppShell nav={<AppNav />}>
      <PageHeader
        backLink={
          <Link
            to="/projects/$id"
            params={{ id: project.id }}
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="size-4" aria-hidden />
            {project.title}
          </Link>
        }
        title="Edit clip"
        description={`${formatDuration(start)}–${formatDuration(end)} · ${Math.round(end - start)}s`}
        actions={
          <>
            <Button variant="outline" data-testid="save-clip" pending={saving} disabled={busy} onClick={() => void onSave()}>
              Save
            </Button>
            <Button data-testid="export-clip" pending={exporting !== null} disabled={busy} onClick={() => void onExport()}>
              {hasExport ? "Export again" : "Export MP4"}
            </Button>
          </>
        }
      />

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {exporting !== null ? (
        <div className="space-y-2" aria-live="polite">
          <p className="text-sm text-muted-foreground">Rendering…</p>
          <Progress value={Math.round(exporting * 100)} />
        </div>
      ) : hasExport ? (
        <Button
          variant="secondary"
          data-testid="download-export"
          render={<a href={`/api/clips/${clip.id}/export?v=${encodeURIComponent(exportVersion)}`} download />}
        >
          <Download />
          Download
        </Button>
      ) : null}

      <div className="grid gap-6 md:grid-cols-[18rem_1fr]">
        <div className="space-y-3">
          <canvas
            ref={canvasRef}
            data-testid="preview-canvas"
            width={360}
            height={640}
            className="aspect-[9/16] w-full rounded-xl border border-border bg-muted"
          />
          <video ref={videoRef} src={source} preload="auto" playsInline className="hidden" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
          <Button variant="outline" className="w-full" onClick={togglePlay} disabled={busy}>
            {playing ? <Pause /> : <Play />}
            {playing ? "Pause" : "Play clip"}
          </Button>
          {tracking !== null ? (
            <div className="space-y-1" aria-live="polite">
              <p className="text-sm text-muted-foreground">Finding the face…</p>
              <Progress value={Math.round(tracking * 100)} />
            </div>
          ) : null}
        </div>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="clip-start">Start (seconds)</Label>
                <Input
                  id="clip-start"
                  data-testid="clip-start"
                  type="number"
                  step="0.1"
                  min={0}
                  value={start}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 0 && v < end - 1) setStart(v);
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="clip-end">End (seconds)</Label>
                <Input
                  id="clip-end"
                  data-testid="clip-end"
                  type="number"
                  step="0.1"
                  max={duration}
                  value={end}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v > start + 1 && v <= duration) setEnd(v);
                  }}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="clip-headline">Headline</Label>
                <Input id="clip-headline" data-testid="clip-headline" value={headline} maxLength={120} onChange={(e) => setHeadline(e.target.value)} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Caption style</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {CAPTION_STYLES.map((s) => (
                  <StyleTile
                    key={s.key}
                    style={s.key}
                    name={s.name}
                    selected={style === s.key}
                    highlightCurrent={highlightCurrent}
                    dimPrevious={dimPrevious}
                    onSelect={() => setStyle(s.key)}
                  />
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Switch data-testid="highlight-current" checked={highlightCurrent} onCheckedChange={setHighlightCurrent} />
                Highlight the current word
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch data-testid="dim-previous" checked={dimPrevious} onCheckedChange={setDimPrevious} />
                Dim words already spoken
              </label>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Framing</CardTitle>
            </CardHeader>
            <CardContent>
              <ToggleGroup
                value={[framing]}
                onValueChange={(value: string[]) => {
                  const next = value[0] as Framing | undefined;
                  if (next) void chooseFraming(next);
                }}
                variant="outline"
                className="flex-wrap"
              >
                {FRAMINGS.map((f) => (
                  <ToggleGroupItem key={f.value} value={f.value} data-testid={`framing-${f.value}`} disabled={busy}>
                    {f.value === "face" ? <ScanFace /> : null}
                    {f.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Captions</CardTitle>
            </CardHeader>
            <CardContent>
              {words.length === 0 ? (
                <p className="text-sm text-muted-foreground">No words in this range.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {words.map((w) => (
                    <Input
                      key={keyOf(w)}
                      data-testid="caption-word"
                      aria-label={`Word at ${w.s.toFixed(1)}s`}
                      value={w.t}
                      onChange={(e) => {
                        const value = e.target.value;
                        setCorrections((c) => ({ ...c, [keyOf(w)]: value }));
                      }}
                      onFocus={() => {
                        if (videoRef.current && videoRef.current.paused) videoRef.current.currentTime = w.s + 0.01;
                      }}
                      className="h-8 w-auto px-2"
                      style={{ width: `${Math.max(3, w.t.length + 2)}ch` }}
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}

function StyleTile({
  style,
  name,
  selected,
  highlightCurrent,
  dimPrevious,
  onSelect,
}: {
  style: CaptionStyle;
  name: string;
  selected: boolean;
  highlightCurrent: boolean;
  dimPrevious: boolean;
  onSelect: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (ctx) drawSample(ctx, style, { highlightCurrent, dimPrevious });
  }, [style, highlightCurrent, dimPrevious]);
  return (
    <button
      type="button"
      data-testid={`style-${style}`}
      aria-pressed={selected}
      onClick={onSelect}
      className="space-y-1 rounded-lg border border-border p-1.5 text-left text-sm transition-colors hover:bg-muted aria-pressed:border-primary aria-pressed:ring-2 aria-pressed:ring-primary/30"
    >
      <canvas ref={ref} width={320} height={120} className="w-full rounded-md" />
      <span className="block px-1">{name}</span>
    </button>
  );
}
