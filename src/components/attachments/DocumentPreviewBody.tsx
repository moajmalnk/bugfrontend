import { useEffect, useState } from 'react';
import { ExternalLink, FileText, Loader2 } from 'lucide-react';
import { documentPreviewKind, fetchAttachmentBlob } from '@/lib/attachmentUtils';
import { Button } from '@/components/ui/button';

function videoMime(fileName: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'webm') return 'video/webm';
  if (ext === 'mov') return 'video/quicktime';
  if (ext === 'mkv') return 'video/x-matroska';
  if (ext === 'avi') return 'video/x-msvideo';
  return 'video/mp4';
}

/**
 * Why: The preview used to sit on a black 0:00 frame until the whole file
 * arrived. Metadata preload plus one native play button lets anyone start
 * the clip as soon as the first piece is ready.
 */
function FastVideoPreview({ url, fileName }: { url: string; fileName: string }) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setReady(false);
    setFailed(false);
    const timer = window.setTimeout(() => setReady(true), 8000);
    return () => window.clearTimeout(timer);
  }, [url]);

  if (failed) {
    return (
      <p className="px-4 py-10 text-center text-sm text-muted-foreground">
        This video could not play here. Use Open in new tab or Download.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3 p-4">
      {!ready && (
        <p className="text-center text-sm text-muted-foreground">Loading video…</p>
      )}
      <video
        key={url}
        controls
        playsInline
        preload="metadata"
        aria-label={fileName}
        className="aspect-video w-full rounded-2xl bg-black object-contain"
        onLoadedMetadata={() => setReady(true)}
        onError={() => setFailed(true)}
      >
        <source src={url} type={videoMime(fileName)} />
      </video>
    </div>
  );
}

function DocumentTextPreview({ url, fileName }: { url: string; fileName: string }) {
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setText(null);
    setFailed(false);

    void (async () => {
      try {
        const blob = await fetchAttachmentBlob(url);
        if (cancelled) return;
        const value = await blob.text();
        if (!cancelled) setText(value);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [url]);

  if (failed) {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
        <FileText className="h-12 w-12 text-muted-foreground opacity-60" />
        <p className="text-sm text-muted-foreground max-w-sm">
          Could not load a text preview. Use Open in new tab or Download.
        </p>
        <Button
          type="button"
          variant="outline"
          className="rounded-xl"
          onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
        >
          <ExternalLink className="mr-2 h-4 w-4" />
          Open file
        </Button>
      </div>
    );
  }

  if (text === null) {
    return (
      <div className="flex min-h-[calc(100vh-12rem)] flex-col items-center justify-center gap-3 px-4 py-10">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Loading file…</p>
      </div>
    );
  }

  return (
    <pre
      aria-label={fileName}
      className="m-3 sm:m-4 max-h-[calc(100vh-12rem)] overflow-auto whitespace-pre-wrap break-words rounded-xl border border-border/60 bg-muted/30 p-4 sm:p-5 font-mono text-xs sm:text-sm text-foreground"
    >
      {text}
    </pre>
  );
}

/**
 * Why: Pointing an iframe at get_attachment.php makes mobile browsers show a
 * PHP filename stub instead of the PDF. Blob URLs keep application/pdf and
 * render (or open cleanly) on iOS/Android.
 */
function PdfPreview({ url, fileName }: { url: string; fileName: string }) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setBlobUrl(null);
    setFailed(false);
    setLoading(true);

    void (async () => {
      try {
        const blob = await fetchAttachmentBlob(url);
        if (cancelled) return;
        const typed =
          blob.type && blob.type !== 'application/octet-stream'
            ? blob
            : new Blob([blob], { type: 'application/pdf' });
        objectUrl = URL.createObjectURL(typed);
        setBlobUrl(objectUrl);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url]);

  if (loading) {
    return (
      <div className="flex min-h-[calc(100vh-12rem)] flex-col items-center justify-center gap-3 px-4 py-10">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Loading PDF…</p>
      </div>
    );
  }

  if (failed || !blobUrl) {
    return (
      <div className="flex min-h-[calc(100vh-12rem)] flex-col items-center justify-center gap-4 px-4 py-10 text-center">
        <FileText className="h-12 w-12 text-muted-foreground opacity-60" />
        <p className="max-w-sm text-sm text-muted-foreground">
          Could not preview this PDF here. Open it in a new tab.
        </p>
        <Button
          type="button"
          className="rounded-xl"
          onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
        >
          <ExternalLink className="mr-2 h-4 w-4" />
          Open PDF
        </Button>
      </div>
    );
  }

  return (
    <div className="relative min-h-[calc(100vh-12rem)] w-full bg-background">
      {/* object/embed renders more reliably than iframe on mobile Safari */}
      <object
        data={`${blobUrl}#toolbar=1&navpanes=0`}
        type="application/pdf"
        aria-label={fileName}
        className="min-h-[calc(100vh-12rem)] w-full border-0"
      >
        <iframe
          title={fileName}
          src={`${blobUrl}#toolbar=1&navpanes=0`}
          className="min-h-[calc(100vh-12rem)] w-full border-0 bg-background"
        />
      </object>
    </div>
  );
}

export function DocumentPreviewBody({ url, fileName }: { url: string; fileName: string }) {
  const kind = documentPreviewKind(fileName);

  if (kind === 'pdf') {
    return <PdfPreview url={url} fileName={fileName} />;
  }

  if (kind === 'image') {
    return (
      <div className="flex justify-center p-3 sm:p-6">
        <img
          src={url}
          alt={fileName}
          className="max-h-[calc(100vh-12rem)] max-w-full rounded-md object-contain"
        />
      </div>
    );
  }

  if (kind === 'video') {
    return <FastVideoPreview url={url} fileName={fileName} />;
  }

  if (kind === 'audio') {
    return (
      <div className="flex justify-center p-6">
        <audio src={url} controls className="w-full max-w-md" />
      </div>
    );
  }

  if (kind === 'text') {
    return <DocumentTextPreview url={url} fileName={fileName} />;
  }

  return (
    <div className="space-y-3 px-4 py-10 text-center">
      <FileText className="mx-auto h-12 w-12 text-muted-foreground opacity-60" />
      <p className="text-sm text-muted-foreground">
        No inline preview for this file type. Open in a new tab or download.
      </p>
    </div>
  );
}
