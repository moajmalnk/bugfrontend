// Firebase Cloud Messaging — must live in the main SW for reliable Chrome desktop push
importScripts('https://www.gstatic.com/firebasejs/11.7.3/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.7.3/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyCO46rN862Idvm5HHOvRBTey54SrZqjM-s",
  authDomain: "bugricer.firebaseapp.com",
  projectId: "bugricer",
  storageBucket: "bugricer.firebasestorage.app",
  messagingSenderId: "742715767753",
  appId: "1:742715767753:web:401e4d96371031323ac618",
  measurementId: "G-5F87RVVBXW"
});

const fcmMessaging = firebase.messaging();

// Firebase's pushsubscriptionchange handler reads swRegistration.pushManager, which the SW build
// never assigns — without this a revoked/rotated subscription throws "reading 'pushManager'".
if (fcmMessaging._delegate && !fcmMessaging._delegate.swRegistration) {
  fcmMessaging._delegate.swRegistration = self.registration;
}

function fcmToAbsoluteUrl(url) {
  if (!url) {
    return self.location.origin + '/';
  }
  if (/^https?:\/\//i.test(url)) {
    return url;
  }
  return self.location.origin + (url.charAt(0) === '/' ? url : '/' + url);
}

function isHolidaySeasonIst() {
  var ist = new Date(Date.now() + 19800000);
  return ist.getUTCMonth() === 11 && ist.getUTCDate() >= 15 && ist.getUTCDate() <= 31;
}

function fcmResolveNotificationPayload(payload) {
  const data = payload && payload.data ? payload.data : {};
  const notification = payload && payload.notification ? payload.notification : {};
  const defaultIcon = isHolidaySeasonIst()
    ? '/seasonal-icons/notification-icon.png'
    : '/notification-icon.png';

  return {
    title: data.title || notification.title || 'BugRicer',
    body: data.body || notification.body || 'You have a new update.',
    url: fcmToAbsoluteUrl(data.click_action || data.url || '/notifications'),
    image: data.image || notification.image || '',
    icon: data.icon || fcmToAbsoluteUrl(defaultIcon),
    badge: data.badge || fcmToAbsoluteUrl('/notification-badge-96.png'),
    tag: data.tag || ('bugricer-' + (data.bug_id || data.notification_id || Date.now())),
    unreadCount: Number(data.unread_count || 0),
    bugId: data.bug_id || '',
  };
}

function fcmBuildActions(data) {
  const entity = (data && (data.entity_type || data.type) || '').toLowerCase();
  const labels = {
    bug: 'View Bug',
    bug_created: 'View Bug',
    new_bug: 'View Bug',
    fix: 'View Bug',
    bug_fixed: 'View Bug',
    update: 'View Update',
    update_created: 'View Update',
    new_update: 'View Update',
    project: 'View Project',
    project_created: 'View Project',
    task: 'View Task',
    task_created: 'View Task',
    meet: 'Join Meet',
    meet_created: 'Join Meet',
    doc: 'Open Doc',
    doc_created: 'Open Doc',
    sheet: 'Open Sheet',
    sheet_created: 'Open Sheet',
    work_update: 'Open',
    work_check_in: 'View User',
    work_break: 'View User',
    overtime: 'Review OT',
    feedback: 'View Feedback',
    message: 'Open Chat',
    user: 'View User',
    user_registered: 'View User',
  };

  return [
    { action: 'view', title: labels[entity] || 'Open' },
    { action: 'dismiss', title: 'Dismiss' },
  ];
}

fcmMessaging.onBackgroundMessage(function (payload) {
  const resolved = fcmResolveNotificationPayload(payload);
  const data = payload && payload.data ? payload.data : {};

  const options = {
    body: resolved.body,
    icon: resolved.icon,
    badge: resolved.badge,
    tag: resolved.tag,
    renotify: true,
    requireInteraction: true,
    vibrate: [120, 60, 120],
    data: {
      url: resolved.url,
      bugId: resolved.bugId,
    },
    actions: fcmBuildActions(data),
  };

  if (resolved.image) {
    options.image = resolved.image;
  }

  const badgeApi = self.registration && typeof self.registration.setAppBadge === 'function';
  if (badgeApi && resolved.unreadCount > 0) {
    self.registration.setAppBadge(resolved.unreadCount).catch(function () {});
  }

  return self.registration.showNotification(resolved.title, options);
});

