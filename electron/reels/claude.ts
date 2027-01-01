import os from "node:os";
import { run } from "./run";

/** Asks Claude through the Claude Code sign-in on this computer (no API key, no other service). */
export async function askClaude<T>(o: { system: string; prompt: string; schema: object; signal?: AbortSignal; /** A picture to look at: base64 JPEG. */ jpeg?: string }): Promise<T> {
  let out: string;
  const how = o.jpeg ? ["--input-format", "stream-json", "--output-format", "stream-json", "--verbose"] : ["--output-format", "json"];
  const input = o.jpeg ? `${JSON.stringify({ type: "user", message: { role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: o.jpeg } }, { type: "text", text: o.prompt }] } })}\n` : o.prompt;
  try {
    out = await run("claude", ["-p", ...how, "--tools", "", "--no-session-persistence", "--json-schema", JSON.stringify(o.schema), "--system-prompt", o.system], { cwd: os.tmpdir(), input, timeoutMs: 240_000, signal: o.signal });
  } catch (e) {
    throw new Error(claudeTrouble((e as Error).message));
  }
  let r: { is_error?: boolean; result?: string; structured_output?: T };
  // With a picture the answer comes as one event per line; the last one is the result.
  if (o.jpeg) out = out.trim().split("\n").reverse().find((l) => l.includes('"type":"result"')) ?? "";
  try { r = JSON.parse(out.slice(out.indexOf("{"))); } catch { throw new Error("Claude's answer couldn't be read. Try again."); }
  if (r.is_error || !r.structured_output) throw new Error(claudeTrouble(String(r.result ?? "no answer")));
  return r.structured_output;
}

export function claudeTrouble(msg: string): string {
  if (/cancelled/i.test(msg)) return "Cancelled";
  const limit = /(limit reached|hit your (\w+ )?limit|credit balance (is )?too low|out of (extra )?usage)/i.test(msg);
  if (limit) return `You've run out of Claude usage for now.${/resets?\s+[^.|"\n]{2,40}/i.exec(msg)?.[0] ? ` It ${/resets?\s+[^.|"\n]{2,40}/i.exec(msg)![0].trim()}.` : ""} You can still write the text yourself.`;
  if (/ENOENT/.test(msg)) return "Claude Code isn't installed on this computer. Install it from claude.com/code and sign in.";
  if (/log ?in|not authenticated|authentication|\b401\b/i.test(msg)) return "Claude Code isn't signed in. Open Terminal, run claude, and sign in.";
  return `Claude couldn't answer: ${msg.slice(0, 220)}`;
}
