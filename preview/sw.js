/* MirstarFood ERP 알림용 서비스 워커 (1안, 2안 공용). 화면 파일은 저장하지 않고 알림만 다룹니다. */
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener("push", function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : "" }; }
  var scope = self.registration.scope;
  e.waitUntil(self.registration.showNotification(d.title || "MirstarFood ERP", {
    body: d.body || "",
    tag: d.tag || undefined,
    renotify: !!d.tag,
    icon: scope + "assets/icon-192.png",
    badge: scope + "assets/icon-192.png",
    data: { url: d.url || scope },
    vibrate: [180, 80, 180]
  }));
});

self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var url = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  var app = url.split("#")[0];
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.split("#")[0] === app && "focus" in c) {
        c.postMessage({ erpNav: url.split("#")[1] || "" });
        return c.focus();
      }
    }
    return self.clients.openWindow(url);
  }));
});
