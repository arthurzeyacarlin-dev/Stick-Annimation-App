"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DropLook } from "../ui/DropLook";
import { MAX_SHOTS, screenshotPicture, screenshotsPicture } from "../workspace/ai/v1/v1Screenshot";
import { V1_SHOT_LIMITS, type V1CanvasLimits } from "../../lib/ai/v1Animator/v1AnimatorContract";
import { AssistantDictationCapture, type DictationView } from "../../lib/assistant/assistantDictationCapture";
import type { useAssistantSessions } from "./useAssistantSessions";
import styles from "./diamondAssistant.module.css";
import { CreditRing } from "../account/CreditRing";
import { ChatDictateButton, ChatDictationPanel, ChatDictationStatus, ChatEffortPicker, ChatSendButton, ChatStopButton, ChatToolsRow, chatComposerStyles, pickAutoEffort, type ChatEffort } from "../ui/ChatComposerParts";

const SHOT_LIMITS: V1CanvasLimits = { ...V1_SHOT_LIMITS, mediaType: "image/jpeg" }; // (Dec 14) the same size as the AI Animator

export function AssistantComposer({ chats }: { chats: ReturnType<typeof useAssistantSessions> }) {
  const [dictation, setDictation] = useState<DictationView>({ phase: "idle", seconds: 0, message: "", levels: [] });
  const capture = useRef<AssistantDictationCapture | null>(null);
  const currentChats = useRef(chats);
  const input = useRef<HTMLTextAreaElement>(null);
  const [effort, setEffort] = useState<ChatEffort>("auto");
  // Effort always starts on Auto: a new chat or another chat goes back to Auto (Arthur).
  const selectedChatId = chats.selected?.id ?? null;
  useEffect(() => { setEffort("auto"); }, [selectedChatId]);
  useLayoutEffect(() => { currentChats.current = chats; });
  useEffect(() => {
    const controller = new AssistantDictationCapture(setDictation, text => {
      const current = currentChats.current;
      const next = current.draft ? `${current.draft}${/\s$/.test(current.draft) ? "" : " "}${text}` : text;
      if (next.length > 12000) return false;
      current.setDraft(next); input.current?.focus(); return true;
    }, "assistant");
    capture.current = controller;
    const leave = () => controller.cancel("Dictation stopped because you left the Assistant. Nothing was inserted.");
    const hide = () => { if (document.hidden) leave(); };
    window.addEventListener("pagehide", leave); window.addEventListener("popstate", leave); document.addEventListener("visibilitychange", hide);
    return () => { window.removeEventListener("pagehide", leave); window.removeEventListener("popstate", leave); document.removeEventListener("visibilitychange", hide); controller.dispose(); capture.current = null; };
  }, []);
  // (Dec 13, Arthur: "I can't drop screenshots to the AI assistant help me... they're able to review screenshots too") the same picture
  // drop as the AI chat: the same look (DropLook), paste, or the picture button. The picture goes with the next message only.
  const root = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null);
  const [dropHost, setDropHost] = useState<HTMLElement | null>(null), [dragging, setDragging] = useState(false), [shotNote, setShotNote] = useState<string | null>(null);
  // (Dec 14, Arthur: "post more than one screenshot"; Help and the AI Animator work the same) up to 4 pictures, one card each;
  // they go to the assistant together as one numbered picture (v1Screenshot.ts), so what is sent stays one picture as before
  const [pics, setPics] = useState<{ file: Blob; preview: string }[]>([]);
  const picsRef = useRef(pics); picsRef.current = pics;
  const sendAs = async (list: { file: Blob; preview: string }[]) => {
    setPics(list);
    if (!list.length) { currentChats.current.setShot(null); return; }
    const pic = await screenshotsPicture(list.map((p) => p.file), SHOT_LIMITS);
    if (pic) currentChats.current.setShot({ mediaType: pic.mediaType as "image/jpeg", data: pic.data, preview: list[0].preview });
    else setShotNote("Those pictures couldn't be used. Try PNG, JPG or WebP.");
  };
  useEffect(() => { if (!chats.shot && picsRef.current.length) setPics([]); }, [chats.shot]);   // sent (or cleared): the cards go too
  const take = async (picked: Blob | null | undefined) => {
    if (!picked) return;
    const made = await screenshotPicture(picked, SHOT_LIMITS);
    if (!made) { setShotNote("That picture couldn't be used. Try a PNG, JPG or WebP."); return; }
    if (picsRef.current.length >= MAX_SHOTS) { setShotNote(`Up to ${MAX_SHOTS} pictures at a time.`); return; }
    const next = [...picsRef.current, { file: picked, preview: made.preview }]; picsRef.current = next;
    setShotNote(null); await sendAs(next); input.current?.focus();
  };
  const takeRef = useRef(take); takeRef.current = take;
  useEffect(() => {
    const host = (root.current?.closest("[data-assistant-drop]") ?? root.current?.parentElement) as HTMLElement | null;
    if (!host) return;
    setDropHost(host); host.setAttribute("data-ai-drop-zone", "");   // (the editor's Assets drop leaves it alone)
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    const files = (e: DragEvent) => Boolean(e.dataTransfer && [...e.dataTransfer.types].includes("Files"));
    let depth = 0;
    const enter = (e: DragEvent) => { if (!files(e) || !host.offsetParent) return; depth += 1; setDragging(true); };
    const leave = (e: DragEvent) => { if (!files(e)) return; depth = Math.max(0, depth - 1); if (depth === 0 || !e.relatedTarget) { depth = 0; setDragging(false); } };
    const end = () => { depth = 0; setDragging(false); };
    const over = (e: DragEvent) => { if (!files(e)) return; e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = "copy"; };
    const drop = (e: DragEvent) => { if (!files(e)) return; e.preventDefault(); end(); const fs = [...(e.dataTransfer?.files ?? [])].filter((x) => x.type.startsWith("image/")); if (fs.length) void (async () => { for (const f of fs) await takeRef.current(f); })(); else setShotNote("Only pictures can be dropped here (PNG, JPG or WebP)."); };
    window.addEventListener("dragenter", enter); window.addEventListener("dragleave", leave); window.addEventListener("drop", end); window.addEventListener("dragend", end);
    host.addEventListener("dragover", over); host.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter); window.removeEventListener("dragleave", leave); window.removeEventListener("drop", end); window.removeEventListener("dragend", end);
      host.removeEventListener("dragover", over); host.removeEventListener("drop", drop); host.removeAttribute("data-ai-drop-zone");
    };
  }, []);
  const active = dictation.phase !== "idle";
  const send = () => { if (active) capture.current?.cancel(); void chats.send(effort === "auto" ? pickAutoEffort(chats.draft) : effort); };
  const pending = chats.selected?.turns.at(-1)?.status === "pending";
  const full = !chats.selected && chats.sessions.length >= 50;
  const disabled = !chats.ready || chats.storageBlocked || chats.busy || pending || full;
  return <div className={styles.composerArea} ref={root}>
    {dragging && dropHost && createPortal(<div className={styles.shotDrop} aria-hidden="true"><DropLook title="Drop your picture here" hint="The assistant sees it with your message" /></div>, dropHost)}
    <form className={chatComposerStyles.box} onSubmit={event => { event.preventDefault(); send(); }} aria-label="Message composer">
      <label htmlFor="assistant-message" className={styles.srOnly}>Message the Assistant</label>
      {chats.shot && <div className={styles.shotTray}>{(pics.length ? pics : [{ preview: chats.shot.preview }]).map((p, n) => <div className={styles.shotCard} key={n}><img src={p.preview} alt={`Picture ${n + 1}, sent with your next message`} /><button type="button" aria-label={`Remove picture ${n + 1}`} onClick={() => void sendAs(pics.filter((_, i) => i !== n))}><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button></div>)}</div>}
      {shotNote && <p className={styles.shotNote} role="status">{shotNote}</p>}
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ""; void (async () => { for (const f of fs) await take(f); })(); }} />
      <textarea onPaste={(e) => { const fs = [...e.clipboardData.items].filter((i) => i.type.startsWith("image/")).map((i) => i.getAsFile()).filter((f): f is File => Boolean(f)); if (fs.length) { e.preventDefault(); void (async () => { for (const f of fs) await take(f); })(); } }} ref={input} id="assistant-message" value={chats.draft} onChange={event => chats.setDraft(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (!disabled) send(); } }} placeholder="Ask about Diamond Animator" rows={2} maxLength={12000} aria-describedby="assistant-preview-note" />
      {active
        ? <ChatDictationPanel dictation={dictation} onCancel={() => { capture.current?.cancel(); input.current?.focus(); }} onStop={() => void capture.current?.stop()} />
        : <ChatToolsRow
          left={<div style={{ display: "flex", gap: 6, alignItems: "center", minWidth: 0 }}><ChatEffortPicker value={effort} onChange={setEffort} disabled={chats.busy || chats.storageBlocked} /></div>}
          right={<>
            <CreditRing busy={pending} />
            <button type="button" className={styles.shotAdd} aria-label="Add a picture" title="Add pictures or screenshots, up to 4 (you can also paste or drop them here)" disabled={disabled} onClick={() => file.current?.click()}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h7" /><circle cx="8.5" cy="9.5" r="1.5" /><path d="m21 15-4.5-4.5L7 20" /><path d="M16 5h6M19 2v6" /></svg></button>
            <ChatDictateButton disabled={active} onClick={() => void capture.current?.start()} />
            {pending ? <ChatStopButton label="Cancel answer" onClick={() => void chats.cancel()} /> : <ChatSendButton disabled={disabled || (!chats.draft.trim() && !chats.shot)} />}
          </>}
        />}
    </form>
    <p id="assistant-preview-note" className={styles.previewNote}>{full ? "You have 50 saved chats. Delete a chat before creating another." : "Explains Diamond Animator. Can’t edit your projects. Answers may use web search; voice is sent to OpenAI to type it and isn’t saved."}</p>
    <ChatDictationStatus dictation={dictation} />
    <div className={styles.notice} role="status">{chats.notice}{(chats.storageBlocked || chats.pausedJobs.length > 0) && <button className={styles.reconnect} type="button" onClick={chats.retryConnection}>Reconnect / retry saving</button>}</div>
  </div>;
}
