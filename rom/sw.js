/* 도수 치료 — ROM 측정 PWA Service Worker (v1)
   - 이 파일은 /sugyeong-motion-check/rom/ 폴더 전용이라 scope도 이 폴더 안으로 한정됩니다.
   - 앱 셸(index.html, manifest.json, 아이콘)만 캐시합니다.
   - HTML(index.html, ./)과 페이지 이동(navigation)은 network-first:
     새 버전이 올라오면 홈 화면 아이콘 앱에서도 바로 반영되고, 오프라인이면 캐시를 보여 줍니다.
   - MediaPipe CDN 등 외부 요청은 network-first로 그대로 통과시키며 캐시하지 않습니다.
   - 새 버전 설치는 skipWaiting으로 바로 활성화하고, activate에서 이전 캐시를 지운 뒤 clients.claim()으로 즉시 제어합니다.
*/
const CACHE_NAME = 'dosu-rom-v1';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

function isHTMLRequest(req, url) {
  if (req.mode === 'navigate') return true;
  const p = url.pathname;
  return p.endsWith('/') || p.endsWith('/index.html');
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // 외부 요청(MediaPipe CDN·모델 등): network-first 통과, 캐시하지 않음
  if (url.origin !== self.location.origin) {
    event.respondWith(
      fetch(req).catch(() => caches.match(req).then((r) => r || Response.error()))
    );
    return;
  }

  // HTML(index.html, ./) · 페이지 이동: network-first → 최신 index.html 자동 반영, 오프라인 시 캐시
  if (isHTMLRequest(req, url)) {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put('./index.html', copy.clone());
              cache.put('./', copy);
            }).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match('./index.html')
            .then((r) => r || caches.match('./'))
            .then((r) => r || Response.error())
        )
    );
    return;
  }

  // 같은 출처 정적 파일: cache-first + 백그라운드 갱신
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached || Response.error());
      return cached || network;
    })
  );
});
