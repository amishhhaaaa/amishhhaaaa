// 🐻 GitHub Bear Pet
// - Looks (color + stripes/dots) are rolled ONCE and saved in pet.json
// - Mood is recomputed every run from your commits / PRs in the last 3 days
import fs from "node:fs";
import crypto from "node:crypto";

const LOGIN = process.env.GH_USER;
const TOKEN = process.env.GH_TOKEN;
const DAYS = Number(process.env.INACTIVE_DAYS || 3);

// ---------- 1. Pet DNA (random, persisted) ----------
let dna;
if (fs.existsSync("pet.json")) {
  dna = JSON.parse(fs.readFileSync("pet.json", "utf8"));
} else {
  dna = {
    hue: crypto.randomInt(0, 360),
    sat: crypto.randomInt(55, 85),
    light: crypto.randomInt(52, 68),
    pattern: crypto.randomInt(0, 2) === 0 ? "stripes" : "dots",
    angle: [0, 20, -20, 45][crypto.randomInt(0, 4)],
  };
  fs.writeFileSync("pet.json", JSON.stringify(dna, null, 2) + "\n");
}

// ---------- 2. Activity check ----------
async function recentActivity() {
  const to = new Date();
  const from = new Date(to.getTime() - DAYS * 24 * 60 * 60 * 1000);
  const query = `query($login:String!,$from:DateTime!,$to:DateTime!){
    user(login:$login){ contributionsCollection(from:$from,to:$to){
      totalCommitContributions totalPullRequestContributions restrictedContributionsCount
    }}}`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      query,
      variables: { login: LOGIN, from: from.toISOString(), to: to.toISOString() },
    }),
  });
  const json = await res.json();
  if (json.errors || !json.data?.user) {
    throw new Error("GraphQL failed: " + JSON.stringify(json.errors || json));
  }
  const c = json.data.user.contributionsCollection;
  return c.totalCommitContributions + c.totalPullRequestContributions + c.restrictedContributionsCount;
}

const count = await recentActivity();
const happy = count > 0;

// ---------- 3. Draw the bear ----------
const { hue, sat, light, pattern, angle } = dna;
const base = `hsl(${hue},${sat}%,${light}%)`;
const dark = `hsl(${hue},${sat}%,${light - 14}%)`;
const lighter = `hsl(${hue},${sat}%,${light + 16}%)`;
const outline = `hsl(${hue},${sat}%,24%)`;
const cream = "#fbf0dc";

const furPattern =
  pattern === "stripes"
    ? `<pattern id="fur" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})">
         <rect width="16" height="16" fill="${base}"/><rect width="8" height="16" fill="${dark}"/></pattern>`
    : `<pattern id="fur" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})">
         <rect width="20" height="20" fill="${base}"/>
         <circle cx="5" cy="5" r="3.6" fill="${lighter}"/><circle cx="15" cy="15" r="3.6" fill="${lighter}"/></pattern>`;

const eyes = happy
  ? `<circle cx="82" cy="72" r="5.5" fill="#222"/><circle cx="118" cy="72" r="5.5" fill="#222"/>
     <circle cx="84" cy="70" r="1.8" fill="#fff"/><circle cx="120" cy="70" r="1.8" fill="#fff"/>
     <path d="M91 103 Q100 112 109 103" fill="none" stroke="#222" stroke-width="2.5" stroke-linecap="round"/>
     <circle cx="68" cy="90" r="6" fill="#ff8fa3" opacity=".55"/><circle cx="132" cy="90" r="6" fill="#ff8fa3" opacity=".55"/>`
  : `<g stroke="#222" stroke-width="3.2" stroke-linecap="round">
       <path d="M76 66 L88 78 M88 66 L76 78"/><path d="M112 66 L124 78 M124 66 L112 78"/></g>
     <path d="M91 107 Q95.5 102 100 107 T109 107" fill="none" stroke="#222" stroke-width="2.5" stroke-linecap="round"/>`;

const caption = happy
  ? `happy! ${count} contribution${count === 1 ? "" : "s"} in the last ${DAYS} days`
  : `no commits or PRs for ${DAYS}+ days... feed me code`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 245" width="200" height="245">
  <defs>${furPattern}</defs>
  <g stroke="${outline}" stroke-width="3" stroke-linejoin="round">
    <!-- legs -->
    <ellipse cx="72" cy="206" rx="19" ry="14" fill="url(#fur)"/>
    <ellipse cx="128" cy="206" rx="19" ry="14" fill="url(#fur)"/>
    <!-- body -->
    <ellipse cx="100" cy="160" rx="46" ry="48" fill="url(#fur)"/>
    <ellipse cx="100" cy="168" rx="26" ry="28" fill="${cream}" stroke="none" opacity=".85"/>
    <!-- arms -->
    <ellipse cx="50" cy="152" rx="12" ry="22" fill="url(#fur)" transform="rotate(25 50 152)"/>
    <ellipse cx="150" cy="152" rx="12" ry="22" fill="url(#fur)" transform="rotate(-25 150 152)"/>
    <!-- ears -->
    <circle cx="58" cy="44" r="19" fill="url(#fur)"/><circle cx="142" cy="44" r="19" fill="url(#fur)"/>
    <circle cx="58" cy="44" r="9" fill="${cream}" stroke="none"/><circle cx="142" cy="44" r="9" fill="${cream}" stroke="none"/>
    <!-- head -->
    <circle cx="100" cy="80" r="48" fill="url(#fur)"/>
    <ellipse cx="100" cy="98" rx="19" ry="14" fill="${cream}" stroke="none"/>
    <ellipse cx="100" cy="91" rx="6" ry="4" fill="#222" stroke="none"/>
  </g>
  ${eyes}
  <text x="100" y="239" font-family="monospace" font-size="8.5" text-anchor="middle" fill="${happy ? "#2da44e" : "#cf222e"}">${caption}</text>
</svg>
`;

fs.writeFileSync("pet.svg", svg);
console.log(`pet updated -> ${happy ? "HAPPY" : "DEAD EYES"} (${count} contributions in ${DAYS}d)`);