function fcmOpenTargetUrl(targetUrl) {
  const absoluteUrl = fcmToAbsoluteUrl(targetUrl);

  return clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (windowClients) {
    for (let i = 0; i < windowClients.length; i += 1) {
      const client = windowClients[i];
      if (client.url && client.url.indexOf(self.location.origin) === 0 && 'focus' in client) {
        if ('navigate' in client) {
          return client.navigate(absoluteUrl).then(function (navigated) {
            return (navigated || client).focus();
          });
        }
        return client.focus().then(function () {
          client.postMessage({ type: 'BUGRICER_NOTIFICATION_NAV', url: absoluteUrl });
          return client;
        });
      }
    }

    if (clients.openWindow) {
      return clients.openWindow(absoluteUrl);
    }
    return undefined;
  });
}

self.addEventListener('notificationclick', function (event) {
  const action = event.action || 'view';
  const notificationData = (event.notification && event.notification.data) || {};
  const targetUrl = notificationData.url || '/notifications';

  event.notification.close();

  if (action === 'dismiss') {
    return;
  }

  event.waitUntil(fcmOpenTargetUrl(targetUrl));
});

// Stable per deploy — must NOT use new Date() here (causes endless SW updates + page reload loops).
// Keep in sync with public/version.json when you bump releases.
const APP_CACHE_VERSION = '1.0.31';
const CACHE_SUFFIX = APP_CACHE_VERSION.replace(/[^a-zA-Z0-9._-]/g, '-');
const CACHE_NAME = `bugricer-v${CACHE_SUFFIX}`;
const STATIC_CACHE = `bugricer-static-v${CACHE_SUFFIX}`;
const DYNAMIC_CACHE = `bugricer-dynamic-v${CACHE_SUFFIX}`;

// Define cacheable resources with strategic priorities
const CRITICAL_RESOURCES = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.ico',
  '/favicon-light.png',
  '/favicon-dark.png',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-192.png',
  '/icon-maskable-512.png',
  '/notification-icon.png',
  '/notification-badge.png',
  '/notification-icon-96.png',
  '/notification-badge-96.png',
  '/apple-touch-icon.png',
  '/seasonal-icons/manifest.json',
  '/seasonal-icons/favicon-light.png',
  '/seasonal-icons/favicon-dark.png',
  '/seasonal-icons/icon-192.png',
  '/seasonal-icons/icon-512.png',
  '/seasonal-icons/icon-maskable-192.png',
  '/seasonal-icons/icon-maskable-512.png',
  '/seasonal-icons/notification-icon.png',
  '/seasonal-icons/apple-touch-icon.png',
  '/404.mp4',
];

const STATIC_RESOURCES = [
  '/placeholder.svg',
  '/version.json',
];

// URLs that should never be cached
const EXCLUDE_FROM_CACHE = [
  '/api/',
  '/br-api/',
  'chrome-extension://',
  'moz-extension://',
  'safari-extension://',
  'ms-browser-extension://',
  // Dev servers and hot-reload endpoints (Vite/React Refresh)
  'http://localhost:8080',
  'http://localhost:3000',
  'http://localhost:5173',
  'http://127.0.0.1:8080',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5173',
  '/@vite/client',
  '/@react-refresh',
  '/src/',
  '/client',
  'sockjs-node/',
  '/hot-update',
  '.hot-update.',
  '/assets/',
  'accounts.google.com', // Never cache Google OAuth requests
  // Third-party players / CDNs — SW must not re-fetch these (CORS / status 0)
  'youtube.com',
  'youtube-nocookie.com',
  'youtu.be',
  'ytimg.com',
  'googlevideo.com',
  'ggpht.com',
  'instagram.com',
  'cdninstagram.com',
  'facebook.com',
  'fbcdn.net',
];

