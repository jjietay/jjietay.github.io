import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = "/home/jj/Documents/Freelance";
const sheet = "/home/jj/Documents/Personal Projects/personal-website/.contact-sheet";
const paths = readFileSync(join(root, "photo-selection-additions.txt"), "utf8").split("\n").filter(Boolean);
const previous = new Set(readFileSync(join(sheet, "selection.txt"), "utf8").split("\n").filter(Boolean));
const catalogue = JSON.parse(readFileSync(join(root, "src/content/photos.json"), "utf8"));
const mappings = { "ABCC": "abcc", "ACAI SPOT": "acai-spot", "NTU EFINITY": "ntu-efinity", "NTU UOC Bash": "ntu-uoc-bash", "PR Salon": "pr-salon", "ROM - BQ & A": "bq-a", "WEDDING - GABRIEL & YL": "gabriel-yl", "YERA": "yera", "YE TRADITION": "ye-tradition" };
if (new Set(paths).size !== paths.length) throw Error("Duplicate selection");
const jobs = paths.map(path => {
  const slug = mappings[path.split("/")[0]], set = catalogue.find(s => s.slug === slug);
  if (!set || !existsSync(join(sourceRoot, path)) || previous.has(path)) throw Error(`Invalid source: ${path}`);
  const number = String(set.photos.length + 1).padStart(2, "0");
  const src = `/photos/client/${slug}/${number}.webp`;
  const full = join(root, "public", src), thumb = join(root, "public/photos/thumb/client", slug, `${number}.webp`);
  if (existsSync(full) || existsSync(thumb)) throw Error(`Target exists: ${src}`);
  const photo = { src, w: 0, h: 0 }; set.photos.push(photo);
  return { path, full, thumb, photo };
});
const stage = mkdtempSync(join(root, ".photo-import-"));
for (let i = 0; i < jobs.length; i++) {
  const job = jobs[i], source = join(sourceRoot, job.path);
  const full = join(stage, `${i}-full.webp`), thumb = join(stage, `${i}-thumb.webp`);
  execFileSync("convert", [source, "-auto-orient", "-resize", "1800x1800>", "-quality", "80", full], { env: { ...process.env, MAGICK_THREAD_LIMIT: "1" } });
  execFileSync("convert", [source, "-auto-orient", "-resize", "512x640>", "-quality", "78", thumb], { env: { ...process.env, MAGICK_THREAD_LIMIT: "1" } });
  [job.photo.w, job.photo.h] = execFileSync("identify", ["-format", "%w %h", full], { encoding: "utf8" }).trim().split(" ").map(Number);
  if (!job.photo.w || !job.photo.h) throw Error(`Invalid output: ${job.path}`);
  if ((i + 1) % 10 === 0 || i + 1 === jobs.length) console.log(`Converted ${i + 1}/${jobs.length}`);
}
for (let i = 0; i < jobs.length; i++) { renameSync(join(stage, `${i}-full.webp`), jobs[i].full); renameSync(join(stage, `${i}-thumb.webp`), jobs[i].thumb); }
writeFileSync(join(root, "src/content/photos.json"), JSON.stringify(catalogue, null, 1) + "\n");
console.log(`Added ${jobs.length} photos. Temporary folder: ${stage}`);
