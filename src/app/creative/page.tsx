import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/Header";
import PhotoViews, { type Shot } from "@/components/pages/PhotoViews";
import { FixedContact, PageHead } from "@/components/pages/Shell";
import shoots from "@/content/photos.json";
import { projects, street } from "@/content/site";
import "../pages.css";
import "../creative.css";

export const metadata: Metadata = {
  title: "Creative",
  description: "Photo and video by Juen Jie Tay: weddings, brands, events and the street in Singapore.",
  openGraph: {
    type: "website",
    url: "/creative/",
    title: "Creative / Juen Jie Tay",
    description: "Food, product, brand, and event photography in Singapore.",
    images: ["/photos/client/acai-spot/03.webp"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Creative / Juen Jie Tay",
    description: "Food, product, brand, and event photography in Singapore.",
    images: ["/photos/client/acai-spot/03.webp"],
  },
};

const thumb = (src: string) => src.replace("/photos/", "/photos/thumb/");
const clay = projects.find((p) => p.id === "P-05")!;
const clientCount = shoots.reduce((a, s) => a + s.photos.length, 0);

// every photo, the film and Clayducation, as one list; `set` keys the shuffle (no two of one set side by side)
type Item = Omit<Shot, "no">;
const photos: Item[] = [
  ...shoots.flatMap((s) => s.photos.map((p, k) => ({
    src: p.src, thumb: thumb(p.src), w: p.w, h: p.h, kind: "photo" as const, group: s.group, set: s.name,
    alt: `${s.group}, ${s.name}, photo ${k + 1} of ${s.photos.length}`,
  }))),
  // (the street photos are all 4:5, 1120 x 1400)
  ...street.map((s) => ({
    src: s.src, thumb: thumb(s.src), w: 1120, h: 1400, kind: "photo" as const, group: "Street", set: "Singapore",
    alt: `Street photo: ${s.title}`,
  })),
];
const extras: Item[] = [
  {
    src: "/video/atelier-vanda.webp", thumb: "/video/atelier-vanda.webp", w: 1080, h: 1920, kind: "film", group: "Film",
    set: "Atelier Vanda", chip: "▶ Film / Atelier Vanda", video: "/video/atelier-vanda.mp4",
    alt: "Atelier Vanda: the intro film for a studio in Singapore, 70 s",
  },
  {
    src: "/photos/clayducation-room.webp", thumb: "/photos/clayducation-room.webp", w: 807, h: 276, kind: "clay",
    group: clay.kind, set: clay.title, chip: clay.title,
    alt: "A Clayducation scene: the clay mascot in a room with a tank robot, a camera and a robot arm",
    text: "An AI video engine on Claude Code: narrated teaching videos in a soft 3D clay look.",
    href: clay.href, hrefLabel: clay.linkLabel,
  },
];

/** A fixed shuffle (the same order on every load, on the server and in the browser): seeded Fisher-Yates, then a
 *  greedy pass that places each item where its wall neighbours (left, above, and across the loop's seams; at 1920 px
 *  the wall holds the items 9 to a row, 13 rows) are of another set, where it can. */
const COLS = 5, ROWS = 39;
function shuffle(list: Item[]): Item[] {
  let seed = 20261130;
  const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  const out: Item[] = [];
  const key = (x: Item) => `${x.group}/${x.set}`;
  while (a.length) {
    const pos = out.length, r = Math.floor(pos / COLS), c = pos % COLS;
    const near: number[] = [];
    if (c > 0) near.push(pos - 1);
    if (c === COLS - 1) near.push(pos - (COLS - 1));          // (the seam across)
    if (r > 0) near.push(pos - COLS);
    if (r === ROWS - 1) near.push(c);                         // (the seam down: the first row)
    const keys = near.map((k) => key(out[k]));
    let pick = a.findIndex((x) => !keys.includes(key(x)));
    if (pick < 0) pick = a.findIndex((x) => key(x) !== keys[0]);
    out.push(a.splice(Math.max(0, pick), 1)[0]);
  }
  return out;
}
let photoNo = 0;
const shots: Shot[] = shuffle([...photos, ...extras]).map((s) => ({
  ...s,
  no: s.kind === "photo" ? `IMG ${String(++photoNo).padStart(3, "0")} / ${photos.length}` : s.kind === "film" ? "Film / 70 s" : `${clay.kind} / ${clay.when}`,
}));

const NAV = [["Projects", "/projects"], ["Resume", "/resume"], ["Creative", "/creative"], ["Hobbies", "/hobbies"]] as const;

/** /creative: the page head, then the wall. Scrolling down brings the wall's entry screen; the first scroll into it
 *  plays the entrance, and from then on the page is one fixed screen (no further page scroll, nothing below): the wall
 *  moves up by itself, a wheel or a swipe speeds it up, and a paper veil over its edges carries the page's quiet
 *  frame (the page chip and the way back, the pages on phones, the contact links). */
export default function CreativePage() {
  const frame = (
    <>
      <div className="cr-veil" aria-hidden />
      <div className="cr-ui">
        <div className="mono cr-ui-tl">
          <p><span className="inv">03</span> Creative / {shots.length} items</p>
          <p><a href="/#hub">← Back to the main page</a></p>
          <p className="cr-ui-quiet"><span className="hide-touch">Scroll to speed up / click to open</span><span className="only-touch">Swipe to speed up / tap to open</span></p>
        </div>
        {/* (phones: the site bar hides its page links, so they are here) */}
        <nav className="mono cr-ui-nav" aria-label="Pages">
          {NAV.map(([label, href]) => (
            <Link key={href} href={href} aria-current={href === "/creative" ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
      </div>
    </>
  );
  return (
    <>
      <Header />
      <main className="pg cr-page">
        <PageHead
          index="03"
          meta={`Creative / ${shots.length} items`}
          title="Creative"
          lead={
            <>
              <p>Freelance photo and video in Singapore for food, product, brand, and event shoots. Open for bookings — DM @jjietay or email <a href="mailto:tayjuenjie.tjj@gmail.com">tayjuenjie.tjj@gmail.com</a>.</p>
              {/* (no break inside one fact: no-break spaces) */}
              <p className="mono cr-facts">
                {[`${shoots.length} client sets`, `${clientCount} client photos`, `${street.length} street photos`, "1 film"]
                  .map((f) => f.replace(/ /g, "\u00a0")).join(" / ")}
              </p>
            </>
          }
        />
        <PhotoViews shots={shots} frame={frame} />
        <FixedContact />
      </main>
    </>
  );
}
