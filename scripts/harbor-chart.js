const atlas = document.querySelector(".atlas");
const panel = atlas.querySelector(".chart-panel");
const panelContent = panel.querySelector(".panel-content");
const main = panel.querySelector(".panel-main");
const footer = panel.querySelector(".panel-footer");
const stop = panel.querySelector(".panel-stop");
const status = atlas.querySelector("#chart-status");
const legend = atlas.querySelector(".legend");
const viewRecord = atlas.querySelector("[data-view-record]");
const closePreview = panel.querySelector("[data-clear-chart]");
const compactChart = matchMedia("(max-width: 760px)");
const routes = [...atlas.querySelectorAll("[data-route]")];
const markers = [...atlas.querySelectorAll(".chart-plane [data-place], .chart-plane [data-vessel], .chart-quick a")];
const placeMarkers = markers.filter(marker => marker.classList.contains("place-marker"));
const destinations = new Set(placeMarkers.map(marker => marker.dataset.place));
const fleet = placeMarkers.find(marker => marker.dataset.place === "fleet");
const ribbonPorts = [...document.querySelectorAll("[data-ribbon-port]")];
const courses = [...document.querySelectorAll("[data-course-link]")];
const loft = atlas.querySelector(".loft-marker");
let previewKey;
let stopKey;
let lastMarker;

function readChartState() {
  const hash = new URLSearchParams(location.hash.slice(1));
  const route = routes.find(line => line.dataset.route === hash.get("vessel"));
  const place = hash.get("place");
  return { vessel: route?.dataset.route, route, place: destinations.has(place) ? place : "", stage: hash.get("stop") || "" };
}

function chartHash({ vessel, place, stage }) {
  const state = new URLSearchParams();
  if (vessel) state.set("vessel", vessel);
  if (place) state.set("place", place);
  if (stage) state.set("stop", stage);
  return state.toString();
}

function fragment(id) {
  return document.getElementById("preview-" + id).content.cloneNode(true);
}

function preserveContext(state) {
  for (const link of panel.querySelectorAll(".panel-main a, .panel-stop a, .panel-footer a")) {
    if (link.matches("[data-place], [data-back-voyage]")) continue;
    const target = new URL(link.href);
    if (target.origin !== location.origin || target.pathname.endsWith("/harbor.html")) continue;
    if (state.vessel) target.searchParams.set("chart", chartHash(state));
    else target.searchParams.delete("chart");
    link.href = target.href;
  }
}

function openHeading() {
  return (stop.hidden ? main : stop).querySelector("h2");
}

function focusRecord() {
  const heading = openHeading();
  if (!heading) return;
  heading.focus({ preventScroll: true });
  if (compactChart.matches) panel.scrollIntoView({ block: "start", behavior: "instant" });
  else heading.scrollIntoView({ block: "nearest" });
}

function returnTarget() {
  const { vessel, place } = readChartState();
  const isVessel = marker => vessel && marker.dataset.vessel === vessel;
  const isPlace = marker => place && !marker.dataset.vessel && marker.dataset.place === place;
  if (lastMarker && (isVessel(lastMarker) || isPlace(lastMarker))) return lastMarker;
  return markers.find(isPlace) || markers.find(isVessel);
}

function restoreFocus(target) {
  (target || atlas).focus({ preventScroll: true });
  (target || atlas).scrollIntoView({ block: "nearest" });
}

