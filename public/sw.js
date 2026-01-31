self.addEventListener('install', () => {
  console.log('Service Worker installed');
});

self.addEventListener('fetch', () => {
  // chưa cache gì cũng được
});
