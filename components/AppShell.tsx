"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { loadPipeline } from "@/lib/pipeline-storage";
import { getOppfølgingsKø } from "@/lib/pipeline-stats";
import { GuidePointer, startGuide } from "@/components/GuidePointer";
import { GUIDE_FERDIG_NOKKEL } from "@/lib/guide";

const NAV_ITEMS = [
  { href: "/finn", label: "Finn", icon: "ti-radar", aliases: ["/scanner"] },
  { href: "/kjenn", label: "Kjenn deg selv", icon: "ti-user-heart", aliases: ["/personifisering"] },
  { href: "/sok", label: "Søk smart", icon: "ti-file-pencil", aliases: ["/analyse"] },
  { href: "/pipeline", label: "Følg opp", icon: "ti-layout-kanban", aliases: [] },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const [pipelineVarsel, setPipelineVarsel] = useState(0);
  const [guideSett, setGuideSett] = useState(true);
  const pathname = usePathname();

  useEffect(() => {
    const les = () => {
      try {
        setGuideSett(localStorage.getItem(GUIDE_FERDIG_NOKKEL) === "1");
      } catch {
        setGuideSett(true);
      }
    };
    les();
    window.addEventListener("jobbagent-guide-ferdig", les);
    return () => window.removeEventListener("jobbagent-guide-ferdig", les);
  }, []);

  useEffect(() => {
    function tick() {
      setPipelineVarsel(getOppfølgingsKø(loadPipeline()).length);
    }
    tick();
    window.addEventListener("storage", tick);
    window.addEventListener("jobbagent-pipeline", tick);
    const id = window.setInterval(tick, 60_000);
    return () => {
      window.removeEventListener("storage", tick);
      window.removeEventListener("jobbagent-pipeline", tick);
      window.clearInterval(id);
    };
  }, []);

  function isActive(item: (typeof NAV_ITEMS)[0]): boolean {
    return pathname === item.href || item.aliases.includes(pathname);
  }

  if (pathname.startsWith("/innblikk")) {
    return (
      <>
        <header className="border-b border-zinc-100 bg-white">
          <nav className="mx-auto flex items-center px-5 py-3.5 sm:px-8">
            <span className="text-[15px] font-bold text-black" style={{ letterSpacing: "-0.02em" }}>
              Innblikk <span className="font-medium text-zinc-400">for regnskapsførere</span>
            </span>
          </nav>
        </header>
        {children}
      </>
    );
  }

  if (pathname.startsWith("/bedrift") || pathname.startsWith("/inn/")) {
    return (
      <>
        <header className="border-b border-zinc-100 bg-white">
          <nav className="mx-auto flex items-center px-5 py-3.5 sm:px-8">
            <span className="text-[15px] font-bold text-black" style={{ letterSpacing: "-0.02em" }}>
              Jobbagent <span className="font-medium text-zinc-400">for bedrifter</span>
            </span>
          </nav>
        </header>
        {children}
      </>
    );
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-zinc-100 bg-white/95 backdrop-blur-sm">
        <nav className="mx-auto flex items-center justify-between px-5 py-3.5 sm:px-8">
          <Link
            href="/"
            className="text-[15px] font-bold text-black"
            style={{ letterSpacing: "-0.02em" }}
          >
            Jobbagent
          </Link>
          <div className="flex items-center gap-0.5">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item);
              const isPipeline = item.href === "/pipeline";
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  data-guide={`nav-${item.href.slice(1)}`}
                  aria-label={item.label}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
                    active
                      ? "bg-zinc-950 text-white"
                      : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                  }`}
                >
                  <i className={`ti ${item.icon} text-[14px]`} />
                  <span className="hidden sm:inline">{item.label}</span>
                  {isPipeline && pipelineVarsel > 0 && (
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-60" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-red-500" />
                    </span>
                  )}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={startGuide}
              data-guide="guide-knapp"
              aria-label="Guide meg gjennom Jobbagent"
              className="relative ml-1.5 flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold text-white transition hover:brightness-110"
              style={{ background: "#1D9E75" }}
            >
              <i className="ti ti-pointer text-[14px]" />
              <span className="hidden sm:inline">Guide meg</span>
              {!guideSett && (
                <span className="absolute -right-0.5 -top-0.5 flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
              )}
            </button>
          </div>
        </nav>
      </header>
      {children}
      <GuidePointer />
    </>
  );
}
