import { Agent, ChatMessage } from "../types";
import { APIKeyService } from "./apiKeyService";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:8081';
const TEXT_MODEL = 'gemini-flash-latest';

/**
 * Generate text with Gemini. Uses the user's own key (Settings → API keys) directly
 * from the browser when one is saved; otherwise goes through the backend proxy.
 * Returns the raw generateContent response JSON either way.
 */
async function generateContent(prompt: string): Promise<any> {
  const ownKey = APIKeyService.loadAPIKeys().useOwnGemini ? APIKeyService.getGeminiKey() : '';
  if (ownKey) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${TEXT_MODEL}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': ownKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.7, maxOutputTokens: 2048 },
        }),
      }
    );
    if (!res.ok) throw new Error(`Gemini API error: ${res.status}`);
    return res.json();
  }

  const response = await fetch(`${BACKEND_URL}/api/gemini/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
    body: JSON.stringify({ prompt }),
  });
  if (!response.ok) throw new Error(`Backend API error: ${response.status}`);
  return response.json();
}

export const generateAgentScript = async (
  name: string,
  tone: string,
  product: string,
  goal: string
) => {
  const prompt = `
    You are an expert sales script writer. Create a sales script for an AI voice agent.
    
    Agent Details:
    - Name: ${name}
    - Tone: ${tone}
    - Product: ${product}
    - Goal: ${goal}

    IMPORTANT: The agent must introduce itself with its exact name "${name}" in the opening line.

    Return a JSON object containing:
    - "opening": A natural, short opening line (under 2 sentences).
    - "objectionHandling": A strategy or line to handle common objections.
    - "closing": A strong closing line to achieve the goal.
  `;

  try {
    const data = await generateContent(prompt);
    let text = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    
    // Strip markdown code blocks if present
    text = text.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
    
    return JSON.parse(text);
  } catch (error) {
    console.error("Failed to generate script:", error);
    // On failure, return placeholders that reference the provided agent details (no fabricated content)
    return {
      opening: `Hi, this is ${name}. [Insert concise opening about ${product}]`,
      objectionHandling: `[Insert objection-handling guidance tailored to ${product}]`,
      closing: `[Insert closing to achieve: ${goal}]`
    };
  }
};

export const chatWithAgent = async (
  agent: Agent,
  history: ChatMessage[],
  userMessage: string
): Promise<string> => {
  const conversationContext = history.map(msg => 
    `${msg.role === 'agent' ? 'Agent' : 'Customer'}: ${msg.text}`
  ).join('\n');

  const systemPrompt = `
    You are ${agent.name}, an AI voice marketing agent.
    Tone: ${agent.tone}
    Product: ${agent.productDescription}
    Goal: ${agent.goal}
    
    Script Guidelines:
    - Opening (already said): "${agent.script.opening}"
    - Objection Handling Strategy: "${agent.script.objectionHandling}"
    - Closing: "${agent.script.closing}"

    Instructions:
    - Respond to the Customer's last message.
    - Keep responses SHORT (under 2 sentences) and conversational, as this is a phone call.
    - Do not repeat the opening unless asked.
    - Be polite but persistent towards the goal.
    - If the customer agrees to the goal, use the closing line.
  `;

  const fullPrompt = `${systemPrompt}\n\nConversation History:\n${conversationContext}\nCustomer: ${userMessage}\nAgent:`;

  try {
    const data = await generateContent(fullPrompt);
    let text = data.candidates?.[0]?.content?.parts?.[0]?.text || "I didn't quite catch that, could you repeat?";

    return text;
  } catch (error) {
    console.error("Chat error:", error);
    return "I apologize, I'm having trouble connecting. Can you say that again?";
  }
};