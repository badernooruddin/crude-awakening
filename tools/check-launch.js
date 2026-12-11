// Day 1 guard (run by the pipeline): Day 1 can never change once the game has opened.
//   node tools/check-launch.js
// Fails if src/launch.txt and the built page disagree, if sets have been published for a different Day 1,
// or if the previous commit already had a Day 1 that has arrived and this commit changes it.
const fs = require("fs"), path = require("path"), {execFileSync} = require("child_process");
const ROOT = path.resolve(__dirname, "..");
const txt = fs.readFileSync(path.join(ROOT, "src/launch.txt"), "utf8").trim();
const page = (fs.readFileSync(path.join(ROOT, "docs/index.html"), "utf8").match(/const LAUNCH = "(\d{4}-\d{2}-\d{2})";/) || [])[1];
const want = /^TBD$/i.test(txt) ? "2099-01-01" : txt;
const die = m => { console.error("check-launch: " + m); process.exit(1); };
if (!/^\d{4}-\d{2}-\d{2}$/.test(want)) die("src/launch.txt must hold a date (YYYY-MM-DD) or TBD");
if (page !== want) die(`docs/index.html was built for ${page}, src/launch.txt says ${txt}: run python3 src/build_gh.py and commit`);
const sets = Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, "docs/bank/sets.json"), "utf8")).sets || {}).sort();
if (sets.length && sets[0] !== want) die(`sets are already published from ${sets[0]}; Day 1 cannot move to ${txt}`);
let prev = ""; try { prev = execFileSync("git", ["show", "HEAD~1:src/launch.txt"], {cwd: ROOT, stdio: ["ignore", "pipe", "ignore"]}).toString().trim(); } catch (e) {}
const today = new Intl.DateTimeFormat("en-CA", {timeZone: "Europe/London"}).format(new Date());
if (/^\d{4}-\d{2}-\d{2}$/.test(prev) && prev <= today && prev !== txt) die(`Day 1 was ${prev} and has arrived; it cannot change to ${txt}`);
console.log("check-launch: Day 1 = " + txt + (sets.length ? ` · ${sets.length} days published` : ""));
