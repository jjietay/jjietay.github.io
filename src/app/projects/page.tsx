import type { Metadata } from "next";
import Shell, { PageHead } from "@/components/pages/Shell";
import ProjectIndex, { type Entry } from "@/components/pages/ProjectIndex";
import { experience, menlo, projects } from "@/content/site";
import "../pages.css";

export const metadata: Metadata = {
  title: "Projects / Juen Jie Tay",
  description: "Robots, models and tools by Juen Jie Tay: a UR5e VLA study, a ROS 2 tank, drone detection, a hallucination tagger and more.",
};

// One index row per entry, every row with the same fields in the same places:
//   number and field  |  title  |  two sentences, the stack, the links  |  dates
const rows: Entry[] = projects.map((p) => ({
  id: p.id, kind: p.kind, when: p.when, title: p.title, text: p.text, stack: p.tags,
  links: [...(p.href ? [{ href: p.href, label: p.linkLabel ?? "Open" }] : []), ...(p.more ? [p.more] : [])],
}));

const work: Entry = {
  id: "E-01", kind: "Internship", when: experience.when, title: `${experience.role}, ST Engineering`,
  text: experience.summary,
  stack: ["PyTorch", "C++", "OpenVINO", "USRP", "PySide6"],
  links: [],
};

const menloWork: Entry = {
  id: "E-02", kind: "Internship", when: menlo.when, title: `${menlo.role}, Menlo Research`,
  text: menlo.summary,
  stack: ["Python", "CAN", "MuJoCo", "Isaac Lab", "PPO"],
  links: [],
};

// newest first: Menlo, the final year project, ST Engineering, then the other projects
const entries = [menloWork, rows[0], work, ...rows.slice(1)];

export default function ProjectsPage() {
  return (
    <Shell here="/projects">
      <PageHead
        index="01"
        meta={`Projects / ${entries.length} entries`}
        title="Projects"
        lead={<p>Robots, models, tools and experience.</p>}
      />
      <ProjectIndex entries={entries} />
    </Shell>
  );
}
