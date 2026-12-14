"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ReportProblemForm } from "@/src/components/chrome/ReportProblemDialog";
import { AssistantConversation } from "@/src/components/assistant/AssistantConversation";
import { AssistantComposer } from "@/src/components/assistant/AssistantComposer";
import { useAssistantSessions } from "@/src/components/assistant/useAssistantSessions";
import assistantStyles from "@/src/components/assistant/diamondAssistant.module.css";
import { DiamondLogo } from "@/src/components/chrome/DiamondLogo";
import { CloseButton } from "@/src/components/ui/CloseButton";
import { cleanTicketMessage, OPEN_HELP_EVENT, ticketAreaLabel, TICKET_MESSAGE_MAX } from "@/src/lib/support/supportRules";
import { brainSay, currentBrain, currentTutorial, subscribeTeach } from "@/src/lib/learn/teach";
// (Dec 4, Fable review) one thing asking for attention at a time: no Help me over the tutorial's welcome or end card
const tutorialCard = () => { const t = currentTutorial(); return Boolean(t?.welcome); };
import { readView, showMe, findTarget, openAi } from "@/src/components/learn/HelpCard";
import type { Answer } from "@/src/lib/learn/brain";
import { HELP_ASK } from "@/src/lib/learn/helpAsk";
// (Dec 4, 19:06, Arthur: "be consistent with colors, button hover, shapes... the message boxes look different") the real Assistant page's own parts
import chat from "@/src/components/assistant/diamondAssistant.module.css";
import { AssistantText } from "@/src/components/assistant/AssistantText";
import { ChatSendButton, ChatToolsRow, chatComposerStyles } from "@/src/components/ui/ChatComposerParts";
import styles from "./HelpBubble.module.css";

// SPEC-0027 (Nov 26, dad: beta users' problems fixed within 1 hour) + (Dec 4, Arthur: help on demand "almost like an AI"):
// HELP ME, the same button in the same corner on every screen, the editor too (there it sits at the canvas's bottom right).
//   Help me          — the next step for this screen at once (free, no AI: brain.answer), "Show me" rings the real button,
//                      and "Ask anything": a cheap AI answers knowing what is on the screen (free, 20 a day: /api/help-me)
//   Talk to a person — free: a ticket in the problem-report inbox; Arthur gets an instant email
//   My messages      — the person's tickets with Arthur's replies; they can answer back. A red dot when a reply is unread.
// A quiet blue dot = the app saw a struggle it can't name: pressing Help me gives that answer first.
// The panel floats over the page (the canvas never resizes). Not shown on /assistant, which IS the full Help chat.
type View = "now" | "person" | "messages";
type MyMessage = { id: string; createdAt: number; kind: "user" | "owner"; text: string };
type MyTicket = { id: string; createdAt: number; text: string; status: string; area: string; hasScreenshot: boolean; lastActivityAt: number; userUnread: boolean; messages: MyMessage[] };

const POLL_MS = 2 * 60 * 1000;
const when = (time: number) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(time);
const statusWords = (status: string) => status === "done" ? "Solved" : status === "working" ? "We're on it" : "Sent";

