const chartLinks = [...document.querySelectorAll("[data-return-chart]")];
const portLinks = [...document.querySelectorAll("[data-ribbon-port]")];
const loftYard = document.querySelector("[data-loft-yard]");
const place = document.body.dataset.harborPlace;
const loftProjects = document.body.dataset.loftProjects?.split(" ");
const incoming = new URLSearchParams(location.search);
const incomingVessel = incoming.get("vessel");
const savedChart = incoming.get("chart") || "";
const validChart = /^vessel=[a-z0-9-]+(?:&place=(?:lighthouse|chartroom|shipyard|fleet))?(?:&stop=(?:discover|investigate|build|launch|iterate))?$/.test(savedChart);

function updateReturn() {
  if (validChart) {
    for (const link of chartLinks) link.hash = savedChart;
    return;
  }
  if (!place) return;
  const target = document.getElementById(location.hash.slice(1));
  const vessel = target?.hasAttribute("data-project") ? target.dataset.project || target.id :
    (loftProjects?.includes(incomingVessel) ? incomingVessel : "");
  const params = new URLSearchParams();
  if (vessel) params.set("vessel", vessel);
  params.set("place", place);
  if (location.hash === "#market-day") params.set("stop", "build");
  for (const link of chartLinks) link.hash = params.toString();
  for (const link of portLinks) {
    link.hash = vessel === "dead-broke" && link.pathname.endsWith("/fleet/index.html") ? "directory" : vessel;
  }
  if (loftYard) loftYard.hash = vessel;
}

addEventListener("hashchange", updateReturn);
updateReturn();