/**
 * Only same-origin app traffic should be handled by this SW.
 * Cross-origin scripts (YouTube iframe_api, widgetapi, etc.) must bypass entirely.
 */
function isSameOriginRequest(request) {
  try {
    return new URL(request.url).origin === self.location.origin;
  } catch {
    return false;
  }
}

/**
 * Check if URL should be cached
 * Professional filtering to prevent caching issues
 */
function shouldCache(request) {
  if (!isSameOriginRequest(request)) {
    return false;
  }

  const urlString = request.url;
  const url = new URL(urlString);

  // Exclude unsupported schemes and development resources
  for (const exclude of EXCLUDE_FROM_CACHE) {
    if (urlString.includes(exclude)) {
      return false;
    }
  }

  // Never intercept localhost dev server requests (including Vite client)
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.port === '8080' || url.port === '3000' || url.port === '5173') {
    return false;
  }
  
  // Never cache Vite client module or any client.* files
  if (url.pathname.includes('/client') || url.pathname.includes('@vite/client') || url.pathname.includes('@react-refresh')) {
    return false;
  }
  
  // Never cache Google OAuth endpoints
  if (url.hostname.includes('google.com') || url.hostname.includes('googleapis.com')) {
    return false;
  }

  // Only cache HTTP/HTTPS requests
  return url.protocol === 'http:' || url.protocol === 'https:';
}

/**
 * Professional cache strategy with fallbacks
 */
function getCacheStrategy(request) {
  const url = new URL(request.url);
  
  // API requests: Network First (fresh data preferred)
  if (url.pathname.includes('/api/') || url.pathname.includes('/br-api/')) {
    return 'networkFirst';
  }
  
  // Static assets: Cache First (performance optimized)
  if (url.pathname.match(/\.(js|css|png|jpg|jpeg|gif|svg|ico|woff|woff2|mp4|webm)$/)) {
    return 'cacheFirst';
  }
  
  // HTML pages: Stale While Revalidate (balanced approach)
  return 'staleWhileRevalidate';
}

// Install event - Cache critical resources
self.addEventListener('install', event => {
  // console.log('[ServiceWorker] Installing...');
  
  event.waitUntil(
    Promise.all([
      // Cache critical resources immediately
      caches.open(STATIC_CACHE).then(cache => {
        // console.log('[ServiceWorker] Caching critical resources');
        return cache.addAll(CRITICAL_RESOURCES);
      }),
      // Cache static resources
      caches.open(STATIC_CACHE).then(cache => {
        return cache.addAll(STATIC_RESOURCES).catch(err => {
          // console.warn('[ServiceWorker] Some static resources failed to cache:', err);
        });
      }),
    ]).then(() => {
      // console.log('[ServiceWorker] Installation complete');
      // Force activation of new service worker
      return self.skipWaiting();
    }).catch(err => {
      // console.error('[ServiceWorker] Installation failed:', err);
    })
  );
});

