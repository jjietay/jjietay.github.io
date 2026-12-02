import type { Metadata } from "next";
import Rich from "@/components/Rich";
import Shell, { PageHead, SectionHead } from "@/components/pages/Shell";
import { resume } from "@/content/resume";
import { person } from "@/content/site";
import "../pages.css";

export const metadata: Metadata = {
  title: "Resume / Juen Jie Tay",
  description: "Resume of Juen Jie Tay: robotics, embodied AI and computer vision. Final-year EEE student at NTU.",
};

type Item = { title: string; org: string; when: string; points: string[] };

function Entry({ it }: { it: Item }) {
  return (
    <article className="rv-entry">
      <div className="rv-entry-head">
        <h3><Rich text={it.title} /></h3>
        <p className="mono rv-when">{it.when}</p>
      </div>
      <p className="rv-org">{it.org}</p>
      <ul>{it.points.map((p) => <li key={p}><Rich text={p} /></li>)}</ul>
    </article>
  );
}

function Block({ n, label, children }: { n: string; label: string; children: React.ReactNode }) {
  return (
    <section className="rv-block g12" aria-labelledby={`rv-${n}`}>
      <SectionHead n={Number(n)} title={label} id={`rv-${n}`} />
      <div className="rv-body">{children}</div>
    </section>
  );
}

export default function ResumePage() {
  return (
    <Shell here="/resume">
      <PageHead
        index="02"
        meta="Resume / Singapore"
        title="Resume"
        lead={
          <>
            <p className="rv-headline">{person.name}</p>
            <p>{resume.headline}.</p>
            <div className="rv-actions">
              <a className="mono btn-inv" href={person.resumePdf} download>PDF ↓</a>
              <p className="mono rv-contact">
                <a href={`mailto:${person.email}`}>{person.email}</a>
                <a href={person.github} target="_blank" rel="noreferrer">GitHub ↗</a>
                <a href={person.linkedin} target="_blank" rel="noreferrer">LinkedIn ↗</a>
                <a href={person.knowledge} target="_blank" rel="noreferrer">Notes site ↗</a>
              </p>
            </div>
          </>
        }
      />

      <div className="rv">
        <Block n="01" label="Profile">
          <p className="rv-profile"><Rich text={resume.profile} /></p>
        </Block>

        <Block n="02" label="Skills">
          <dl className="rv-skills">
            {resume.skills.map(([k, v]) => (
              <div key={k}><dt className="mono">{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
        </Block>

        <Block n="03" label="Experience">
          {resume.experience.map((it) => <Entry key={it.title} it={it} />)}
        </Block>

        <Block n="04" label="Projects">
          {resume.projects.map((it) => <Entry key={it.title} it={it} />)}
        </Block>

        <Block n="05" label="Education">
          <Entry it={resume.education} />
        </Block>

        <Block n="06" label="More">
          <dl className="rv-skills rv-more">
            {resume.more.map(([k, v]) => (
              <div key={k}><dt className="mono">{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
        </Block>
      </div>
    </Shell>
  );
}
