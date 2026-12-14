// (Dec 13, Arthur: "when I drop assets, it's a different color than dropping a screenshot... We got to be consistent with colors")
// THE one drop look of the app (globals.css .da-drop-frame + .da-file-drop-card): the Assets drop, the AI chat and Help me all show it.
export function DropLook({ title, hint }: { title: string; hint: string }) {
  return (
    <>
      <div className="da-drop-frame" aria-hidden="true" />
      <div className="da-file-drop-card">
        <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 15V4m0 0-4 4m4-4 4 4" /><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" /></svg>
        <strong>{title}</strong>
        <span>{hint}</span>
      </div>
    </>
  );
}
