import { useEffect, useState } from "react";
import { TextIcon, PencilIcon, EraserIcon, FillIcon, LassoIcon, SelectIcon, KnifeIcon, ShapeIcon, MultiFrameIcon } from "@/src/components/ui/ToolIcons";

// (Arthur, Nov 28: "it needs to actually be a part of the toolbar on the left side... when I click on it, I want it to be a beautiful
// blue because it's different") MULTI-FRAME sits at the top of the tools, on a computer. It is not a tool you pick: it is a switch for
// all of them. The switch itself lives with the Multi-Frame bar (V1FixBar): this button asks it to turn, and shows what it says
// (the page's own data-multi-frame: "on", "off", or anything else = not there right now). On a phone the same switch is shown right
// above the tools by the bar itself, so this one is hidden there (the phone rows are counted for the eight tools).
export const MULTI_FRAME_TOGGLE_EVENT = "diamond:multi-frame-toggle";
const MULTI_FRAME_CSS = `
.drawing-mf-wrap { display: flex; flex-direction: column; align-items: center; gap: 6px; }
.drawing-mf-wrap::after { content: ""; width: 26px; height: 1px; background: var(--da-line, #2c2c32); }
.drawing-toolbar .drawing-mf-button.drawing-mf-button { --mf-spark: var(--da-panel, #1a1a1e); width: 44px; height: 44px; border-radius: 12px !important; border: 1px solid rgba(0, 102, 255, .55) !important; background: rgba(0, 102, 255, .08) !important; color: var(--da-link, #4d94ff) !important; transition: background .15s, box-shadow .2s, border-color .15s, color .15s; }
.drawing-toolbar .drawing-mf-button.drawing-mf-button:hover:enabled { background: linear-gradient(140deg, rgba(77, 148, 255, .5) 0%, rgba(31, 122, 255, .5) 40%, rgba(0, 102, 255, .5) 100%) !important; border-color: #4d94ff !important; color: #fff !important; box-shadow: 0 0 0 1px rgba(0, 102, 255, .6), 0 0 18px rgba(0, 110, 255, .6) !important; }
.drawing-toolbar .drawing-mf-button.drawing-mf-button[data-mf="on"] { --mf-spark: #0066ff; border-color: rgba(255, 255, 255, .55) !important; color: #fff !important;
  background: linear-gradient(140deg, #4d94ff 0%, #1f7aff 40%, #0066ff 100%) !important; box-shadow: 0 0 0 1px rgba(0, 102, 255, .9), 0 0 16px rgba(0, 110, 255, .75), 0 0 34px rgba(0, 102, 255, .4) !important; animation: drawing-mf-glow 2.4s ease-in-out infinite; }
body .drawing-toolbar.drawing-toolbar .drawing-mf-button.drawing-mf-button.drawing-mf-button[data-mf="on"]:hover:enabled { background: linear-gradient(140deg, #7fb4ff 0%, #4d94ff 40%, #1f7aff 100%) !important; border-color: #fff !important; box-shadow: 0 0 0 1px rgba(140, 190, 255, 1), 0 0 22px rgba(0, 110, 255, .95), 0 0 46px rgba(0, 102, 255, .55) !important; }
/* (Arthur, Nov 28: "when I click on the buttons, like select, lasso, they are blue when selected, not just a blue outline") while
   Multi-Frame is on, the tool that is picked is the same beautiful blue; the others keep their blue outline */
body[data-multi-frame="on"] .drawing-toolbar.drawing-toolbar .drawing-tool-button.drawing-tool-button.drawing-tool-button.drawing-tool-button.drawing-tool-button[data-selected][data-selected],
body[data-multi-frame="on"] .drawing-toolbar.drawing-toolbar .drawing-tool-button.drawing-tool-button.drawing-tool-button.drawing-tool-button.drawing-tool-button[data-selected][data-selected]:hover { background: linear-gradient(140deg, #4d94ff 0%, #1f7aff 40%, #0066ff 100%) !important; color: #fff !important; border-color: rgba(255, 255, 255, .5) !important; outline-color: rgba(255, 255, 255, .35) !important; box-shadow: 0 0 0 1px rgba(0, 102, 255, .9), 0 0 14px rgba(0, 110, 255, .6) !important; }
body[data-multi-frame="on"] .drawing-toolbar > .da-choice-pill { background: transparent !important; }
body[data-multi-frame="on"] .drawing-toolbar .drawing-tool-button:not([data-selected]):not(.drawing-mf-button):hover:enabled { background: rgba(0, 102, 255, .22) !important; border-color: transparent !important; color: #fff !important; box-shadow: 0 0 14px rgba(0, 110, 255, .45) !important; }
.drawing-toolbar .drawing-mf-button.drawing-mf-button:disabled { opacity: .4; cursor: default; }
@keyframes drawing-mf-glow { 0%, 100% { box-shadow: 0 0 0 1px rgba(0, 102, 255, .9), 0 0 14px rgba(0, 110, 255, .65), 0 0 28px rgba(0, 102, 255, .3); } 50% { box-shadow: 0 0 0 1px rgba(120, 180, 255, .95), 0 0 20px rgba(0, 110, 255, .9), 0 0 42px rgba(0, 102, 255, .5); } }
@media (prefers-reduced-motion: reduce) { .drawing-toolbar .drawing-mf-button.drawing-mf-button[data-mf="on"] { animation: none; } }
html[data-device="phone"] .drawing-mf-slot, html[data-device="tablet"] .drawing-mf-slot { display: none !important; }
@media (max-width: 900px), (max-height: 500px) and (orientation: landscape) { .drawing-mf-slot { display: none !important; } }
`;
const TOOL_NAMES = ["Select", "Lasso", "Brush", "Eraser", "Fill", "Text", "Shape", "Knife"] as const;
export type DrawingToolName = (typeof TOOL_NAMES)[number];
export type DrawingShapeType = "Square" | "Triangle" | "Circle";

