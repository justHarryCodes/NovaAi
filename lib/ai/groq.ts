import type { ChatMessage } from "./chatMessage";
import { TOOL_SCHEMAS, executeTool, type ToolContext, type SwapProposal } from "./tools";

const GROQ_MODEL = "openai/gpt-oss-120b";
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MAX_TOOL_ROUNDS = 4;

interface GroqApiMessage {
  role: string;
  content: string | null;
  tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
}

function getApiKey(): string {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is not set");
  return apiKey;
}

async function groqRequest(
  messages: GroqApiMessage[],
  withTools: boolean
): Promise<{ content: string | null; toolCalls: GroqApiMessage["tool_calls"] }> {
  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${getApiKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages,
      temperature: 0.7,
      ...(withTools ? { tools: TOOL_SCHEMAS, tool_choice: "auto" } : {}),
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Groq API returned HTTP ${res.status}: ${body}`);
  }

  const json = await res.json();
  const message = json.choices?.[0]?.message;
  if (!message || (message.content === undefined && !message.tool_calls)) {
    throw new Error("Groq API returned an unexpected response shape");
  }

  return { content: message.content ?? null, toolCalls: message.tool_calls };
}

/** Plain text completion, no tools — used for profile/recommendation copy that doesn't need live data. */
export async function callGroq(systemPrompt: string, messages: ChatMessage[]): Promise<string> {
  const { content } = await groqRequest(
    [{ role: "system", content: systemPrompt }, ...messages],
    false
  );
  if (typeof content !== "string") {
    throw new Error("Groq API returned an unexpected response shape");
  }
  return content;
}

export interface GroqToolResult {
  text: string;
  swapProposal?: SwapProposal;
}

/**
 * Tool-calling variant for Nova's chat: lets the model call live market-data
 * and swap-quote tools before answering. Loops until the model returns a
 * final text answer or MAX_TOOL_ROUNDS is hit (then forces a text-only
 * final call so the user always gets a reply).
 */
export async function callGroqWithTools(
  systemPrompt: string,
  messages: ChatMessage[],
  toolContext: ToolContext
): Promise<GroqToolResult> {
  const apiMessages: GroqApiMessage[] = [
    { role: "system", content: systemPrompt },
    ...messages.map((m) => ({ role: m.role, content: m.content })),
  ];

  let swapProposal: SwapProposal | undefined;

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const { content, toolCalls } = await groqRequest(apiMessages, true);

    if (!toolCalls || toolCalls.length === 0) {
      if (typeof content !== "string") {
        throw new Error("Groq API returned an unexpected response shape");
      }
      return { text: content, swapProposal };
    }

    apiMessages.push({ role: "assistant", content, tool_calls: toolCalls });

    for (const call of toolCalls) {
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(call.function.arguments || "{}");
      } catch {
        // leave args empty — the tool will error out cleanly on missing fields
      }

      const result = await executeTool(call.function.name, args, toolContext);
      if (result.swapProposal) swapProposal = result.swapProposal;

      apiMessages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify(result.forModel),
      });
    }
  }

  // Ran out of tool rounds — force a text-only final answer.
  const { content } = await groqRequest(apiMessages, false);
  return {
    text: typeof content === "string" ? content : "I wasn't able to finish that — try asking again.",
    swapProposal,
  };
}