export function HelpBubble() {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("now");
  const [everOpened, setEverOpened] = useState(false);
  const [unread, setUnread] = useState(0);
  const [dot, setDot] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [focusAsk, setFocusAsk] = useState(0);
  const [corner, setCorner] = useState<{ right: number; bottom: number } | null>(null);
  const inEditor = useRef(false);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);

  // The red dot: does the person have an unread reply from Arthur? Asked every 2 minutes while the page is visible + on focus.
  const askUnread = useCallback(async () => {
    if (document.hidden) return;
    try {
      const response = await fetch("/api/support/mine?count=1", { cache: "no-store" });
      const body = await response.json() as { unread?: unknown };
      if (response.ok && typeof body.unread === "number") setUnread(body.unread);
    } catch { /* keep the dot as it is */ }
  }, []);
  useEffect(() => {
    const first = window.setTimeout(() => void askUnread(), 0);
    const timer = window.setInterval(() => void askUnread(), POLL_MS);
    const onFocus = () => void askUnread();
    window.addEventListener("focus", onFocus);
    return () => { window.clearTimeout(first); window.clearInterval(timer); window.removeEventListener("focus", onFocus); };
  }, [askUnread]);
  // the quiet blue dot: a struggle the app can't name (brain.ts)
  const [, bump] = useState(0);   // (the tutorial's welcome/end card hides Help me: redraw when it changes)
  useEffect(() => subscribeTeach(() => { setDot(Boolean(currentBrain()?.hasDot())); bump((n) => n + 1); }), []);
  // (Dec 4) in the editor the button sits at the bottom right of the drawing area (above the timeline, left of the panel): every screen corner there holds a tool or the timeline
  useEffect(() => {
    const place = () => {
      const host = document.documentElement.getAttribute("data-home-view") === "animationWorkspace" ? document.querySelector('[data-tour="canvas"]') : null;
      const r = host?.getBoundingClientRect();
      // (the timeline's ruler and layer rows can rise above its own box: its highest part counts)
      const tl = r ? document.querySelector('[data-tour="timeline"]') : null;
      const floor = r ? Math.min(r.bottom, ...(tl ? [tl, ...tl.children].map((el) => el.getBoundingClientRect().top) : [])) : 0;
      const next = r && r.width > 200 ? { right: Math.max(12, window.innerWidth - r.right + 14), bottom: Math.max(12, window.innerHeight - floor + 12) } : null;
      // (Dec 13 15:31, Arthur found Help me left open from the home screen showing inside the editor: "I don't want the users to see that
      // ever") going into the editor closes it; there it opens only from the editor's own Help menu
      if (!inEditor.current && next) setOpen(false);
      inEditor.current = Boolean(next);
      setCorner((was) => (was?.right === next?.right && was?.bottom === next?.bottom ? was : next));
      setDot(Boolean(currentBrain()?.hasDot()));   // (a dot from what the screen showed comes without a note to listen to)
    };
    place();
    const timer = window.setInterval(place, 1000);
    window.addEventListener("resize", place);
    return () => { window.clearInterval(timer); window.removeEventListener("resize", place); };
  }, []);

  const openOn = useCallback((want: View, ask = false) => {
    setAnswer(currentBrain()?.answer(readView(window.location.pathname)) ?? null);
    brainSay({ kind: "help-opened" });
    setView(want); setEverOpened(true); setOpen(true);
    if (ask) setFocusAsk((n) => n + 1);
  }, []);
  // The editor's Help menu and a card's "Not what you meant? Ask" open the panel on a given part.
  useEffect(() => {
    const onOpen = (event: Event) => {
      const want = (event as CustomEvent<unknown>).detail;
      openOn(want === "person" || want === "messages" ? want : "now", want === "ask");
    };
    window.addEventListener(OPEN_HELP_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_HELP_EVENT, onOpen);
  }, [openOn]);

  useEffect(() => {
    if (!open) return;
    // (Dec 13) Escape closes an open menu inside (Effort, Role) first, never the whole box with it
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !document.querySelector(`#${CSS.escape(panelId)} [aria-expanded="true"]`)) { setOpen(false); buttonRef.current?.focus(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (pathname === "/assistant") return null;

  const toggle = () => { if (open) setOpen(false); else openOn(unread > 0 ? "messages" : "now"); };

  return (
    <>
      {/* (Dec 4, 20:14, Arthur: "why is there a help button inside the editor? They can just talk to the animator") not in the editor */}
      {!corner && !tutorialCard() && (
      <button ref={buttonRef} type="button" className={styles.bubble} data-open={open ? "true" : "false"} data-help-me="" data-in-editor={corner ? "" : undefined} aria-expanded={open} aria-controls={panelId}
        style={corner ? { right: (corner as { right: number; bottom: number }).right, bottom: (corner as { right: number; bottom: number }).bottom } : undefined}
        aria-label={unread > 0 ? "Help me — you have a new reply" : "Help me"} title="Help me: your next step, or ask anything" onClick={toggle}>
        {open ? <CloseIcon /> : <HelpIcon />}<span className={styles.label}>Help me</span>
        {unread > 0 && !open ? <span className={styles.dot} aria-hidden="true" /> : null}
      </button>
      )}
      {everOpened && (
        <section id={panelId} className={styles.panel} hidden={!open} aria-label="Help">
          <header className={styles.head}>
            <div className={styles.tabs} role="tablist" aria-label="Help">
              <Tab view="now" current={view} onPick={setView}>Help me</Tab>
              <Tab view="person" current={view} onPick={setView}>Talk to a person</Tab>
              <Tab view="messages" current={view} onPick={setView}>My messages{unread > 0 && <span className={styles.tabDot} aria-label=" (new reply)" />}</Tab>
            </div>
            <CloseButton label="Close help" onClick={() => { setOpen(false); buttonRef.current?.focus(); }} />
          </header>
          <div className={styles.body}>
            {view === "now" && <HelpAssistant />}
            {view === "person" && <BubblePerson onSeeMessages={() => setView("messages")} />}
            {view === "messages" && <BubbleMessages onRead={() => setUnread(0)} onPerson={() => setView("person")} />}
          </div>
        </section>
      )}
    </>
  );
}

/** (Dec 13 15:00, Arthur: "When I click Help me ... I want it to show the AI assistant, literally the AI assistant ... like the AI assistant
 *  page, but compacted") Help me IS the Assistant page, smaller: the same chats (saved with the page's), the same message box (Auto / Low /
 *  Medium / High, voice, send), the same Claude. The old small chat (HelpNow, below) is no longer shown. */
function HelpAssistant() {
  const chats = useAssistantSessions();
  const [fresh, setFresh] = useState(0);
  return (
    <div className={assistantStyles.mini} data-help-assistant="" data-assistant-drop="">
      {chats.selected && <div className={styles.miniBar}>
        <button type="button" className={styles.linkButton} onClick={() => { setFresh((n) => n + 1); chats.newChat(); }}>+ New chat</button>
        <Link href="/assistant" className={styles.link}>All chats</Link>
      </div>}
      <AssistantConversation key={chats.selectedId ?? "blank"} chats={chats} mark={<DiamondLogo />} />
      <AssistantComposer key={`${chats.selectedId ?? "blank"}:${fresh}`} chats={chats} />
    </div>
  );
}
void HelpNow;   // (kept for one review round, in case Arthur wants the old small chat back)

function Tab({ view, current, onPick, children }: { view: View; current: View; onPick: (view: View) => void; children: React.ReactNode }) {
  return <button type="button" role="tab" aria-selected={view === current} className={styles.tab} onClick={() => onPick(view)}>{children}</button>;
}

/** (Dec 4, 19:01, Arthur: "I want like an AI chat session... in a tiny card from the pop-up of Help me") Help me is a small chat: the
 *  assistant's first message is the next step for this screen (instant, free, with Show me), then he talks to the cheap Help assistant
 *  (the same /api/help-me: one question at a time, the screen note and the last turns go with it). The chat stays for the visit. */
type Turn = { who: "me" | "ai"; text: string; error?: boolean };
let chatLog: Turn[] = [];
function HelpNow({ answer, focusAsk, onClose, onPerson }: { answer: Answer | null; focusAsk: number; onClose: () => void; onPerson: () => void }) {
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>(chatLog);
  const [left, setLeft] = useState<number | undefined>(undefined);
  const [asking, setAsking] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputId = useId();
  useEffect(() => { inputRef.current?.focus(); }, [focusAsk]);
  useEffect(() => { chatLog = turns; endRef.current?.scrollIntoView({ block: "end" }); }, [turns, asking]);
  const send = async (event: FormEvent) => {
    event.preventDefault();
    const q = question.trim(); if (!q || asking) return;
    const before = turns, mine: Turn[] = [...turns, { who: "me", text: q }];
    setTurns(mine); setQuestion(""); setAsking(true);
    let next: Turn;
    try {
      const v = readView(window.location.pathname);
      const note = currentBrain()?.stateNote(v) ?? `On the ${v.place} screen.`;
      const earlier = before.filter((t) => !t.error).slice(-4).map((t) => `${t.who === "me" ? "He asked" : "You answered"}: ${t.text.replace(/\s+/g, " ").slice(0, 110)}`).join(" | ");
      const screen = earlier ? `${note} Earlier in this chat: ${earlier}`.slice(0, HELP_ASK.noteChars) : note;
      const response = await fetch("/api/help-me", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: q, screen }) });
      const body = await response.json().catch(() => null) as { answer?: string; error?: string; left?: number } | null;
      setLeft(body?.left);
      next = response.ok && body?.answer ? { who: "ai", text: body.answer } : { who: "ai", text: body?.error ?? "No answer came back. Try again, or talk to a person.", error: true };
    } catch { next = { who: "ai", text: "No answer came back. Try again, or talk to a person.", error: true }; }
    setTurns([...mine, next]); setAsking(false);
  };
  const act = (a: NonNullable<Answer["actions"]>[number]) => {
    onClose();
    if (a.do === "open-ai") openAi();
    else if (a.do === "mf-on") window.dispatchEvent(new Event("diamond:multi-frame-on"));
    else if (a.do === "show-mf") window.dispatchEvent(new CustomEvent("diamond:fix-frames", { detail: a.detail ?? {} }));
    else if (a.do === "pencil") findTarget("pencil")?.click();
    else if (a.do === "tools-tab") findTarget("tools-tab")?.click();
    else if (a.do === "usage") window.location.assign("/credits");
  };
  const canShow = answer?.showMe ? Boolean(findTarget(answer.showMe)) : false;
  return (
    <div className={`${styles.now} ${styles.chat}`}>
      <div className={styles.chatLog} aria-live="polite">
        {answer && (
          <article className={chat.assistantMessage} data-help-answer="">
            <span className={chat.messageRole}>Diamond Animator</span>
            <div className={`${chat.messageText} ${styles.firstText}`}>
              <strong>{answer.title}</strong>{" "}{answer.text}
              {answer.steps && answer.steps.length > 0 && <ol>{answer.steps.map((s) => <li key={s}>{s}</li>)}</ol>}
            </div>
            <div className={styles.answerGo}>
              {canShow && <button type="button" className={`${styles.button} ${styles.primary}`} onClick={() => { onClose(); showMe(answer.showMe!); }}>Show me</button>}
              {answer.actions?.map((a) => <button key={a.label} type="button" className={styles.button} onClick={() => act(a)}>{a.label}</button>)}
            </div>
          </article>
        )}
        {turns.map((t, i) => t.who === "me"
          ? <article key={i} className={chat.userMessage} aria-label="Your message"><div className={chat.messageText}>{t.text}</div></article>
          : <article key={i} className={chat.assistantMessage} role={t.error ? "alert" : undefined}><span className={chat.messageRole}>Diamond Animator</span><div className={chat.messageText}>{t.error ? t.text : <AssistantText text={t.text} />}</div></article>)}
        {asking && <article className={chat.assistantMessage}><span className={chat.messageRole}>Diamond Animator</span><div className={`${chat.messageText} ${styles.thinking}`}>Thinking…</div></article>}
        <div ref={endRef} />
      </div>
      <form className={`${chatComposerStyles.box} ${chatComposerStyles.compact} ${styles.chatBox}`} onSubmit={(event) => void send(event)} aria-label="Ask the assistant">
        <label htmlFor={inputId} className={styles.srOnly}>Ask the assistant</label>
        <textarea id={inputId} ref={inputRef} rows={1} maxLength={HELP_ASK.questionChars} value={question} placeholder="Ask about Diamond Animator"
          onChange={(event) => setQuestion(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(event); } }} />
        <ChatToolsRow left={<span />} right={<ChatSendButton disabled={asking || !question.trim()} />} />
      </form>
      <p className={styles.askFoot}>
        {left !== undefined ? `Free: ${left} of ${HELP_ASK.perDay} questions left today.` : `Free: ${HELP_ASK.perDay} questions a day.`}{" "}
        <button type="button" className={styles.linkButton} onClick={onPerson}>Talk to a person</button>
        {" · "}<Link href="/assistant" className={styles.link}>Full Assistant</Link>
      </p>
    </div>
  );
}

