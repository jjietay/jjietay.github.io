import type { Metadata } from "next";
import Gym from "@/components/pages/Gym";
import Piano from "@/components/pages/Piano";
import Routes, { type Route } from "@/components/pages/Routes";
import Shell, { PageHead, SectionHead } from "@/components/pages/Shell";
import gym from "@/content/data/gym.json";
import runs from "@/content/data/runs.json";
import shoots from "@/content/photos.json";
import { street } from "@/content/site";
import "../pages.css";
import "../skills.css";

export const metadata: Metadata = {
  title: "Hobbies",
  description: "Running, the gym, piano, photography and videography, and badminton, and the skills each hobby teaches me.",
};

const S = runs.summary;
const routes = runs.routes as Route[];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const hms = (s: number) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const years = Object.entries(S.km_per_year) as [string, number][];
const maxKm = Math.max(...years.map(([, v]) => v));
const weeks = gym.weeks as [string, number][];
const sinceMonth = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(gym.since.slice(5)) - 1];
const clientPhotos = shoots.reduce((a, s) => a + s.photos.length, 0);

/** All five hobbies in page order, with the skills each hobby teaches. */
const HOBBIES = [
  { id: "running", name: "Running", skills: ["Grit", "Endurance", "Pacing", "Self-discipline"] },
  { id: "gym", name: "Gym", skills: ["Consistency", "Routine building", "Long-term discipline", "Progress tracking"] },
  { id: "piano", name: "Piano", skills: ["Creativity", "Self-directed learning", "Patience", "Stage composure"] },
  {
    id: "photo-video",
    name: "Photography & Videography",
    skills: ["Creativity", "Visual storytelling", "Composition and pacing", "Client communication", "End-to-end delivery"],
  },
  { id: "badminton", name: "Badminton", skills: ["Leadership", "Teamwork", "Composure under pressure", "Communication"] },
] as const;

type Fact = { k: string; v: React.ReactNode; sub?: string };

/** One hobby section: main heading is the hobby, followed by its skills list, story text, facts, and interactive element. */
function HobbySection({ i, text, facts, side, children }: {
  i: number; text: React.ReactNode; facts: Fact[]; side?: React.ReactNode; children?: React.ReactNode;
}) {
  const h = HOBBIES[i];
  return (
    <section id={h.id} className="sk g12" aria-labelledby={`${h.id}-t`}>
      <SectionHead n={i + 1} title={h.name} id={`${h.id}-t`} />
      <article className="sk-hobby">
        <div className="sk-skills" aria-label={`Skills from ${h.name}`}>
          <p className="mono sk-sub">Skills</p>
          <ul className="sk-skills-list">
            {h.skills.map((skill) => <li key={skill}>{skill}</li>)}
          </ul>
        </div>
        <div className="sk-ht">{text}</div>
        <div className={`sk-side${side ? " tall" : ""}`}>
          <dl className="sk-facts">
            {facts.map((f) => (
              <div key={f.k}>
                <dt className="mono">{f.k}</dt>
                <dd>{f.v}</dd>
                {f.sub && <p className="mono">{f.sub}</p>}
              </div>
            ))}
          </dl>
          {side}
        </div>
        {children}
      </article>
    </section>
  );
}