type DrawingToolBarProps = {
  activeTool: DrawingToolName;
  onToolSelect: (tool: DrawingToolName) => void;
  rightPanelWidth: number;
};

export function DrawingToolBar({
  activeTool,
  onToolSelect,
  rightPanelWidth,
}: DrawingToolBarProps) {
  // what the Multi-Frame switch says right now (the bar writes it on the page's body)
  const [multiFrame, setMultiFrame] = useState<"on" | "off" | "none">("none");
  useEffect(() => {
    const read = () => { const v = document.body.dataset.multiFrame; setMultiFrame(v === "on" ? "on" : v === "off" ? "off" : "none"); };
    read();
    const watcher = new MutationObserver(read);
    watcher.observe(document.body, { attributes: true, attributeFilter: ["data-multi-frame"] });
    return () => watcher.disconnect();
  }, []);
  return (
    <div
      data-workspace-tool-bar="true"
      className="drawing-toolbar"
      style={{
        height: 56,
        width: `calc(100% - ${rightPanelWidth}px)`,
        boxSizing: "border-box",
        borderTop: "1px solid var(--da-line, #2c2c32)",
        borderRight: "1px solid var(--da-line, #2c2c32)",
        background: "var(--da-panel, #1a1a1e)",
        display: "grid",
        gridTemplateColumns: "repeat(8, minmax(42px, 1fr))",
        alignItems: "center",
        padding: 0,
        gap: 0,
        flexShrink: 0,
      }}
    >
      <style>{MULTI_FRAME_CSS}</style>
      {/* (two boxes deep on purpose: the sliding highlight under the picked TOOL only looks at the tools themselves) */}
      <div className="drawing-mf-slot" style={{ position: "relative", display: "flex", justifyContent: "center", minWidth: 42 }}>
        <span className="drawing-mf-wrap">
          <button
            type="button"
            className="drawing-tool-button drawing-mf-button"
            data-multi-frame-button=""
            data-tour="fix-frames"
            data-hover="bright"
            data-mf={multiFrame}
            disabled={multiFrame === "none"}
            aria-label={multiFrame === "on" ? "Multi-Frame is on. Turn it off" : "Multi-Frame: turn it on"}
            data-tooltip={multiFrame === "on" ? "Multi-Frame is on" : "Multi-Frame: one change on many frames"}
            data-tooltip-side="right"
            onClick={() => window.dispatchEvent(new CustomEvent(MULTI_FRAME_TOGGLE_EVENT))}
            style={{ display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box", cursor: "pointer", padding: 0, outline: "none", appearance: "none", userSelect: "none" }}
          >
            <MultiFrameIcon size={24} />
          </button>
        </span>
      </div>
      {TOOL_NAMES.map((t) => {
        const isSelected = activeTool === t;

        return (
          <div key={t} style={{ position: "relative", display: "flex", justifyContent: "center", minWidth: 42 }}>
            <button
              data-workspace-tool={t.toLowerCase()}
              type="button"
              aria-label={t === "Shape" ? "Shape tool" : t === "Knife" ? "Knife tool" : t === "Brush" ? "Pencil" : t}
              data-tooltip={t === "Shape" ? "Shape tool" : t === "Knife" ? "Knife tool" : t === "Brush" ? "Pencil" : t}
              data-tooltip-side="right"
              onClick={() => onToolSelect(t)}
              aria-pressed={isSelected}
              data-selected={isSelected ? "true" : undefined}
              className="drawing-tool-button"
              // Workspace makeover (Arthur 2026-10-26): quiet tools, the chosen one solid bright blue (look in globals.css).
              style={{
                width: 60,
                height: 44,
                borderRadius: 10,
                border: "1px solid transparent",
                background: "transparent",
                display: "flex",
                flexDirection: "column",
                gap: 3,
                alignItems: "center",
                justifyContent: "center",
                boxSizing: "border-box",
                color: isSelected ? "#ffffff" : "var(--da-muted, #a3a3ab)",
                fontSize: 11,
                fontWeight: 700,
                userSelect: "none",
                cursor: "pointer",
                padding: 0,
                outline: "none",
                appearance: "none",
              }}
            >
          {t === "Knife" ? (
            <KnifeIcon size={20} />
          ) : t === "Shape" ? (
            <ShapeIcon size={20} />
          ) : t === "Text" ? (
            <TextIcon size={20} />
          ) : t === "Fill" ? (
            <FillIcon size={20} />
          ) : t === "Eraser" ? (
            <EraserIcon size={20} />
          ) : t === "Brush" ? (
            <PencilIcon size={20} />
          ) : t === "Lasso" ? (
            <LassoIcon size={20} />
          ) : t === "Select" ? (
            <SelectIcon size={20} />
          ) : (
            t[0]
          )}
              <span className="drawing-tool-label" aria-hidden="true">{t === "Brush" ? "Pencil" : t}</span>
            </button>

          </div>
        );
      })}
    </div>
  );
}