function render() {
  const state = readChartState();
  const { vessel, route, place, stage } = state;
  const berth = route?.dataset.berth;
  const ports = route?.dataset.ports.split(" ") || [];
  const selected = Boolean(vessel || place);
  atlas.toggleAttribute("data-has-selection", selected);
  legend.toggleAttribute("data-single-leg", Boolean(route && !berth));
  for (const line of routes) line.toggleAttribute("hidden", line !== route);
  fleet.setAttribute("style", berth || fleet.dataset.position);
  fleet.toggleAttribute("data-at-berth", Boolean(berth));
  for (const marker of markers) {
    const active = marker.dataset.vessel ? marker.dataset.vessel === vessel : marker.dataset.place === place;
    marker.classList.toggle("is-on-route", marker.classList.contains("place-marker") && ports.includes(marker.dataset.place));
    if (active) marker.setAttribute("aria-current", "location");
    else marker.removeAttribute("aria-current");
  }

  const nextPreview = vessel || place;
  const changedPreview = nextPreview !== previewKey;
  if (changedPreview) {
    main.replaceChildren(...(nextPreview ? [fragment(nextPreview)] : []));
    const actions = main.querySelectorAll(".preview-actions, .chart-stops");
    footer.replaceChildren(...actions);
    footer.hidden = !actions.length;
    previewKey = nextPreview;
  }
  const steps = [...footer.querySelectorAll(".chart-stops [data-place]")];
  const activeStep = steps.find(link => link.dataset.place === place && link.dataset.stop === stage);
  for (const step of steps) {
    if (step === activeStep) step.setAttribute("aria-current", "step");
    else step.removeAttribute("aria-current");
  }
  const nextStop = activeStep ? vessel + "--" + place + "--" + activeStep.dataset.stage : vessel && place ? place : null;
  const changedStop = nextStop !== stopKey;
  if (changedStop) {
    stop.replaceChildren(...(nextStop ? [fragment(nextStop)] : []));
    stopKey = nextStop;
  }
  stop.hidden = !nextStop;
  panel.toggleAttribute("data-has-stop", Boolean(nextStop));
  panel.hidden = !selected;
  viewRecord.hidden = !selected;
  legend.hidden = !vessel;
  if (changedPreview || changedStop) panelContent.scrollTop = 0;
  preserveContext(state);

  for (const link of ribbonPorts) link.hash = vessel === "dead-broke" && link.pathname.endsWith("/fleet/index.html") ? "directory" : vessel || "";
  for (const link of courses) link.search = vessel && berth ? "?interest=" + encodeURIComponent(vessel) : "";
  loft.search = vessel && berth ? "?vessel=" + encodeURIComponent(vessel) : "";

  const heading = openHeading();
  status.textContent = heading ? "Selected " + heading.textContent +
    (activeStep ? ", " + activeStep.firstChild.textContent : "") + "." : "Harbor overview.";
  if (selected) viewRecord.textContent = vessel ? "View project preview" : "View destination preview";
  delete document.documentElement.dataset.openingPreview;
}

function dismiss() {
  const target = returnTarget();
  history.pushState(null, "", location.pathname + location.search);
  render();
  restoreFocus(target);
}

closePreview.addEventListener("click", dismiss);
document.addEventListener("keydown", event => {
  if (event.defaultPrevented || event.key !== "Escape" || panel.hidden || document.querySelector(".ribbon-menu[open]")) return;
  event.preventDefault();
  dismiss();
});

atlas.addEventListener("click", event => {
  const link = event.target.closest("a");
  if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (link === viewRecord) {
    event.preventDefault();
    focusRecord();
    return;
  }
  const { vessel, place, stop: stage, backVoyage } = link.dataset;
  if (!vessel && !place && backVoyage === undefined) return;
  event.preventDefault();

  const prior = readChartState();
  if (markers.includes(link)) lastMarker = link;
  const hash = chartHash({ vessel: vessel || prior.vessel, place: vessel ? "" : place, stage });
  if (location.hash !== "#" + hash) history.pushState(null, "", "#" + hash);
  render();
  if (compactChart.matches || event.detail === 0 || link.closest(".chart-quick")) focusRecord();
});

function restoreHistory() {
  const focused = document.activeElement;
  const focusedPreview = panel.contains(focused);
  const target = returnTarget() || lastMarker;
  render();
  if (focusedPreview && (panel.hidden || !focused.isConnected)) {
    if (panel.hidden) restoreFocus(target);
    else focusRecord();
  }
}
addEventListener("popstate", restoreHistory);
addEventListener("hashchange", render);
render();