export default function HobbiesPage() {
  return (
    <Shell here="/hobbies">
      <PageHead
        index="04"
        meta={`Hobbies / ${HOBBIES.length} hobbies`}
        title="Hobbies"
        lead={<p>These are the hobbies I practice outside engineering, and the skills each one teaches me.</p>}
        aside={
          <ol className="mono sk-toc">
            {HOBBIES.map((h, i) => (
              <li key={h.id}>
                <a href={`#${h.id}`}><span>{String(i + 1).padStart(2, "0")}</span><span><b>{h.name}</b> <em>{h.skills.slice(0, 2).join(", ")}</em></span></a>
              </li>
            ))}
          </ol>
        }
      />

      <HobbySection
        i={0}
        text={
          <>
            <p className="sk-lead">Long runs teach me to keep going when it gets hard.</p>
            <p>I exported all {S.runs} runs since {S.first_year} from Strava and plotted {routes.length} routes from their GPS tracks.</p>
          </>
        }
        facts={[
          { k: `Runs since ${S.first_year}`, v: S.runs, sub: `${Math.round(S.km)} km total` },
          { k: "Half marathon", v: <>{S.half_marathon.km}<small> km</small></>, sub: `${hms(S.half_marathon.time_s)} moving` },
          { k: "Best 5 km", v: mmss(S.fastest_5k.time_s), sub: `${mmss(S.fastest_5k.pace_s_per_km)} /km` },
          { k: "Best 10 km", v: mmss(S.fastest_10k.time_s), sub: `${mmss(S.fastest_10k.pace_s_per_km)} /km` },
        ]}
        side={
          <div className="run-years">
            <p className="mono sk-sub">Kilometres per year</p>
            <ul>
              {years.map(([y, km]) => (
                <li key={y} className={`mono${km === maxKm ? " is-peak" : ""}`}>
                  <span>{y}</span>
                  <span className="run-track" aria-hidden><i style={{ width: `${(km / maxKm) * 100}%` }} /></span>
                  <b>{Math.round(km)}</b>
                </li>
              ))}
            </ul>
          </div>
        }
      >
        <div className="sk-routes">
          <Routes routes={routes} start={routes.findIndex((r) => r.why === "longest")} />
        </div>
      </HobbySection>

      <HobbySection
        i={1}
        text={
          <>
            <p className="sk-lead">I train every week and log every session.</p>
            <p>This chart tracks all {gym.total} gym sessions since {sinceMonth} {gym.since.slice(0, 4)}. Each cell shows one week.</p>
          </>
        }
        facts={[
          { k: "Sessions", v: gym.total },
          { k: "Per week, average", v: (gym.total / weeks.length).toFixed(1) },
          { k: "Weeks", v: weeks.length },
          { k: "Most in one week", v: Math.max(...weeks.map((w) => w[1])) },
        ]}
      >
        <div className="sk-wide">
          <Gym weeks={weeks} />
        </div>
      </HobbySection>

      <HobbySection
        i={2}
        text={
          <>
            <p className="sk-lead">I taught myself to play pop covers on piano.</p>
            <p>I started in Primary 5 on a home keyboard with soft keys and no pedal. In secondary school, I practiced on the acoustic piano in the school hall and played at Teachers&apos; Day and Speech Day.</p>
            <p>The first song I learned was Payphone by Maroon 5, which I played for my late grandfather.</p>
          </>
        }
        facts={[
          { k: "Started", v: "Primary 5" },
          { k: "Style", v: "Pop covers", sub: "Self-taught" },
          { k: "Instrument", v: "Upright piano", sub: "Since age 19" },
          { k: "Played at", v: "School events", sub: "Teachers' Day, Speech Day" },
        ]}
      >
        <div className="sk-wide">
          <Piano />
        </div>
      </HobbySection>

      <HobbySection
        i={3}
        text={
          <>
            <p className="sk-lead">I worked as a freelance photographer and videographer from August 2024 to January 2026.</p>
            <p>Four clients hired me for repeat shoots. I photographed merchandise and partner portraits across six shoots for Pacific Licensing Studio, product scenes for Ye Traditions, product and studio lifestyle campaigns for YERA, and opening day and gala dinner events for the Asian Business Case Competition.</p>
            <p>I also shot menu photos for The Acai Spot, corporate gift sets for Gifting &amp; Co, weddings and ROM ceremonies, family portraits, a 70-second intro film for Atelier Vanda, and street photos in Singapore.</p>
            <p className="mono sk-link"><a className="btn-inv" href="/creative">See photos and film on Creative →</a></p>
          </>
        }
        facts={[
          { k: "Logged shoots", v: "17+", sub: "Aug 2024 – Jan 2026" },
          { k: "Repeat clients", v: 4, sub: "Up to 6 shoots each" },
          { k: "Hours on set", v: "56+", sub: "Logged sessions" },
          { k: "Frames shot", v: "6,300+", sub: "800+ edited" },
          { k: "On Creative", v: clientPhotos + street.length, sub: `${clientPhotos} client, ${street.length} street` },
          { k: "Studio film", v: <>70<small> s</small></>, sub: "Atelier Vanda" },
        ]}
      />

      <HobbySection
        i={4}
        text={
          <>
            <p className="sk-lead">I learned to play in a team, and later to lead one.</p>
            <p>I played on my primary and secondary school teams, then captained the team at Yishun Innova Junior College. At NTU, I played for Hall 10 from Year 1 to Year 3 and was vice-captain in Year 3.</p>
          </>
        }
        facts={[
          { k: "Primary", v: "School team" },
          { k: "Secondary", v: "School team" },
          { k: "JC", v: "Captain", sub: "Yishun Innova JC" },
          { k: "NTU Hall 10", v: "Hall team", sub: "Y1–Y3" },
          { k: "NTU Hall 10, Y3", v: "Vice-captain" },
          { k: "Years played", v: "15+" },
        ]}
      />
    </Shell>
  );
}
