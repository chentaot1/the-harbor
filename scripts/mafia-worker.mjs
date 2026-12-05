const here = new URL("../assets/", import.meta.url);
const runtime = new URL("pyodide/", here);
const wheelNames = ["discord_py-2.7.1-py3-none-any.whl", "python_dotenv-1.2.1-py3-none-any.whl"];
let simulation;

async function unpack(python, url, directory) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("A simulation runtime file could not load.");
  python.unpackArchive(new Uint8Array(await response.arrayBuffer()), "zip", { extractDir: directory });
}

async function initialize() {
  postMessage({ status: "Loading the local Python runtime…" });
  const { loadPyodide } = await import(new URL("pyodide.mjs", runtime).href);
  const python = await loadPyodide({ indexURL: runtime.href, env: { PYTHONHASHSEED: "0" } });
  await python.loadPackage(["aiohttp", "audioop-lts", "sqlite3"]);
  await Promise.all(wheelNames.map(wheel => unpack(python, new URL(wheel, runtime), "/dependencies")));
  await unpack(python, new URL("mafiabot-engine.zip", here), "/mafiabot");
  python.runPython([
    "import sys, random, json",
    "sys.path[:0] = ['/mafiabot', '/dependencies']",
    "from scripts.monte_carlo.generator import sample_generator_roles",
    "from scripts.monte_carlo.simulate import simulate_once",
    "from scripts.monte_carlo.runtime import configure_quiet_logging",
    "configure_quiet_logging()",
    "def harbor_simulate(players, seed):",
    "    roles = sample_generator_roles(players, rng=random.Random(seed))",
    "    random.seed(seed)",
    "    wins, stats = simulate_once(roles, collect_stats=True)",
    "    return json.dumps({'roles': roles, 'wins': wins, 'days': stats['days']})",
  ].join("\n"));
  return python.globals.get("harbor_simulate");
}

self.onmessage = async ({ data }) => {
  const { players, trials, seed } = data;
  try {
    if (![5, 7, 10].includes(players) || !Number.isInteger(trials) || trials < 1 || trials > 50 ||
        !Number.isInteger(seed) || seed < 0 || seed > 4_294_967_295) {
      throw new Error("Choose a supported lobby, between 1 and 50 runs, and a valid positive integer seed or zero.");
    }
    simulation ??= await initialize();
    const outcomes = { Town: 0, Mafia: 0, Draw: 0, "Any neutral victory": 0 };
    let sumDays = 0;
    let first;
    for (let i = 0; i < trials; i++) {
      // callPromising lets the exact production async bridge stack-switch inside this worker.
      const match = JSON.parse(await simulation.callPromising(players, (seed + i) >>> 0));
      first ??= match;
      for (const faction of ["Town", "Mafia", "Draw"]) outcomes[faction] += Number(match.wins[faction]);
      if (Object.entries(match.wins).some(([key, value]) => !["Town", "Mafia", "Draw"].includes(key) && value)) {
        outcomes["Any neutral victory"]++;
      }
      sumDays += match.days;
      postMessage({ progress: i + 1, total: trials });
    }
    postMessage({ outcomes, first, meanDays: sumDays / trials, trials, players, seed });
  } catch (error) {
    postMessage({ error: error.message || "The production simulation could not run." });
  }
};
