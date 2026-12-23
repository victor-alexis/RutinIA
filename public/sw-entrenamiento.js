/* Trabajador exclusivo de los avisos de entrenamiento de RutinIA. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const id = event.notification.data && event.notification.data.registroId;
  const url = new URL('/', self.location.origin);
  if (typeof id === 'string' && id.length <= 200) url.searchParams.set('reanudarSesion', id);
  event.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const ventana = ventanas.find((cliente) => new URL(cliente.url).origin === url.origin);
    if (ventana) {
      await ventana.navigate(url.href);
      return ventana.focus();
    }
    return self.clients.openWindow(url.href);
  })());
});