function BubblePerson({ onSeeMessages }: { onSeeMessages: () => void }) {
  const [sent, setSent] = useState(false);
  if (sent) {
    return (
      <div className={styles.thanks} role="status">
        <p><strong>Thanks — your message reached us.</strong></p>
        <p>We&rsquo;ll answer you here (in My messages) and by email as soon as we can.</p>
        <button type="button" className={styles.button} onClick={onSeeMessages}>See my messages</button>
      </div>
    );
  }
  return (
    <div className={styles.person}>
      <p className={styles.lead}>A real person (Arthur, who makes Diamond Animator) reads every message. Free, no credits.</p>
      <ReportProblemForm areaPicker submitLabel="Send to a person" placeholder="What happened? What were you trying to do?" onSent={() => setSent(true)} />
    </div>
  );
}

function BubbleMessages({ onRead, onPerson }: { onRead: () => void; onPerson: () => void }) {
  const [tickets, setTickets] = useState<MyTicket[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/support/mine", { cache: "no-store" });
      const body = await response.json().catch(() => null) as { tickets?: MyTicket[]; error?: string } | null;
      if (!response.ok || !Array.isArray(body?.tickets)) throw new Error(body?.error || "Your messages couldn't be loaded. Try again in a moment.");
      setTickets(body.tickets);
      setError(null);
      if (body.tickets.some((ticket) => ticket.userUnread)) {
        await fetch("/api/support/mine", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => null);
      }
      onRead();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Your messages couldn't be loaded.");
    }
  }, [onRead]);
  useEffect(() => { const first = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(first); }, [load]);

  if (error) return <p role="alert" className={styles.error}>{error}</p>;
  if (!tickets) return <p className={styles.muted}>Loading your messages</p>;
  if (tickets.length === 0) {
    return <div className={styles.empty}><p className={styles.muted}>No messages yet.</p><button type="button" className={styles.button} onClick={onPerson}>Talk to a person</button></div>;
  }
  const ticket = tickets.find((item) => item.id === openId);
  if (ticket) return <TicketThread ticket={ticket} onBack={() => setOpenId(null)} onSent={load} />;
  return (
    <ul className={styles.ticketList}>
      {tickets.map((item) => {
        const last = item.messages.at(-1);
        return (
          <li key={item.id}>
            <button type="button" className={styles.ticketRow} onClick={() => setOpenId(item.id)}>
              <span className={styles.ticketTop}>
                <span className={styles.ticketArea}>{ticketAreaLabel(item.area)}</span>
                <span className={styles.ticketStatus} data-status={item.status}>{item.userUnread ? "New reply" : statusWords(item.status)}</span>
              </span>
              <span className={styles.ticketText}>{last ? `${last.kind === "owner" ? "Arthur: " : "You: "}${last.text}` : item.text}</span>
              <span className={styles.ticketWhen}>{when(item.lastActivityAt)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function TicketThread({ ticket, onBack, onSent }: { ticket: MyTicket; onBack: () => void; onSent: () => Promise<void> }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const send = async (event: FormEvent) => {
    event.preventDefault();
    const check = cleanTicketMessage(text);
    if (!check.ok) { setError(check.message); return; }
    setSending(true);
    setError(null);
    try {
      const response = await fetch("/api/support/mine", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reportId: ticket.id, text: check.text }) });
      const body = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(body?.error || "Your message couldn't be sent. Try again in a moment.");
      setText("");
      await onSent();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Your message couldn't be sent.");
    }
    setSending(false);
  };
  return (
    <div className={styles.thread}>
      <button type="button" className={styles.linkButton} onClick={onBack}>‹ All messages</button>
      <p className={styles.threadHead}>{ticketAreaLabel(ticket.area)} · {statusWords(ticket.status)}</p>
      <ol className={styles.messages}>
        <li className={styles.mine}><span className={styles.from}>You · {when(ticket.createdAt)}</span><p>{ticket.text}</p>{ticket.hasScreenshot && <span className={styles.from}>(with a screenshot)</span>}</li>
        {ticket.messages.map((message) => (
          <li key={message.id} className={message.kind === "owner" ? styles.theirs : styles.mine}>
            <span className={styles.from}>{message.kind === "owner" ? "Arthur, Diamond Animator" : "You"} · {when(message.createdAt)}</span>
            <p>{message.text}</p>
          </li>
        ))}
      </ol>
      <form className={styles.replyForm} onSubmit={(event) => void send(event)}>
        <label htmlFor={inputId} className={styles.srOnly}>Your answer</label>
        <textarea id={inputId} className={styles.textarea} rows={3} maxLength={TICKET_MESSAGE_MAX} value={text} placeholder="Write an answer" onChange={(event) => setText(event.target.value)} />
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <button type="submit" className={`${styles.button} ${styles.primary}`} disabled={sending || !text.trim()}>{sending ? "Sending" : "Send"}</button>
      </form>
    </div>
  );
}

function HelpIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {/* (Dec 4, 19:01, Arthur: "maybe a question mark, for simplest form") */}
      <circle cx="12" cy="12" r="9.5" />
      <path d="M9.4 9.3a2.7 2.7 0 0 1 5.2 1c0 1.8-2.6 2.3-2.6 3.8" />
      <path d="M12 17.2h.01" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
