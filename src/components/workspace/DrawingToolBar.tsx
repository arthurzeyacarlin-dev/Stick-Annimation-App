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
/* (Dec 12, Arthur: "Inconsistent working UI... he's doing this weird color, he's doing that weird color. It needs to look like they're all the
   same tool, not a separate app") the app's one blue, flat: no gradient, no glow, no pulse. On = blue, and the tool in his hand is blue too. */
.drawing-toolbar .drawing-mf-button.drawing-mf-button { --mf-spark: var(--da-panel, #1a1a1e); width: 44px; height: 44px; border-radius: 10px !important; border: 1px solid var(--da-line, #2c2c32) !important; background: transparent !important; color: var(--da-link, #4d94ff) !important; box-shadow: none !important; transition: background .12s, border-color .12s, color .12s; }
.drawing-toolbar .drawing-mf-button.drawing-mf-button:hover:enabled { background: var(--da-hover, #3a3a41) !important; border-color: var(--da-hover, #3a3a41) !important; color: #fff !important; }
body .drawing-toolbar.drawing-toolbar .drawing-mf-button.drawing-mf-button.drawing-mf-button[data-mf="on"] { --mf-spark: var(--da-accent, #0066ff); border-color: var(--da-accent, #0066ff) !important; background: var(--da-accent, #0066ff) !important; color: #fff !important; }
body .drawing-toolbar.drawing-toolbar .drawing-mf-button.drawing-mf-button.drawing-mf-button[data-mf="on"]:hover:enabled { background: var(--da-accent-hover, #1f7aff) !important; border-color: var(--da-accent-hover, #1f7aff) !important; }
body[data-multi-frame="on"] .drawing-toolbar.drawing-toolbar .drawing-tool-button.drawing-tool-button.drawing-tool-button.drawing-tool-button.drawing-tool-button[data-selected][data-selected],
body[data-multi-frame="on"] .drawing-toolbar.drawing-toolbar .drawing-tool-button.drawing-tool-button.drawing-tool-button.drawing-tool-button.drawing-tool-button[data-selected][data-selected]:hover { background: var(--da-accent, #0066ff) !important; color: #fff !important; border-color: var(--da-accent, #0066ff) !important; box-shadow: none !important; }
body[data-multi-frame="on"] .drawing-toolbar > .da-choice-pill { background: transparent !important; }
.drawing-toolbar .drawing-mf-button.drawing-mf-button:disabled { opacity: .4; cursor: default; }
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
  const [multiFrame, setMultiFrame] = useState<"on" | "off" | "plays" | "none">("none");
  useEffect(() => {
    const read = () => { const v = document.body.dataset.multiFrame; setMultiFrame(v === "on" ? "on" : v === "off" ? "off" : document.body.dataset.multiFramePlays !== undefined ? "plays" : "none"); };
    read();
    const watcher = new MutationObserver(read);
    watcher.observe(document.body, { attributes: true, attributeFilter: ["data-multi-frame", "data-multi-frame-plays"] });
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
            data-tooltip={multiFrame === "on" ? "Multi-Frame is on" : "Multi-Frame: change one thing in the whole animation"}
            data-tooltip-side="right"
            onClick={() => window.dispatchEvent(new CustomEvent(multiFrame === "plays" ? "diamond:multi-frame-on" : MULTI_FRAME_TOGGLE_EVENT))}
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
