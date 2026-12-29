/** Vehicle design state: autosave, undo and analysis. */
import { useCallback, useEffect, useMemo, useState } from "react";
import { analyseDesign } from "../vehicle/analysis";
import { parseDesign, starterDesign } from "../vehicle/design";
import type { VehicleDesign } from "../vehicle/types";

const KEY = "omega_vehicle_design";

function load(): { design: VehicleDesign; linked: boolean } {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const data = JSON.parse(raw);
      const design = parseDesign(data.design);
      if (design) return { design, linked: data.linked === true };
      localStorage.setItem(`${KEY}_unreadable`, raw); // keep a copy before autosave replaces it
    }
  } catch {
    /* storage unavailable or corrupt: start fresh */
  }
  return { design: starterDesign(), linked: false };
}

/** @param restoreLink false when a share link supplies the inputs, so the design must not overwrite them. */
export function useDesign(restoreLink: boolean) {
  const [initial] = useState(load);
  const [design, setCurrent] = useState(initial.design);
  const [history, setHistory] = useState<VehicleDesign[]>([]);
  const [linked, setLinked] = useState(restoreLink && initial.linked);

  const setDesign = useCallback((next: VehicleDesign) => {
    setCurrent((prev) => {
      setHistory((h) => (h[h.length - 1] === prev ? h : [...h.slice(-49), prev]));
      return next;
    });
  }, []);

  const undoDesign = useCallback(() => {
    const last = history[history.length - 1];
    if (!last) return;
    setCurrent(last);
    setHistory(history.slice(0, -1));
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ design, linked }));
    } catch {
      /* private mode or quota: the design lives for this session only */
    }
  }, [design, linked]);

  const analysis = useMemo(() => analyseDesign(design), [design]);
  return { design, setDesign, undoDesign, canUndo: history.length > 0, linked, setLinked, analysis };
}
