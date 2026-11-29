// The UI icon set: monoline, 24 × 24 grid, 2 dp stroke, round caps and joins, drawn in currentColor.
// Usage in a mockup: <i class="icon" data-icon="journal"></i>; this script swaps each one for inline SVG.
// It also adds the notebook's ink filters to the page: #ink (outlines, fills' edges) and #ink-fine (icons), a slight
// hand-drawn waver that ui.css applies to strokes only, never to text.
// In the app these are react-native-svg components with the same paths (see DESIGN.md → Iconography).
(function () {
  const defs = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  defs.setAttribute("width", "0");
  defs.setAttribute("height", "0");
  defs.setAttribute("aria-hidden", "true");
  defs.style.position = "absolute";
  defs.innerHTML =
    '<filter id="ink" x="-6%" y="-6%" width="112%" height="112%"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="2.4" xChannelSelector="R" yChannelSelector="G"/></filter>' +
    '<filter id="ink-fine" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="1" seed="9"/><feDisplacementMap in="SourceGraphic" scale="1.1" xChannelSelector="R" yChannelSelector="G"/></filter>';
  document.body.prepend(defs);
  const P = {
    journal: '<path d="M5 4.5h10.5a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h10.5"/><path d="M9 8.5h5.5"/>',
    look: '<path d="M2.5 12s3.6-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.6 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    walk: '<path d="M8.6 3.5c1.7 0 2.6 1.8 2.4 4.3-.2 2.3-1.1 3.7-2.6 3.7S6 10.3 6 8.3c0-2.6 1-4.8 2.6-4.8z"/><path d="M6.8 14.2l3.4.4-.3 2.6a1.7 1.7 0 0 1-3.4-.4z"/><path d="M15.4 7.5c1.6 0 2.6 2.2 2.6 4.8 0 2-1 3.2-2.4 3.2s-2.4-1.4-2.6-3.7c-.2-2.5.7-4.3 2.4-4.3z"/><path d="M13.8 18.6l3.4-.4.3 2.6a1.7 1.7 0 0 1-3.4.4z"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    back: '<path d="M19 12H5.5M11 6l-6 6 6 6"/>',
    next: '<path d="M5 12h13.5M13 6l6 6-6 6"/>',
    profile: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.9-3.9 3.8-6 7.5-6s6.6 2.1 7.5 6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><path d="M12 7.6v.2"/>',
    offlineReady: '<path d="M4 18v-1.5M8.5 18v-4.5M13 18v-7"/><path d="M15.5 6.5l2.2 2.2 4-4.2"/>',
    noSignal: '<path d="M4 18v-1.5M8.5 18v-4.5M13 18v-7M17.5 18V7"/><path d="M3 4l18 16"/>',
    develop: '<path d="M12 3c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7z"/><path d="M19 15.5c.25 1.6.9 2.25 2.5 2.5-1.6.25-2.25.9-2.5 2.5-.25-1.6-.9-2.25-2.5-2.5 1.6-.25 2.25-.9 2.5-2.5z"/>',
    retry: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4v4.5H15"/>',
    hex: '<path d="M7.5 4.5h9L21 12l-4.5 7.5h-9L3 12z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    eyeUp: '<path d="M2.5 14s3.6-5.5 9.5-5.5 9.5 5.5 9.5 5.5-3.6 5.5-9.5 5.5S2.5 14 2.5 14z"/><circle cx="12" cy="14" r="2.5"/><path d="M12 2.5v3.2M9.8 4.4L12 2.5l2.2 1.9"/>',
    tell: '<path d="M4 5.5h16v10H11l-4.5 3.5V15.5H4z"/><path d="M8 10.5h8"/>',
    map: '<path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z"/><path d="M9 4.5v13M15 6.5v13"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    waypoints: '<path d="M12 2l1.7 5.9 3.4-1-1 3.4L22 12l-5.9 1.7 1 3.4-3.4-1L12 22l-1.7-5.9-3.4 1 1-3.4L2 12l5.9-1.7-1-3.4 3.4 1z"/>',
    trophy: '<path d="M7.5 4.5h9V9a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 6.5H5.5a2.5 2.5 0 0 0 2.6 3.6M16.5 6.5h2a2.5 2.5 0 0 1-2.6 3.6"/><path d="M12 13.5V17M9 20h6M10 17h4"/>',
    shop: '<path d="M4 9.5 5.5 4.5h13L20 9.5"/><path d="M4 9.5a2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0"/><path d="M5.5 12v7.5h13V12"/><path d="M10 19.5V15h4v4.5"/>',
  };
  const svg = (name) =>
    `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ""}</svg>`;
  for (const i of document.querySelectorAll("i[data-icon]")) i.innerHTML = svg(i.dataset.icon);
  window.ICON_NAMES = Object.keys(P);
})();
