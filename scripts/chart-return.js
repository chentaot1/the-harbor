
const chartLinks = [...document.querySelectorAll("[data-return-chart]")];
const portLinks = [...document.querySelectorAll("[data-ribbon-port]")];
const projectLinks = [...document.querySelectorAll("[data-voyage-project], [data-ribbon-port]")];
const sectionLinks = [...document.querySelectorAll("[data-page-section]")];
const menu = document.querySelector(".ribbon-menu");
const loftYard = document.querySelector("[data-loft-yard]");
const place = document.body.dataset.harborPlace;
const loftProjects = document.body.dataset.loftProjects?.split(" ");
const incoming = new URLSearchParams(location.search);
const incomingVessel = incoming.get("vessel");
const savedChart = incoming.get("chart") || "";
const validChart = /^vessel=[a-z0-9-]+(?:&place=(?:lighthouse|chartroom|shipyard|fleet))?(?:&stop=(?:discover|investigate|build|launch|iterate))?$/.test(savedChart);
const savedVessel = validChart ? new URLSearchParams(savedChart).get("vessel") : "";

function updateReturn() {
  const target = document.getElementById(location.hash.slice(1));
  const selectedVessel = target?.hasAttribute("data-project") ? target.dataset.project || target.id : "";
  const vessel = selectedVessel || (loftProjects?.includes(incomingVessel) ? incomingVessel : "");
  const preserve = savedVessel && (!vessel || vessel === savedVessel);

  if (preserve) {
    for (const link of chartLinks) link.hash = savedChart;
  } else if (place) {
    const params = new URLSearchParams();
    if (vessel) params.set("vessel", vessel);
    params.set("place", place);
    if (location.hash === "#market-day") params.set("stop", "build");
    for (const link of chartLinks) link.hash = params.toString();
  }

  if (place && (vessel || !preserve)) {
    for (const link of portLinks) link.hash = vessel;
    if (loftYard) loftYard.hash = vessel;
  }

  for (const link of projectLinks) {
    const href = new URL(link.href);
    if (href.origin !== location.origin || href.pathname.endsWith("/harbor.html")) continue;
    const linkProject = link.dataset.voyageProject || (link.hasAttribute("data-ribbon-port") ? vessel : "");
    if (preserve && linkProject === savedVessel) {
      href.searchParams.set("chart", savedChart);
      link.href = href.href;
    } else if (href.searchParams.has("chart")) {
      href.searchParams.delete("chart");
      link.href = href.href;
    }
  }
  if (loftYard) {
    const href = new URL(loftYard.href);
    if (preserve) href.searchParams.set("chart", savedChart);
    else href.searchParams.delete("chart");
    loftYard.href = href.href;
  }

  for (const link of sectionLinks) {
    if (link.hash === location.hash) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}

menu?.addEventListener("click", event => {
  if (event.target.closest("[data-page-section]")) menu.open = false;
});
menu?.addEventListener("keydown", event => {
  if (event.key === "Escape" && menu.open) {
    event.preventDefault();
    menu.open = false;
    menu.querySelector("summary").focus();
  }
});

addEventListener("hashchange", updateReturn);
updateReturn();

