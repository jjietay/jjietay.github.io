"use client";

import { useState } from "react";
import Rich from "@/components/Rich";

export type Entry = { id: string; kind: string; when: string; title: string; text: string; stack: string[]; links: { href: string; label: string }[] };

export default function ProjectIndex({ entries }: { entries: Entry[] }) {
  const [type, setType] = useState("all");
  const [title, setTitle] = useState("");
  const [stack, setStack] = useState("all");
  const [period, setPeriod] = useState("all");
  const [order, setOrder] = useState("default");
  const [descending, setDescending] = useState(false);
  const technologies = [...new Set(entries.flatMap(e => e.stack))].sort((a, b) => a.localeCompare(b));
  const periods = [...new Set(entries.map(e => e.when))];
  const matches = entries.filter(e =>
    (type === "all" || (e.id.startsWith("P-") ? "project" : "experience") === type) &&
    e.title.toLowerCase().includes(title.trim().toLowerCase()) &&
    (stack === "all" || e.stack.includes(stack)) && (period === "all" || e.when === period),
  );
  if (order === "name") matches.sort((a, b) => a.title.localeCompare(b.title));
  if (order === "number") matches.sort((a, b) => (a.id.startsWith("P-") === b.id.startsWith("P-") ? a.id.localeCompare(b.id) : a.id.startsWith("P-") ? -1 : 1));
  if (order !== "default" && descending) matches.reverse();
  const sortBy = (next: "number" | "name") => {
    setDescending(order === next ? !descending : false);
    setOrder(next);
  };
  const label = (id: string) => `${id.startsWith("P-") ? "Project" : "Experience"} ${Number(id.slice(2))}`;
  return (
    <div className="pj-index">
      <div className="pj-head g12" aria-label="Filter project columns">
        <label className="mono pj-filter pj-filter-id">Entry
          <select value={type} onChange={e => setType(e.target.value)} aria-label="Filter by entry type">
            <option value="all">All entries</option><option value="project">Projects</option><option value="experience">Experience</option>
          </select>
        </label>
        <label className="mono pj-filter pj-filter-title">Title
          <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Search titles" aria-label="Search titles" />
        </label>
        <label className="mono pj-filter pj-filter-body">Details / technology
          <select value={stack} onChange={e => setStack(e.target.value)} aria-label="Filter by technology">
            <option value="all">All technologies</option>{technologies.map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        </label>
        <label className="mono pj-filter pj-filter-date">Date
          <select value={period} onChange={e => setPeriod(e.target.value)} aria-label="Filter by date">
            <option value="all">All dates</option>{periods.map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        </label>
      </div>
      <div className="pj-tools mono">
        <p aria-live="polite">{matches.length} / {entries.length} entries</p>
        <div className="pj-sort" role="group" aria-label="Sort entries">
          <span>Sort</span>
          <button type="button" aria-pressed={order === "default"} onClick={() => { setOrder("default"); setDescending(false); }}>Featured</button>
          <button type="button" aria-pressed={order === "number"} aria-label={`Sort by number${order === "number" ? descending ? ", descending" : ", ascending" : ""}`} onClick={() => sortBy("number")}>Number <span aria-hidden>{order === "number" && descending ? "↓" : "↑"}</span></button>
          <button type="button" aria-pressed={order === "name"} aria-label={`Sort by title${order === "name" ? descending ? ", descending" : ", ascending" : ""}`} onClick={() => sortBy("name")}>Title <span aria-hidden>{order === "name" && descending ? "↓" : "↑"}</span></button>
        </div>
        <button className="pj-clear" type="button" onClick={() => { setType("all"); setTitle(""); setStack("all"); setPeriod("all"); setOrder("default"); setDescending(false); }}>Clear filters</button>
      </div>
      <ol className="pj-list" aria-label="Projects and experience">
        {matches.map(e => (
          <li key={e.id} className="pj-row g12">
            <p className="mono pj-id"><span className="inv">{label(e.id)}</span><span>{e.kind}</span></p>
            <h2 className="pj-title"><Rich text={e.title} /></h2>
            <div className="pj-body"><p><Rich text={e.text} /></p><p className="mono pj-stack">{e.stack.join(" / ")}</p>
              {e.links.length > 0 && <p className="mono pj-links">{e.links.map(l => <a key={l.href} href={l.href} target="_blank" rel="noreferrer">{l.label} ↗</a>)}</p>}
            </div>
            <p className="mono pj-when">{e.when}</p>
          </li>
        ))}
      </ol>
      {matches.length === 0 && <p className="pj-empty">No entries match these filters.</p>}
    </div>
  );
}
