// The frame of the four inner pages: top bar, column lines, page body and a footer with the site links.
// The top bar hides its links on phones, so the footer carries them on every page.
import Link from "next/link";
import Header from "@/components/Header";
import { person } from "@/content/site";

const LINKS = [
  ["Projects", "/projects"],
  ["Resume", "/resume"],
  ["Creative", "/creative"],
  ["Hobbies", "/hobbies"],
] as const;

const FIXED_CONTACT = new Set(["/projects", "/resume"]);

export function FixedContact() {
  return (
    <nav className="mono pg-contact" aria-label="Contact">
      <a href={`mailto:${person.email}`}>{person.email}</a>
      <a href={person.github} target="_blank" rel="noreferrer">GitHub ↗</a>
      <a href={person.linkedin} target="_blank" rel="noreferrer">LinkedIn ↗</a>
    </nav>
  );
}

export default function Shell({ here, children }: { here: string; children: React.ReactNode }) {
  const fixedContact = FIXED_CONTACT.has(here);
  return (
    <>
      <Header />
      <main className={`pg${fixedContact ? " has-fixed-contact" : ""}`}>
        {children}
        <footer className="pg-foot g12">
          <p className="mono pf-back"><a href="/#hub">← Back to the main page</a></p>
          <nav className="mono pf-nav" aria-label="Pages">
            {LINKS.map(([label, href]) => (
              <Link key={href} href={href} aria-current={href === here ? "page" : undefined}>{label}</Link>
            ))}
          </nav>
          {!fixedContact && (
            <>
              <p className="mono pf-mail"><a href={`mailto:${person.email}`}>{person.email}</a></p>
              <p className="mono pf-ext">
                <a href={person.github} target="_blank" rel="noreferrer">GitHub ↗</a>
                <a href={person.linkedin} target="_blank" rel="noreferrer">LinkedIn ↗</a>
              </p>
            </>
          )}
        </footer>
        {fixedContact && <FixedContact />}
      </main>
    </>
  );
}

/** A section heading, the same on every page: a rule, the two-digit number in a chip, the title. */
export function SectionHead({ n, title, id }: { n: number; title: React.ReactNode; id: string }) {
  return (
    <h2 className="pg-h2 sec-head" id={id}>
      <span className="mono sec-n">{String(n).padStart(2, "0")}</span><span className="sec-t">{title}</span>
    </h2>
  );
}

/** The opening block of a page, the same on all four pages: a mono meta row (page number, page name, one fact), the
 *  page name as the big title, one short lead, and the way back. */
export function PageHead({ index, meta, title, lead, aside }: {
  index: string; meta: string; title: React.ReactNode; lead?: React.ReactNode; aside?: React.ReactNode;
}) {
  return (
    <header className="pg-head g12">
      <p className="mono ph-meta"><span className="inv">{index}</span><span>{meta}</span></p>
      <h1 className="pg-title">{title}</h1>
      {lead && <div className="ph-lead">{lead}</div>}
      {aside && <div className="ph-aside">{aside}</div>}
      <p className="mono ph-back"><a href="/#hub">← Back to the main page</a></p>
    </header>
  );
}
