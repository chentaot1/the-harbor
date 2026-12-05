const day = 24 * 60 * 60 * 1000;
const summaryLabels = {
  evaluated: "Candidates evaluated",
  passed_screening: "Candidates passing screening",
};
const rejectionLabels = {
  execution_quality: "Execution quality",
  evidence_quality: "Evidence quality",
  session_window: "Session window",
};
const snapshotKeys = ["schema_version", "published_at", "session_date", "publication_mode", "summary"];
const calendarDate = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });
const countFormatter = new Intl.NumberFormat("en-US");

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value ? parsed : NaN;
}

function validCounts(value, labels) {
  return isRecord(value) && Object.entries(value).every(([key, count]) =>
    Object.hasOwn(labels, key) && Number.isSafeInteger(count) && count >= 0);
}

function validSnapshot(snapshot) {
  if (!isRecord(snapshot) || !snapshotKeys.every(key => Object.hasOwn(snapshot, key)) ||
      Object.keys(snapshot).some(key => ![...snapshotKeys, "rejections"].includes(key)) ||
      snapshot.schema_version !== 1 || snapshot.publication_mode !== "delayed") return false;

  const { summary, rejections, session_date: session, published_at: stamp } = snapshot;
  const sessionTime = isoDate(session);
  if (typeof stamp !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(stamp)) return false;
  const published = Date.parse(stamp);
  if (!Number.isFinite(published) || published > Date.now() ||
      !(isoDate(stamp.slice(0, 10)) - sessionTime >= 7 * day)) return false;
  if (!validCounts(summary, summaryLabels) || !Object.keys(summary).length ||
      (Object.hasOwn(summary, "evaluated") && summary.passed_screening > summary.evaluated) ||
      (Object.hasOwn(snapshot, "rejections") && !validCounts(rejections, rejectionLabels))) return false;
  return true;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function updateFreshness() {
  const published = document.querySelector("#journal-published");
  const marker = document.querySelector("#journal-freshness");
  if (!published || !marker) return;
  const stale = Date.now() - Date.parse(published.dateTime) >= 4 * day;
  marker.textContent = stale
    ? "Publication is stale. This is the last validated snapshot."
    : "Latest validated snapshot · delayed publication.";
  marker.dataset.stale = String(stale);
}

function renderSnapshot(record, snapshot) {
  const { summary, rejections = {}, session_date: session, published_at: stamp } = snapshot;
  const sessionLine = element("p", "Session ", "journal-session");
  const sessionTime = element("time", calendarDate.format(isoDate(session)));
  sessionTime.dateTime = session;
  sessionLine.append(sessionTime);
  const content = [sessionLine];

  const screening = ["evaluated", "passed_screening"].filter(key => Object.hasOwn(summary, key));
  if (screening.length === 2) {
    const chart = element("ul", null, "metric-bars");
    chart.setAttribute("aria-label", "Screening totals for this session");
    for (const key of screening) {
      const track = element("span", null, "metric-track");
      track.setAttribute("aria-hidden", "true");
      const bar = element("i");
      bar.style.setProperty("--bar-width", 100 * summary[key] / Math.max(1, summary.evaluated) + "%");
      track.append(bar);
      const item = element("li");
      item.append(element("span", summaryLabels[key]), track, element("strong", countFormatter.format(summary[key])));
      chart.append(item);
    }
    content.push(chart);
  } else if (screening.length) {
    const [key] = screening;
    content.push(element("p", summaryLabels[key] + " " + countFormatter.format(summary[key])));
  }

  const metrics = Object.entries(rejections).map(([key, count]) => [rejectionLabels[key], count]);
  if (metrics.length) {
    const list = element("ul", null, "journal-metrics");
    list.setAttribute("aria-label", "Rejection totals for this session");
    for (const [label, total] of metrics) {
      const item = element("li", label + " ");
      item.append(element("strong", countFormatter.format(total)));
      list.append(item);
    }
    content.push(list);
  }
  const missing = [];
  if (screening.length < 2) missing.push("screening");
  if (!Object.keys(rejections).length) missing.push("rejection");
  if (missing.length) {
    content.push(element("p", "Full " + missing.join(" and ") + " totals are unavailable for this session.", "evidence-note"));
  }

  const publishedLine = element("p", "Published ", "journal-publication");
  const published = element("time", calendarDate.format(Date.parse(stamp)) + " at " + stamp.slice(11, 16) + " UTC");
  published.id = "journal-published";
  published.dateTime = stamp;
  publishedLine.append(published);
  const marker = element("p", "Delayed public snapshot.");
  marker.id = "journal-freshness";
  content.push(publishedLine, marker);
  record.replaceChildren(...content);
}

updateFreshness();

const journal = document.querySelector("[data-journal-feed]");
if (journal) {
  const record = journal.querySelector("#journal-record");
  const status = journal.querySelector("#journal-feed-status");
  const source = journal.dataset.journalFeed;
  const storageKey = "harbor-journal:" + source;
  let loading = false;
  let publication = record.querySelector("#journal-published")?.dateTime ?? "";
  let session = record.querySelector(".journal-session time")?.dateTime ?? "";

  function useSnapshot(snapshot) {
    if (!validSnapshot(snapshot)) throw new Error("The journal payload failed validation.");
    if (snapshot.session_date < session ||
        (publication && Date.parse(snapshot.published_at) <= Date.parse(publication))) return false;
    renderSnapshot(record, snapshot);
    session = snapshot.session_date;
    publication = snapshot.published_at;
    return true;
  }

  try {
    const cached = localStorage.getItem(storageKey);
    if (cached) useSnapshot(JSON.parse(cached));
  } catch {
    // An unavailable cache cannot block the bundled snapshot or the feed.
  }
  updateFreshness();

  async function refresh() {
    if (loading || document.hidden) return;
    loading = true;
    try {
      const response = await fetch(source, {
        cache: "no-store", credentials: "omit", redirect: "error",
        referrerPolicy: "no-referrer", signal: AbortSignal.timeout(8000),
      });
      if (response.status === 404 && !publication) return;
      if (!response.ok) throw new Error("The journal feed is unavailable.");
      const snapshot = await response.json();
      if (useSnapshot(snapshot)) {
        try { localStorage.setItem(storageKey, JSON.stringify(snapshot)); } catch {
          // The verified snapshot remains available on this page.
        }
      }
      status.hidden = true;
    } catch {
      status.textContent = publication
        ? "The feed could not be refreshed. Showing the last validated snapshot."
        : "The public feed is currently unavailable.";
      status.hidden = false;
    } finally {
      updateFreshness();
      loading = false;
    }
  }

  void refresh();
  window.setInterval(refresh, 5 * 60 * 1000);
  document.addEventListener("visibilitychange", refresh);
}
