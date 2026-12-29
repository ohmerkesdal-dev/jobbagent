"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  GUIDE_FERDIG_NOKKEL,
  GUIDE_SETT_NOKKEL,
  skalAutostarte,
  GUIDE_NOKKEL,
  GUIDE_STEG,
  beregnPlassering,
  lesTilstand,
  type GuideTilstand,
  type Plassering,
  type Rekt,
} from "@/lib/guide";

const START_EVENT = "jobbagent-guide-start";
const GRONN = "#1D9E75";

/** Starter omvisningen fra hvor som helst i appen. */
export function startGuide() {
  window.dispatchEvent(new Event(START_EVENT));
}

function lagre(t: GuideTilstand) {
  try {
    localStorage.setItem(GUIDE_NOKKEL, JSON.stringify(t));
  } catch {
    /* privat modus o.l. – guiden virker likevel i denne økten */
  }
}

function finnMal(id: string): HTMLElement | null {
  const alle = Array.from(document.querySelectorAll<HTMLElement>(`[data-guide="${id}"]`));
  // Velg første synlige (mobil og desktop kan ha hver sin variant).
  return alle.find((el) => el.getClientRects().length > 0) ?? null;
}

/** Venter på at målet dukker opp (sider laster data etter navigering). */
function ventPaMal(ids: string[], ms: number, signal: AbortSignal): Promise<HTMLElement | null> {
  return new Promise((resolve) => {
    const start = performance.now();
    const sjekk = () => {
      if (signal.aborted) return resolve(null);
      for (const id of ids) {
        const el = finnMal(id);
        if (el) return resolve(el);
      }
      if (performance.now() - start > ms) return resolve(null);
      requestAnimationFrame(sjekk);
    };
    sjekk();
  });
}