// Activate event - Clean up old caches
self.addEventListener('activate', event => {
  // console.log('[ServiceWorker] Activating...');
  
  event.waitUntil(
    caches.keys().then(cacheNames => {
      const validCaches = [CACHE_NAME, STATIC_CACHE, DYNAMIC_CACHE];
      
      return Promise.all(
        cacheNames.map(cacheName => {
          // Delete any cache that doesn't match current version
          if (!validCaches.includes(cacheName)) {
            // console.log('[ServiceWorker] Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => {
      // console.log('[ServiceWorker] Activation complete');
      // Take control of all pages immediately
      return self.clients.claim();
    }).then(() => {
      // Notify all clients about the update
      return self.clients.matchAll().then(clients => {
        clients.forEach(client => {
          client.postMessage({
            type: 'SW_UPDATED',
            version: CACHE_NAME
          });
        });
      });
    })
  );
});

// Web Share Target — keep in sync with src/lib/shareTargetStorage.ts
const SHARE_TARGET_DB_NAME = 'bugricer-share-target';
const SHARE_TARGET_DB_VERSION = 1;
const SHARE_TARGET_STORE = 'pending';
const SHARE_TARGET_KEY = 'current';
const MAX_SHARE_FILE_BYTES = 25 * 1024 * 1024;

function openShareTargetDb() {
  return new Promise(function (resolve, reject) {
    const request = indexedDB.open(SHARE_TARGET_DB_NAME, SHARE_TARGET_DB_VERSION);
    request.onerror = function () {
      reject(request.error || new Error('share DB open failed'));
    };
    request.onupgradeneeded = function () {
      const db = request.result;
      if (!db.objectStoreNames.contains(SHARE_TARGET_STORE)) {
        db.createObjectStore(SHARE_TARGET_STORE);
      }
    };
    request.onsuccess = function () {
      resolve(request.result);
    };
  });
}

function shareTargetIdbPut(db, key, value) {
  return new Promise(function (resolve, reject) {
    const tx = db.transaction(SHARE_TARGET_STORE, 'readwrite');
    const store = tx.objectStore(SHARE_TARGET_STORE);
    const request = store.put(value, key);
    request.onerror = function () {
      reject(request.error || new Error('share IDB put failed'));
    };
    request.onsuccess = function () {
      resolve();
    };
  });
}

function shareTargetIdbGet(db, key) {
  return new Promise(function (resolve, reject) {
    const tx = db.transaction(SHARE_TARGET_STORE, 'readonly');
    const store = tx.objectStore(SHARE_TARGET_STORE);
    const request = store.get(key);
    request.onerror = function () {
      reject(request.error || new Error('share IDB get failed'));
    };
    request.onsuccess = function () {
      resolve(request.result);
    };
  });
}

function dedupeShareFiles(files) {
  const seen = new Set();
  const result = [];
  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const key = file.name + ':' + file.lastModified + ':' + file.buffer.byteLength;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(file);
  }
  return result;
}

async function persistShareTargetPayload(formData) {
  const title = String(formData.get('title') || '');
  const text = String(formData.get('text') || '');
  const url = String(formData.get('url') || '');
  const files = [];
  const mediaEntries = formData.getAll('media');

  for (let i = 0; i < mediaEntries.length; i += 1) {
    const entry = mediaEntries[i];
    if (!entry || typeof entry.arrayBuffer !== 'function') {
      continue;
    }
    const buffer = await entry.arrayBuffer();
    if (buffer.byteLength > MAX_SHARE_FILE_BYTES) {
      continue;
    }
    files.push({
      name: entry.name || ('shared-' + (i + 1)),
      type: entry.type || 'application/octet-stream',
      lastModified: entry.lastModified || Date.now(),
      buffer: buffer,
    });
  }

  const db = await openShareTargetDb();
  try {
    const existing = await shareTargetIdbGet(db, SHARE_TARGET_KEY);
    const mergedFiles = dedupeShareFiles([].concat(existing && existing.files ? existing.files : [], files));
    const textParts = [];
    if (existing && existing.text) textParts.push(String(existing.text).trim());
    if (text) textParts.push(text.trim());

    const payload = {
      id: String(Date.now()) + '-' + Math.random().toString(36).slice(2),
      title: (title || (existing && existing.title) || '').trim(),
      text: textParts.filter(Boolean).join('\n\n'),
      url: (url || (existing && existing.url) || '').trim(),
      files: mergedFiles,
      createdAt: Date.now(),
    };

    await shareTargetIdbPut(db, SHARE_TARGET_KEY, payload);
    return payload.id;
  } finally {
    db.close();
  }
}

async function handleShareTarget(request) {
  let shareId = '';
  try {
    const formData = await request.formData();
    shareId = await persistShareTargetPayload(formData);
  } catch (err) {
    // Still redirect so the user lands on the bug form even if storage fails
  }

  const sid = shareId ? ('&sid=' + encodeURIComponent(shareId)) : '';
  const redirectUrl = self.location.origin + '/bugs/new?shared=1' + sid;
  return Response.redirect(redirectUrl, 303);
}

// Fetch event - Professional caching strategies
self.addEventListener('fetch', event => {
  const requestUrl = new URL(event.request.url);

  if (
    event.request.method === 'POST' &&
    requestUrl.origin === self.location.origin &&
    requestUrl.pathname.replace(/\/$/, '') === '/share-target'
  ) {
    event.respondWith(handleShareTarget(event.request));
    return;
  }

  if (
    event.request.method === 'GET' &&
    requestUrl.origin === self.location.origin &&
    requestUrl.pathname.replace(/\/$/, '') === '/share-target'
  ) {
    event.respondWith(Response.redirect(self.location.origin + '/bugs/new?shared=1', 302));
    return;
  }

  // Never intercept cross-origin traffic (YouTube, social embeds, CDNs, etc.)
  if (!isSameOriginRequest(event.request)) {
    return;
  }

  // Skip non-cacheable requests early
  if (!shouldCache(event.request)) {
    // Let the request pass through without SW interference
    return;
  }
  
  // Always prefer network for SPA navigations; fall back to cache when offline
  if (event.request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(event.request);
          if (networkResponse && networkResponse.ok) {
            const cache = await caches.open(DYNAMIC_CACHE);
            cache.put(event.request, networkResponse.clone()).catch(() => {});
            return networkResponse;
          }
          throw new Error(`Navigation fetch failed: ${networkResponse?.status}`);
        } catch (error) {
          const cached = await caches.match(event.request);
          if (cached) return cached;
          const fallback = await caches.match('/index.html');
          if (fallback) return fallback;
          return new Response('Offline', {
            status: 503,
            statusText: 'Service Unavailable',
            headers: { 'Content-Type': 'text/plain' },
          });
        }
      })()
    );
    return;
  }
  
  // Special handling for JavaScript modules to prevent MIME type issues
  if (event.request.url.includes('.js') && event.request.destination === 'script') {
    event.respondWith(handleJavaScriptModule(event.request));
    return;
  }
  
  const strategy = getCacheStrategy(event.request);
  
  switch (strategy) {
    case 'networkFirst':
      event.respondWith(networkFirst(event.request));
      break;
    case 'cacheFirst':
      event.respondWith(cacheFirst(event.request));
      break;
    case 'staleWhileRevalidate':
      event.respondWith(staleWhileRevalidate(event.request));
      break;
    default:
      event.respondWith(networkFirst(event.request));
  }
});

