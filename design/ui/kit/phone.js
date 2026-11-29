// Mockup chrome shared by every screen: the Android status bar and gesture bar, and the prototype hooks.
// <body class="phone" data-time="10:42" data-signal="none" data-tone="light"> (tone light = paper icons over a dark view)
// Any element with data-go="<screen>" is a hotspot: inside design/prototype/ it asks the player to open that screen.
(function () {
  const b = document.body;
  const d = b.dataset;
  const light = d.tone === "light";
  const bars = d.signal === "none"
    ? '<svg width="18" height="14" viewBox="0 0 18 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 12v-1M6 12V9M10 12V6M14 12V3" opacity=".45"/><path d="M1.5 1.5l15 11"/></svg>'
    : '<svg width="18" height="14" viewBox="0 0 18 14" fill="currentColor"><rect x="1" y="10" width="3" height="3" rx=".6"/><rect x="5.5" y="7" width="3" height="6" rx=".6"/><rect x="10" y="4" width="3" height="9" rx=".6"/><rect x="14.5" y="1" width="3" height="12" rx=".6"/></svg>';
  const battery = '<svg width="24" height="14" viewBox="0 0 24 14" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="1" y="2" width="19" height="10" rx="2.5"/><rect x="3" y="4" width="13" height="6" rx="1.2" fill="currentColor" stroke="none"/><path d="M22 5.5v3" stroke-linecap="round"/></svg>';
  const status = document.createElement("div");
  status.className = `status${light ? " is-light" : ""}`;
  status.innerHTML = `<span>${d.time || "10:42"}</span><span class="status__icons">${bars}${battery}</span>`;
  const gesture = document.createElement("div");
  gesture.className = `gesture${light ? " is-light" : ""}`;
  b.append(status, gesture);

  const inPrototype = window.parent !== window;
  if (!inPrototype) return;
  document.addEventListener("click", (e) => {
    const hot = e.target.closest("[data-go]");
    if (hot) { e.preventDefault(); window.parent.postMessage({ go: hot.dataset.go }, "*"); }
  });
  document.addEventListener("keydown", (e) => window.parent.postMessage({ key: e.key }, "*"));
  window.addEventListener("message", (e) => {
    if (e.data && "hotspots" in e.data) b.classList.toggle("show-hotspots", !!e.data.hotspots);
  });
})();
