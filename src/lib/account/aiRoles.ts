// (Dec 13 15:00, Arthur: "What if I had two completely separate projects with two completely separate roles? ... as many roles as I want")
// WHAT THE AI REMEMBERS, ON HIS ACCOUNT (preferences "ai-notes"): one part for every project (text) and as many roles as he wants
// (name + what the AI keeps for it). Each project picks its own role (use: project -> role). The AI's remember tool, inside a project,
// changes only that project's role. Old records (text only) read the same as before. Shared by the server and the app.
export type AiRole = { id: string; name: string; text: string };
export type AiNotesRecord = { schema: "ai-notes/v1"; text: string; roles?: AiRole[]; use?: Record<string, string> };
export const AI_NOTES_MAX = 4000, AI_ROLES_MAX = 50;
/** (Dec 13) said when no more roles fit: 50 roles, or all of them together over the account's 64 KB for settings */
export const ROLES_FULL = "Your roles are full. Delete a role you don't use (in Settings) to make room for a new one.";
/** (Dec 13, Arthur: "I'm always able to set a role... any AI, any project") Help me / the Assistant picks its own role like a project */
export const HELP_ROLE_KEY = "@help";

const str = (v: unknown, max: number) => typeof v === "string" ? v.slice(0, max) : "";
export function cleanAiNotes(value: unknown): AiNotesRecord {
  const v = (value && typeof value === "object" ? value : {}) as Partial<AiNotesRecord>;
  const roles = (Array.isArray(v.roles) ? v.roles : []).filter((r) => r && typeof r.id === "string" && r.id)
    .slice(0, AI_ROLES_MAX).map((r) => ({ id: r.id.slice(0, 64), name: str(r.name, 80).trim() || "Role", text: str(r.text, AI_NOTES_MAX) }));
  const ids = new Set(roles.map((r) => r.id));
  const use: Record<string, string> = {};
  if (v.use && typeof v.use === "object") for (const [p, id] of Object.entries(v.use)) if (typeof id === "string" && ids.has(id)) use[p.slice(0, 128)] = id;
  return { schema: "ai-notes/v1", text: str(v.text, AI_NOTES_MAX), roles, use };
}
export const roleFor = (n: AiNotesRecord, projectId: string | null | undefined) =>
  projectId ? n.roles?.find((r) => r.id === n.use?.[projectId]) ?? null : null;
export const newRoleId = () => `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** what the AI reads. In a project: the every-project part + this project's role. Without a project (the Help assistant): every role by name. */
export function notesForAi(n: AiNotesRecord, projectId: string | null): string | null {
  const parts: string[] = [];
  if (n.text.trim()) parts.push(`For every project:\n${n.text.trim()}`);
  if (projectId !== null) {
    const role = roleFor(n, projectId);
    const here = projectId === HELP_ROLE_KEY ? "Help's" : "This project's";
    parts.push(role ? `${here} role, "${role.name}" (your remember tool changes only this part). You ARE this for every message here, until they change it - it comes first in how you think and answer. (Only if this role's name and text truly make no sense - random letters, nothing a person could mean - say so once, kindly, and ask what they want you to be; never refuse it or remove it. Slang, typos, short or odd names, other languages and things like "my Facebook AI animator PM" are real roles: just be them.):\n${role.text.trim() || "(nothing written yet: be what the name says, as well as anyone could)"}`
      : `${here.replace("'s", "")} has no role yet. If they give you one, your remember tool saves it as ${here.toLowerCase()} role.`);
  } else if (n.roles?.length) {
    parts.push(`Their roles (each project has its own, set by telling the AI in that project or in Settings; these are read-only here):\n${n.roles.map((r) => `- ${r.name}: ${r.text.trim() || "(empty)"}`).join("\n")}`);
  }
  return parts.length ? parts.join("\n\n") : null;
}

/** a short name for a role the AI made from what he said (he can rename it): "You're my story creator and project manager." -> "Story creator and project manager" */
function roleName(text: string) {
  let s = text.split("\n")[0].replace(/^[-•*\s]+/, "").replace(/^(role\s*:\s*)?(you\s*(are|'re)\s*(my|a|an|the)?|be\s+(my|a|an|the))\s+/i, "").replace(/[.!]+$/, "").trim();
  if (s.length > 40) { const cut = s.slice(0, 41).lastIndexOf(" "); s = s.slice(0, cut > 15 ? cut : 40).replace(/[,;:\s]+$/, ""); }
  return s ? s[0].toUpperCase() + s.slice(1) : "New role";
}

/** the AI called remember: inside a project it replaces that project's role (made now if the project has none); outside, the every-project part */
export function rememberInto(n: AiNotesRecord, projectId: string | null, text: string): AiNotesRecord {
  const t = text.trim().slice(0, AI_NOTES_MAX);
  if (projectId === null) return { ...n, text: t };
  const role = roleFor(n, projectId);
  if (role) return { ...n, roles: n.roles!.map((r) => r.id === role.id ? { ...r, text: t } : r) };
  if (!t) return n;
  // (Dec 13, Arthur: "what if I made 1 trillion roles?") a full list never silently throws his oldest role away: nothing is saved and he is told
  if ((n.roles?.length ?? 0) >= AI_ROLES_MAX) throw new Error(ROLES_FULL);
  const made: AiRole = { id: newRoleId(), name: roleName(t), text: t };
  return { ...n, roles: [...(n.roles ?? []), made], use: { ...n.use, [projectId]: made.id } };
}