function rektFra(el: HTMLElement): Rekt {
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

function Peker() {
  return (
    <svg width="26" height="28" viewBox="0 0 26 28" fill="none" aria-hidden className="drop-shadow-md">
      <path
        d="M2.5 2.2 23 11.6c1 .45.9 1.9-.15 2.2l-8.3 2.4-3.6 8.1c-.45 1-1.9.9-2.2-.15L2.5 2.2Z"
        fill={GRONN}
        stroke="white"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function GuidePointer() {
  const pathname = usePathname();
  const router = useRouter();
  const [tilstand, setTilstand] = useState<GuideTilstand>({ aktiv: false, steg: 0 });
  const [mal, setMal] = useState<Rekt | null>(null);
  const [plassering, setPlassering] = useState<Plassering | null>(null);
  const [fant, setFant] = useState(false);
  const [ankomst, setAnkomst] = useState(0);
  const bobleRef = useRef<HTMLDivElement>(null);
  const nesteRef = useRef<HTMLButtonElement>(null);
  const malEl = useRef<HTMLElement | null>(null);

  const steg = GUIDE_STEG[tilstand.steg];
  const sisteSteg = tilstand.steg === GUIDE_STEG.length - 1;

  const sett = useCallback((t: GuideTilstand) => {
    setTilstand(t);
    lagre(t);
  }, []);

  const avslutt = useCallback(
    (fullfort: boolean) => {
      sett({ aktiv: false, steg: 0 });
      malEl.current = null;
      setMal(null);
      setPlassering(null);
      if (fullfort) {
        try {
          localStorage.setItem(GUIDE_FERDIG_NOKKEL, "1");
        } catch {
          /* ignorer */
        }
        window.dispatchEvent(new Event("jobbagent-guide-ferdig"));
      }
    },
    [sett],
  );

  const ga = useCallback(
    (delta: number) => {
      const ny = tilstand.steg + delta;
      if (ny >= GUIDE_STEG.length) return avslutt(true);
      if (ny < 0) return;
      setFant(false);
      sett({ aktiv: true, steg: ny });
    },
    [tilstand.steg, sett, avslutt],
  );

  // Gjenoppta etter sideoppdatering, og lytt etter «Guide meg».
  useEffect(() => {
    try {
      setTilstand(lesTilstand(localStorage.getItem(GUIDE_NOKKEL)));
    } catch {
      /* ignorer */
    }
    const start = () => {
      try {
        localStorage.setItem(GUIDE_SETT_NOKKEL, "1");
      } catch {
        /* ignorer */
      }
      setFant(false);
      sett({ aktiv: true, steg: 0 });
    };
    window.addEventListener(START_EVENT, start);
    return () => window.removeEventListener(START_EVENT, start);
  }, [sett]);

  // Første besøk: start av seg selv på feeden, etter et kort øyeblikk så siden rekker å vises.
  useEffect(() => {
    let harSett = true;
    try {
      harSett = localStorage.getItem(GUIDE_SETT_NOKKEL) === "1" || localStorage.getItem(GUIDE_FERDIG_NOKKEL) === "1";
    } catch {
      /* uten lagring starter vi ikke automatisk, ellers ville den startet hver gang */
    }
    if (!skalAutostarte(pathname, harSett, tilstand.aktiv)) return;
    const id = window.setTimeout(startGuide, 1200);
    return () => window.clearTimeout(id);
  }, [pathname, tilstand.aktiv]);

  // Naviger til stegets side, og finn målet når vi er der.
  useEffect(() => {
    if (!tilstand.aktiv || !steg) return;
    if (pathname !== steg.sti) {
      router.push(steg.sti);
      return;
    }
    const ctrl = new AbortController();
    const ids = [steg.mal, ...(steg.reserve ? [steg.reserve] : [])];
    ventPaMal(ids, 4000, ctrl.signal).then((el) => {
      if (ctrl.signal.aborted) return;
      malEl.current = el;
      if (el) {
        const redusert = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const r = el.getBoundingClientRect();
        // Under den faste toppmenyen regnes som utenfor skjermen.
        if (r.top < 64 || r.bottom > window.innerHeight - 160) {
          el.scrollIntoView({ block: "center", behavior: redusert ? "auto" : "smooth" });
        }
      }
      setFant(true);
      setMal(el ? rektFra(el) : null);
    });
    return () => ctrl.abort();
  }, [tilstand.aktiv, steg, pathname, router]);

  // Følg målet ved scrolling, endret størrelse og innhold som flytter seg.
  useEffect(() => {
    if (!tilstand.aktiv || !fant) return;
    let ramme = 0;
    const oppdater = () => {
      cancelAnimationFrame(ramme);
      ramme = requestAnimationFrame(() => {
        const el = malEl.current;
        setMal(el && el.isConnected ? rektFra(el) : null);
      });
    };
    window.addEventListener("scroll", oppdater, true);
    window.addEventListener("resize", oppdater);
    const ro = new ResizeObserver(oppdater);
    if (malEl.current) ro.observe(malEl.current);
    ro.observe(document.body);
    return () => {
      cancelAnimationFrame(ramme);
      window.removeEventListener("scroll", oppdater, true);
      window.removeEventListener("resize", oppdater);
      ro.disconnect();
    };
  }, [tilstand.aktiv, fant, tilstand.steg]);

  useLayoutEffect(() => {
    if (!tilstand.aktiv || !fant) return;
    const b = bobleRef.current;
    const boble = { bredde: b?.offsetWidth ?? 320, hoyde: b?.offsetHeight ?? 160 };
    setPlassering(beregnPlassering(mal, { bredde: window.innerWidth, hoyde: window.innerHeight }, boble));
  }, [mal, fant, tilstand.aktiv, tilstand.steg]);

  // Ny «ripple» hver gang pekeren lander på et nytt steg.
  useEffect(() => {
    if (!fant) return;
    const id = window.setTimeout(() => setAnkomst((n) => n + 1), 650);
    nesteRef.current?.focus({ preventScroll: true });
    return () => window.clearTimeout(id);
  }, [fant, tilstand.steg]);

  // Tastatur: Esc avslutter, piltaster blar.
  useEffect(() => {
    if (!tilstand.aktiv) return;
    const tast = (e: KeyboardEvent) => {
      if (e.key === "Escape") avslutt(false);
      else if (e.key === "ArrowRight") ga(1);
      else if (e.key === "ArrowLeft") ga(-1);
    };
    window.addEventListener("keydown", tast);
    return () => window.removeEventListener("keydown", tast);
  }, [tilstand.aktiv, ga, avslutt]);

  if (!tilstand.aktiv || !steg) return null;
  const klar = fant && plassering;

  return (
    <div className="pointer-events-none fixed inset-0 z-[60]" data-guide-lag>
      {/* Spotlight: demper resten av siden og rammer inn målet. Klikk går gjennom. */}
      {klar && mal && (
        <div
          className="guide-spot absolute rounded-xl"
          style={{
            top: mal.top - 6,
            left: mal.left - 6,
            width: mal.width + 12,
            height: mal.height + 12,
            boxShadow: `0 0 0 2px ${GRONN}, 0 0 0 9999px rgba(9, 9, 11, 0.18)`,
          }}
        />
      )}

      {/* Pekeren. Starter øverst til høyre første gang og glir derfra. */}
      <div
        className="guide-peker absolute left-0 top-0"
        style={{
          transform: klar
            ? `translate(${plassering.peker.x - 3}px, ${plassering.peker.y - 2}px)`
            : `translate(calc(100vw - 120px), 70px)`,
          opacity: klar ? 1 : 0,
        }}
      >
        <span key={ankomst} className="guide-ripple absolute -left-2.5 -top-2.5 h-7 w-7 rounded-full" />
        <Peker />
        <span
          className="absolute left-5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm"
          // Merkelappen står på motsatt side av boblen, så den aldri skjules.
          style={{ background: GRONN, top: plassering?.boble.under === false ? 24 : -20 }}
        >
          Jobbagent
        </span>
      </div>

      {/* Snakkeboble. Måles usynlig først, så plasseres den. */}
      <div
        ref={bobleRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby="guide-tittel"
        aria-describedby="guide-tekst"
        className="guide-boble pointer-events-auto absolute w-[min(320px,calc(100vw-32px))] rounded-2xl bg-white p-4 text-zinc-900 shadow-xl"
        style={{
          left: plassering?.boble.x ?? 16,
          top: plassering?.boble.y ?? 16,
          opacity: klar ? 1 : 0,
          visibility: klar ? "visible" : "hidden",
          border: "0.5px solid rgba(0,0,0,0.08)",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-400" aria-live="polite">
            Steg {tilstand.steg + 1} av {GUIDE_STEG.length}
          </p>
          <button
            type="button"
            onClick={() => avslutt(false)}
            className="-mr-1 -mt-1 rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            aria-label="Avslutt omvisningen"
          >
            <i className="ti ti-x text-[15px]" />
          </button>
        </div>
        <h2 id="guide-tittel" className="mt-1 text-[15px] font-semibold" style={{ letterSpacing: "-0.01em" }}>
          {steg.tittel}
        </h2>
        <p id="guide-tekst" className="mt-1 text-sm leading-relaxed text-zinc-600">
          {steg.tekst}
        </p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="flex gap-1" aria-hidden>
            {GUIDE_STEG.map((s, i) => (
              <span
                key={s.id}
                className="h-1.5 w-1.5 rounded-full transition-colors"
                style={{ background: i <= tilstand.steg ? GRONN : "#e4e4e7" }}
              />
            ))}
          </div>
          <div className="flex gap-2">
            {tilstand.steg > 0 && (
              <button
                type="button"
                onClick={() => ga(-1)}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100"
              >
                Tilbake
              </button>
            )}
            <button
              ref={nesteRef}
              type="button"
              onClick={() => ga(1)}
              className="rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white"
              style={{ background: GRONN }}
            >
              {sisteSteg ? "Ferdig" : "Neste →"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
