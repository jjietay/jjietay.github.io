"use client";
// The fixed top bar on every page. On the main page it sits over the 3D scene (mix-blend difference keeps it legible
// on day and night backgrounds).
import Link from "next/link";
import { usePathname } from "next/navigation";
import "./backNav";   // notes Back presses for the main page's scroll return

const NAV = [
  ["Projects", "/projects"],
  ["Resume", "/resume"],
  ["Creative", "/creative"],
  ["Hobbies", "/hobbies"],
] as const;

export default function Header() {
  const path = usePathname();
  return (
    <header className="top">
      <Link href="/" className="name">Juen Jie Tay</Link>
      <nav className="mono">
        {NAV.map(([label, href]) => (
          <Link key={href} href={href} aria-current={path?.startsWith(href) ? "page" : undefined}>{label}</Link>
        ))}
      </nav>
    </header>
  );
}
