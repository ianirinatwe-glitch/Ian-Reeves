/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { useDismiss } from "../ui/primitives";
import type { Workstation } from "./useWorkstation";

/** Save / load named local configurations, share link and reset. */
export function ConfigBar({ ws }: { ws: Workstation }) {
  const [name, setName] = useState("");
  const [open, setOpen] = useState(false);
  const close = React.useCallback(() => setOpen(false), []);
  const ref = useDismiss(open, close);

  return (
    <div className="ow-row" style={{ gap: 8 }}>
      <div className="ow-row" style={{ gap: 6 }}>
        <input
          className="ow-input"
          style={{ width: 150, height: 32, paddingRight: 10, fontFamily: "var(--font)" }}
          placeholder="Name this setup"
          aria-label="Configuration name"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && ws.saveConfig(name) && setName("")}
        />
        <button type="button" className="ow-btn ow-btn-sm" onClick={() => ws.saveConfig(name) && setName("")}>
          Save
        </button>
      </div>

      <div className="ow-dd" ref={ref}>
        <button type="button" className="ow-btn ow-btn-sm" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen(!open)}>
          Saved ({ws.saved.length})
        </button>
        {open && (
          <div className="ow-menu" role="menu">
            {ws.saved.length === 0 && <div className="ow-sub" style={{ padding: 10 }}>Nothing saved yet.</div>}
            {ws.saved.map((c) => (
              <div key={c.name} className="ow-menu-item" role="menuitem" tabIndex={0}
                onClick={() => { ws.loadConfig(c); setOpen(false); }}
                onKeyDown={(e) => { if (e.key === "Enter") { ws.loadConfig(c); setOpen(false); } }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</span>
                <button type="button" className="ow-btn ow-btn-sm ow-btn-ghost ow-btn-danger" aria-label={`Delete ${c.name}`}
                  onClick={(e) => { e.stopPropagation(); ws.deleteConfig(c.name); }}>
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <button type="button" className="ow-btn ow-btn-sm" onClick={ws.shareLink}>Share link</button>
      <button type="button" className="ow-btn ow-btn-sm ow-btn-ghost" onClick={ws.reset}>Reset</button>
    </div>
  );
}