/**
 * Special handler for JavaScript modules to prevent MIME type issues
 */
async function handleJavaScriptModule(request) {
  try {
    // Always try network first for JS modules to get latest version
    const networkResponse = await fetch(request);
    
    if (networkResponse.ok) {
      // Ensure proper MIME type
      const headers = new Headers(networkResponse.headers);
      headers.set('Content-Type', 'application/javascript; charset=utf-8');
      
      const response = new Response(networkResponse.body, {
        status: networkResponse.status,
        statusText: networkResponse.statusText,
        headers: headers
      });
      
      // Cache the response for future use
      const cache = await caches.open(STATIC_CACHE);
      cache.put(request, response.clone()).catch(err => {
        // console.warn('[ServiceWorker] Failed to cache JS module:', err);
      });
      
      return response;
    }
    
    throw new Error(`Network response not ok: ${networkResponse.status}`);
  } catch (error) {
    // console.warn('[ServiceWorker] Network failed for JS module, trying cache:', error);
    
    // Fall back to cache
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      // Ensure cached response has proper MIME type
      const headers = new Headers(cachedResponse.headers);
      headers.set('Content-Type', 'application/javascript; charset=utf-8');
      
      return new Response(cachedResponse.body, {
        status: cachedResponse.status,
        statusText: cachedResponse.statusText,
        headers: headers
      });
    }
    
    throw error;
  }
}

