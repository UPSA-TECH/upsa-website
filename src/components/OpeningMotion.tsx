'use client';

import { useEffect, useState } from 'react';

// The same map the portal sign-in uses. Only its shapes are read: its own
// <style> uses generic class names that would leak into the page.
const MAP_URL = '/images/portal/us-map.svg';
const INTRO_KEY = 'upsa-intro-seen';

// Timeline in ms: map, dots one by one, lines, then the map dims and the
// title comes forward. Dim and title times live in opening-motion.css.
const DOTS_START = 300;
const DOT_STEP = 60;
const ARCS_START = 1200;
const ARC_STEP = 40;
const LEAVE_AT = 4600;
const LEAVE_FOR = 400;

type MapShapes = { land: string; arcs: string[]; dots: { x: number; y: number }[] };

async function loadMap(): Promise<MapShapes | null> {
  try {
    const res = await fetch(MAP_URL);
    if (!res.ok) return null;
    const doc = new DOMParser().parseFromString(await res.text(), 'image/svg+xml');
    return {
      land: doc.querySelector('.nation')?.getAttribute('d') ?? '',
      arcs: Array.from(doc.querySelectorAll('.arc'), el => el.getAttribute('d') ?? ''),
      dots: Array.from(doc.querySelectorAll('circle.dot'), el => ({
        x: Number(el.getAttribute('cx')),
        y: Number(el.getAttribute('cy')),
      })),
    };
  } catch {
    return null;
  }
}

export default function OpeningMotion({ logo }: { logo: string }) {
  const [visible, setVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const [map, setMap] = useState<MapShapes | null>(null);

  useEffect(() => {
    const unlock = () => document.body.classList.remove('intro-lock');
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(INTRO_KEY) === 'true';
      window.sessionStorage.setItem(INTRO_KEY, 'true');
    } catch {}
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (seen || reduceMotion) {
      const t = window.setTimeout(() => {
        setVisible(false);
        unlock();
      }, 0);
      return () => window.clearTimeout(t);
    }

    let live = true;
    loadMap().then(shapes => {
      if (live) setMap(shapes);
    });
    const leaveTimer = window.setTimeout(() => setLeaving(true), LEAVE_AT);
    const removeTimer = window.setTimeout(() => {
      setVisible(false);
      unlock();
    }, LEAVE_AT + LEAVE_FOR);

    return () => {
      live = false;
      window.clearTimeout(leaveTimer);
      window.clearTimeout(removeTimer);
      unlock();
    };
  }, []);

  if (!visible) return null;

  return (
    <div className={`opening-motion${leaving ? ' is-leaving' : ''}`} aria-hidden="true">
      {map && (
        <svg className="opening-map" viewBox="0 0 1440 860" preserveAspectRatio="xMidYMid meet">
          <defs>
            {map.arcs.map((d, i) => (
              <mask key={i} id={`opening-arc-${i}`} maskUnits="userSpaceOnUse" x="0" y="0" width="1440" height="860">
                <path
                  d={d}
                  pathLength={1}
                  className="opening-arc-reveal"
                  style={{ animationDelay: `${ARCS_START + i * ARC_STEP}ms` }}
                />
              </mask>
            ))}
          </defs>
          <path className="opening-land" d={map.land} />
          {map.arcs.map((d, i) => (
            <path key={i} className="opening-arc" d={d} mask={`url(#opening-arc-${i})`} />
          ))}
          {map.dots.map((dot, i) => (
            <circle
              key={i}
              className="opening-dot"
              cx={dot.x}
              cy={dot.y}
              r={5}
              style={{ animationDelay: `${DOTS_START + i * DOT_STEP}ms` }}
            />
          ))}
        </svg>
      )}

      <div className="opening-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo} alt="" className="opening-logo" />
        <span className="opening-word">UPSA</span>
        <span className="opening-caption">United Pakistani Students and Alumni Association</span>
      </div>
    </div>
  );
}
