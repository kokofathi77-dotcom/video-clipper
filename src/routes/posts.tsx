import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Plus, Send, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { ChoiceSelect } from "@/client/components/ChoiceSelect";
import { EmptyState } from "@/client/components/EmptyState";
import { PageHeader } from "@/client/components/PageHeader";
import { errorText } from "@/client/components/StatusBadge";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/client/components/ui/dialog";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/client/components/ui/table";
import { PLATFORM_LABELS, PLATFORMS } from "@/lib/labels";
import { formatCount, todayIso } from "@/lib/money";
import { createPost, deletePost, getPostsPage, updateViews } from "@/serverFunctions/posts";

export const Route = createFileRoute("/posts")({
  loader: () => getPostsPage(),
  head: () => ({ meta: [{ title: "Posts · Video Clipper" }] }),
  component: Posts,
});

type Data = Awaited<ReturnType<typeof getPostsPage>>;
const NONE = "none";

function Posts() {
  const { posts, clips, campaigns } = Route.useLoaderData();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  async function act(work: () => Promise<unknown>) {
    try {
      await work();
      await router.invalidate();
    } catch (cause) {
      toast.error(errorText(cause));
    }
  }

  return (
    <AppShell nav={<AppNav />}>
      <PageHeader
        title="Posts"
        actions={
          <Button data-testid="log-post" onClick={() => setOpen(true)}>
            <Plus />
            Log post
          </Button>
        }
      />
      {posts.length === 0 ? (
        <EmptyState icon={Send} title="No posts yet" description="Log each clip you post to count its views toward a campaign." />
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Posted</TableHead>
                <TableHead>Post</TableHead>
                <TableHead>Campaign</TableHead>
                <TableHead className="text-right">Views</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {posts.map((p) => (
                <PostRow
                  key={p.id}
                  post={p}
                  onViews={(views) => act(() => updateViews({ data: { id: p.id, views } }))}
                  onDelete={() => act(() => deletePost({ data: { id: p.id } }))}
                />
              ))}
            </TableBody>
          </Table>
        </TableCard>
      )}
      {open ? (
        <PostDialog
          clips={clips}
          campaigns={campaigns}
          onClose={() => setOpen(false)}
          onSave={async (values) => {
            await createPost({ data: values });
            setOpen(false);
            await router.invalidate();
          }}
        />
      ) : null}
    </AppShell>
  );
}

function PostRow({ post, onViews, onDelete }: { post: Data["posts"][number]; onViews: (views: number) => Promise<void>; onDelete: () => void }) {
  const [views, setViews] = useState(String(post.views));
  const changed = views !== String(post.views);
  return (
    <TableRow data-testid="post-row">
      <TableCell className="tabular-nums">{post.postedOn}</TableCell>
      <TableCell className="max-w-56">
        <a href={post.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline">
          {PLATFORM_LABELS[post.platform]}
        </a>
        <div className="truncate text-xs text-muted-foreground">{post.clipHeadline ?? post.url}</div>
      </TableCell>
      <TableCell className="max-w-40 truncate">{post.campaignName ?? "–"}</TableCell>
      <TableCell className="text-right">
        <form
          className="flex items-center justify-end gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            const value = Number(views);
            if (Number.isInteger(value) && value >= 0) void onViews(value);
          }}
        >
          <span className="sr-only">{formatCount(post.views)}</span>
          <Input
            aria-label="Views"
            data-testid="post-views-input"
            type="number"
            min={0}
            step={1}
            value={views}
            onChange={(e) => setViews(e.target.value)}
            className="h-8 w-28 text-right tabular-nums"
          />
          <Button type="submit" size="sm" variant="ghost" data-testid="post-views-save" disabled={!changed}>
            Update
          </Button>
        </form>
        <p className="text-xs text-muted-foreground tabular-nums" aria-hidden>
          {formatCount(post.views)} views
        </p>
      </TableCell>
      <TableCell>
        <Button variant="ghost" size="icon-sm" aria-label="Delete post" className="text-muted-foreground hover:text-destructive" onClick={onDelete}>
          <Trash2 />
        </Button>
      </TableCell>
    </TableRow>
  );
}

function PostDialog({
  clips,
  campaigns,
  onClose,
  onSave,
}: {
  clips: Data["clips"];
  campaigns: Data["campaigns"];
  onClose: () => void;
  onSave: (values: {
    clipId: string | null;
    campaignId: string | null;
    platform: (typeof PLATFORMS)[number]["value"];
    url: string;
    postedOn: string;
    views: number;
  }) => Promise<void>;
}) {
  const [campaignId, setCampaignId] = useState(NONE);
  const [clipId, setClipId] = useState(NONE);
  const [platform, setPlatform] = useState<(typeof PLATFORMS)[number]["value"]>("tiktok");
  const [url, setUrl] = useState("");
  const [postedOn, setPostedOn] = useState(todayIso());
  const [views, setViews] = useState("0");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Log post</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={async (event) => {
            event.preventDefault();
            const count = Number(views || 0);
            if (!/^https?:\/\/\S+$/i.test(url.trim())) return setError("Enter the post's link.");
            if (!Number.isInteger(count) || count < 0) return setError("Enter the views as a whole number.");
            setPending(true);
            try {
              await onSave({
                clipId: clipId === NONE ? null : clipId,
                campaignId: campaignId === NONE ? null : campaignId,
                platform,
                url: url.trim(),
                postedOn,
                views: count,
              });
            } catch (cause) {
              setError(errorText(cause));
              setPending(false);
            }
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="post-campaign">Campaign</Label>
            <ChoiceSelect
              id="post-campaign"
              testId="post-campaign"
              value={campaignId}
              options={[{ value: NONE, label: "None" }, ...campaigns.map((c) => ({ value: c.id, label: c.name }))]}
              onChange={setCampaignId}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="post-platform">Platform</Label>
            <ChoiceSelect id="post-platform" testId="post-platform" value={platform} options={PLATFORMS} onChange={setPlatform} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="post-clip">Clip</Label>
            <ChoiceSelect
              id="post-clip"
              testId="post-clip"
              value={clipId}
              options={[{ value: NONE, label: "None" }, ...clips.map((c) => ({ value: c.id, label: c.headline }))]}
              onChange={setClipId}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="post-url">Link</Label>
            <Input id="post-url" data-testid="post-url" type="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="post-date">Posted on</Label>
            <Input id="post-date" data-testid="post-date" type="date" value={postedOn} onChange={(e) => setPostedOn(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="post-views">Views</Label>
            <Input id="post-views" data-testid="post-views" type="number" min={0} step={1} value={views} onChange={(e) => setViews(e.target.value)} />
          </div>
          {error ? (
            <Alert variant="destructive" className="sm:col-span-2">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <DialogFooter className="sm:col-span-2">
            <Button type="submit" data-testid="save-post" pending={pending}>
              Save post
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