/**
 * Network First Strategy - For API calls and dynamic content
 */
async function networkFirst(request) {
  try {
    const networkResponse = await fetch(request);
    
    // Cache successful responses
    if (networkResponse.ok && shouldCache(request)) {
      const cache = await caches.open(DYNAMIC_CACHE);
      cache.put(request, networkResponse.clone()).catch(err => {
        // console.warn('[ServiceWorker] Failed to cache response:', err);
      });
    }
    
    return networkResponse;
  } catch (error) {
    // console.warn('[ServiceWorker] Network failed, trying cache:', error);
    
    // Fall back to cache
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }
    
    // Last resort: Return offline page for navigation requests
    if (request.mode === 'navigate') {
      return caches.match('/') || new Response('Offline', { 
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'text/plain' }
      });
    }
    
    throw error;
  }
}

/**
 * Cache First Strategy - For static assets
 */
async function cacheFirst(request) {
  const cachedResponse = await caches.match(request);
  
  if (cachedResponse) {
    return cachedResponse;
  }
  
  try {
    const networkResponse = await fetch(request);
    
    if (networkResponse.ok && shouldCache(request)) {
      const cache = await caches.open(STATIC_CACHE);
      cache.put(request, networkResponse.clone()).catch(err => {
        // console.warn('[ServiceWorker] Failed to cache static resource:', err);
      });
    }
    
    return networkResponse;
  } catch (error) {
    // console.error('[ServiceWorker] Failed to fetch static resource:', error);
    throw error;
  }
}

/**
 * Stale While Revalidate Strategy - For HTML pages
 */
async function staleWhileRevalidate(request) {
  const cachedResponse = await caches.match(request);

  // Skip Google CSP requests to avoid conflicts
  if (request.url.includes('csp.withgoogle.com') || request.url.includes('accounts.google.com')) {
    return cachedResponse || new Response('Skipped CSP request', { status: 200 });
  }

  // Always fetch from network to update cache
  const networkPromise = fetch(request, {
    mode: 'cors',
    credentials: 'omit'
  })
    .then(response => {
      if (response && response.ok && shouldCache(request)) {
        const cache = caches.open(DYNAMIC_CACHE);
        cache.then(c => c.put(request, response.clone())).catch(() => {});
      }
      return response;
    })
    .catch(() => null);

  // Return cached version immediately if available; otherwise wait for network;
  // if both unavailable, fall back to a direct fetch to ensure a valid Response
  const result = cachedResponse || (await networkPromise);
  if (result) return result;

  try {
    return await fetch(request);
  } catch (e) {
    // As a final fallback for navigation requests, show simple offline response
    if (request.mode === 'navigate') {
      return new Response('Offline', {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'text/plain' }
      });
    }
    // If not navigation, return a basic 504 response
    return new Response('Gateway Timeout', { status: 504 });
  }
}

// Handle messages from main thread
self.addEventListener('message', event => {
  const { type, payload } = event.data || {};
  
  switch (type) {
    case 'SKIP_WAITING':
      self.skipWaiting();
      break;
      
    case 'GET_VERSION':
      event.ports[0].postMessage({ version: CACHE_NAME });
      break;
      
    case 'CLEAR_CACHE':
      clearAllCaches().then(() => {
        event.ports[0].postMessage({ success: true });
      }).catch(err => {
        event.ports[0].postMessage({ success: false, error: err.message });
      });
      break;
      
    default:
      // console.log('[ServiceWorker] Unknown message type:', type);
  }
});

/**
 * Utility function to clear all caches
 */
async function clearAllCaches() {
  const cacheNames = await caches.keys();
  return Promise.all(cacheNames.map(name => caches.delete(name)));
}

// Handle unexpected errors
self.addEventListener('error', event => {
  // console.error('[ServiceWorker] Error:', event.error);
});

self.addEventListener('unhandledrejection', event => {
  // console.error('[ServiceWorker] Unhandled promise rejection:', event.reason);
});

// console.log('[ServiceWorker] Script loaded successfully');
