import { ENV } from '@/lib/env';

export type DocumentPreviewKind = 'pdf' | 'image' | 'video' | 'audio' | 'text' | 'none';

type AttachmentMeta = {
  file_type?: string | null;
  file_name?: string | null;
};

/**
 * Why: `.webm` is used for both voice notes (audio/webm) and screen recordings
 * (video/webm). Prefer MIME; only treat bare `.webm` as audio when the name
 * looks like a voice note — otherwise videos open/download correctly on retest.
 */
export function isAudioAttachmentMeta(att: AttachmentMeta): boolean {
  const mime = String(att.file_type || '').toLowerCase();
  const name = String(att.file_name || '');
  if (mime.startsWith('video/')) return false;
  if (mime.startsWith('audio/')) return true;
  if (/\.(wav|mp3|m4a|ogg)$/i.test(name)) return true;
  if (/\.webm$/i.test(name)) {
    return /voice|audio|recording/i.test(name);
  }
  return false;
}

export function isVideoAttachmentMeta(att: AttachmentMeta): boolean {
  const mime = String(att.file_type || '').toLowerCase();
  const name = String(att.file_name || '');
  if (mime.startsWith('audio/')) return false;
  if (mime.startsWith('video/')) return true;
  if (/\.(mp4|mov|avi|mkv|m4v)$/i.test(name)) return true;
  if (/\.webm$/i.test(name)) {
    return !/voice|audio|recording/i.test(name);
  }
  return false;
}

export function buildAttachmentUrl(filePath: string, fileName?: string): string {
  const apiBaseUrl = ENV.API_URL.replace(/\/$/, '');
  const base = `${apiBaseUrl}/get_attachment.php?path=${encodeURIComponent(filePath)}`;
  return fileName ? `${base}&name=${encodeURIComponent(fileName)}` : base;
}

/**
 * Why: Cross-origin `<a download>` is ignored by browsers, so audio opens and
 * plays. This URL asks the API to send Content-Disposition: attachment.
 */
export function buildAttachmentDownloadUrl(
  filePath: string,
  fileName?: string,
  bugId?: string
): string {
  const url = new URL(buildAttachmentUrl(filePath, fileName));
  url.searchParams.set('download', '1');
  if (bugId) url.searchParams.set('bug_id', bugId);
  return url.toString();
}

function sanitizeDownloadName(fileName?: string): string {
  const cleaned = (fileName || 'download').replace(/[/\\?%*:|"<>]/g, '-').trim();
  return cleaned || 'download';
}

/**
 * Why: Fetch as a blob and save locally so Download never navigates to a
 * playable audio page.
 */
export async function triggerBlobDownload(
  source: string | Blob,
  fileName?: string
): Promise<void> {
  const safeName = sanitizeDownloadName(fileName);
  let objectUrl: string | null = null;
  const blob =
    source instanceof Blob
      ? source
      : await fetchBlobForDownload(source);
  objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = safeName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }, 2000);
}

/**
 * Why: audio.php is public and often answers with ACAO:* on production.
 * Credentialed fetch + wildcard Origin is a hard browser CORS failure.
 */
function isPublicMediaUrl(url: string): boolean {
  try {
    const path = new URL(url, window.location.origin).pathname;
    return /\/audio\.php$/i.test(path);
  } catch {
    return /audio\.php/i.test(url);
  }
}

/**
 * Why: Mobile Safari/Chrome will not inline-render PDFs from
 * get_attachment.php URLs (shows "get_attachment.php" + Open).
 * Fetch as a blob so preview can use a blob: URL with application/pdf.
 */
export async function fetchAttachmentBlob(url: string): Promise<Blob> {
  const token = localStorage.getItem('token');
  const headers: HeadersInit = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  // Public audio: omit credentials first — never trip wildcard + include CORS
  if (isPublicMediaUrl(url)) {
    const anonymous = await fetch(url, {
      method: 'GET',
      credentials: 'omit',
      mode: 'cors',
    });
    if (!anonymous.ok) {
      throw new Error(`Download failed (${anonymous.status})`);
    }
    return anonymous.blob();
  }

  try {
    const withCredentials = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers,
    });
    if (withCredentials.ok) {
      return withCredentials.blob();
    }
  } catch {
    // Cross-origin wildcard CORS rejects credentialed fetches
  }

  const anonymous = await fetch(url, { method: 'GET', credentials: 'omit' });
  if (!anonymous.ok) {
    throw new Error(`Download failed (${anonymous.status})`);
  }
  return anonymous.blob();
}

async function fetchBlobForDownload(url: string): Promise<Blob> {
  return fetchAttachmentBlob(url);
}

export async function downloadAttachmentFile(
  filePath: string,
  fileName?: string,
  bugId?: string
): Promise<void> {
  const url = buildAttachmentDownloadUrl(filePath, fileName, bugId);
  await triggerBlobDownload(url, fileName);
}

export function buildDocumentPreviewPagePath(
  role: string,
  options: { filePath: string; fileName: string; returnTo?: string }
): string {
  const params = new URLSearchParams({
    path: options.filePath,
    name: options.fileName,
  });

  if (options.returnTo) {
    params.set('return', options.returnTo);
  }

  return `/${role}/document?${params.toString()}`;
}

export function documentPreviewKind(fileName: string): DocumentPreviewKind {
  const base = fileName.split(/[/\\]/).pop()?.toLowerCase() || '';
  const ext = base.includes('.') ? base.split('.').pop()! : '';

  // Why: Dotfiles and multi-suffix env/config names (.env, .env.local, backend.env)
  // must preview as text — they are not a separate binary type.
  if (
    base === '.env' ||
    base.startsWith('.env.') ||
    base.endsWith('.env') ||
    base.endsWith('.env.local') ||
    base.endsWith('.env.example') ||
    base.endsWith('.env.development') ||
    base.endsWith('.env.production') ||
    base === 'dockerfile' ||
    base === 'makefile' ||
    base === 'procfile' ||
    base === 'gitignore' ||
    base === '.gitignore' ||
    base === 'gitattributes' ||
    base === '.gitattributes'
  ) {
    return 'text';
  }

  if (ext === 'pdf') return 'pdf';
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'].includes(ext)) return 'image';
  if (['mp4', 'webm', 'mov', 'avi', 'mkv', 'm4v'].includes(ext)) return 'video';
  if (['mp3', 'wav', 'ogg', 'm4a'].includes(ext)) return 'audio';
  if (
    [
      'txt',
      'csv',
      'log',
      'md',
      'json',
      'xml',
      'html',
      'htm',
      'yaml',
      'yml',
      'js',
      'ts',
      'tsx',
      'jsx',
      'css',
      'scss',
      'sql',
      'env',
      'ini',
      'conf',
      'config',
      'properties',
      'toml',
      'sh',
      'bash',
      'zsh',
      'php',
      'py',
      'rb',
      'go',
      'rs',
      'java',
      'kt',
      'swift',
      'c',
      'h',
      'cpp',
      'hpp',
      'dart',
      'vue',
      'svelte',
      'gitignore',
      'dockerignore',
      'editorconfig',
      'nft',
      'map',
    ].includes(ext)
  ) {
    return 'text';
  }
  return 'none';
}
