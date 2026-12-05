import { RawData, WebSocket } from "ws";
import functions from "./functionHandlers";

interface Session {
  twilioConn?: WebSocket;
  frontendConn?: WebSocket;
  modelConn?: WebSocket;
  streamSid?: string;
  saved_config?: any;
  lastAssistantItem?: string;
  responseStartTimestamp?: number;
  latestMediaTimestamp?: number;
  openAIApiKey?: string;
  callerPhoneNumber?: string; // Store caller's phone number
  agentConfig?: {
    name: string;
    opening: string;
    goal?: string;
    tone?: string;
    productDescription?: string; // ← Add profession/product description
  };
  pendingCallConfigs?: Map<string, any>; // Reference to pending configs
  // Marks we've sent to Twilio that it hasn't played yet. Non-empty = agent audio is still playing.
  markQueue?: string[];
}

let session: Session = {};

export function handleCallConnection(
  ws: WebSocket,
  openAIApiKey: string,
  pendingConfigs?: Map<string, any>
) {
  cleanupConnection(session.twilioConn);
  session.twilioConn = ws;
  session.openAIApiKey = openAIApiKey;
  session.pendingCallConfigs = pendingConfigs;

  ws.on("message", handleTwilioMessage);
  ws.on("error", ws.close);
  ws.on("close", () => {
    cleanupConnection(session.modelConn);
    cleanupConnection(session.twilioConn);
    session.twilioConn = undefined;
    session.modelConn = undefined;
    session.streamSid = undefined;
    session.lastAssistantItem = undefined;
    session.responseStartTimestamp = undefined;
    session.latestMediaTimestamp = undefined;
    if (!session.frontendConn) session = {};
  });
}

export function handleFrontendConnection(ws: WebSocket) {
  cleanupConnection(session.frontendConn);
  session.frontendConn = ws;

  ws.on("message", handleFrontendMessage);
  ws.on("close", () => {
    cleanupConnection(session.frontendConn);
    session.frontendConn = undefined;
    if (!session.twilioConn && !session.modelConn) session = {};
  });
}

async function handleFunctionCall(item: { name: string; arguments: string }) {
  console.log("Handling function call:", item);
  const fnDef = functions.find((f) => f.schema.name === item.name);
  if (!fnDef) {
    throw new Error(`No handler found for function: ${item.name}`);
  }

  let args: unknown;
  try {
    args = JSON.parse(item.arguments);
  } catch {
    return JSON.stringify({
      error: "Invalid JSON arguments for function call.",
    });
  }

  // No longer auto-filling phone - agent should ask the customer for their contact info

  try {
    console.log("Calling function:", fnDef.schema.name, args);
    const result = await fnDef.handler(args as any);
    return result;
  } catch (err: any) {
    console.error("Error running function:", err);
    return JSON.stringify({
      error: `Error running function ${item.name}: ${err.message}`,
    });
  }
}

function handleTwilioMessage(data: RawData) {
  const msg = parseMessage(data);
  if (!msg) return;

  switch (msg.event) {
    case "start":
      console.log('Twilio stream START event:', JSON.stringify(msg.start || msg, null, 2));
      session.streamSid = msg.start.streamSid;
      session.markQueue = [];
      session.latestMediaTimestamp = 0;
      session.lastAssistantItem = undefined;
      session.responseStartTimestamp = undefined;

      // Try to extract caller's phone number from various possible locations
      console.log('🔍 Attempting to extract phone number from start event...');
      console.log('msg.start.customParameters:', msg.start?.customParameters);
      console.log('msg.start.custom_parameters:', msg.start?.custom_parameters);
      console.log('msg.start.parameters:', msg.start?.parameters);
      
      const callerNumber = msg.start?.customParameters?.From || 
                          msg.start?.custom_parameters?.From ||
                          msg.start?.parameters?.From ||
                          msg.start?.From ||
                          (msg.start?.callSid ? undefined : undefined); // Will be undefined if not found
      
      if (callerNumber) {
        session.callerPhoneNumber = callerNumber;
        console.log('✅ Captured caller phone number:', callerNumber);
      } else {
        console.log('❌ Could not find caller phone number in start event');
      }

      // Extract callId from start parameters (if provided) and load pending agent config
      try {
        const params = msg.start?.parameters || msg.start?.custom_parameters || msg.start?.customParameters || [];
        let callId: string | undefined;

        if (Array.isArray(params)) {
          const p = params.find((x: any) => x.name === 'callId' || x.name === 'call_id');
          if (p) callId = p.value;
        } else if (params && typeof params === 'object') {
          // Twilio sometimes sends customParameters as an object: { callId: '...' }
          if ((params as any).callId) callId = (params as any).callId;
          else if ((params as any).call_id) callId = (params as any).call_id;
        } else if (msg.start?.callId) {
          callId = msg.start.callId;
        }

        if (!callId && session.pendingCallConfigs) {
          // Diagnostic: log the start params shape so we can validate unexpected payloads
          console.warn('No callId found in start params; start params:', JSON.stringify(msg.start || {}, null, 2));
        }

        if (callId && session.pendingCallConfigs) {
          const cfg = session.pendingCallConfigs.get(callId);
          if (cfg) {
            session.agentConfig = {
              name: cfg.name || cfg.agentName || cfg.agent?.name || 'Voice Rep',
              opening: cfg.opening || cfg.agentScript?.opening || '',
              goal: cfg.goal || cfg.agentScript?.goal,
              tone: cfg.tone || cfg.agentScript?.tone,
              productDescription: cfg.productDescription || cfg.agentScript?.productDescription || '', // ← Load profession/product
              userId: cfg.userId
            } as any;
            // Also capture the caller's phone number from the config
            if (cfg.callerPhone) {
              session.callerPhoneNumber = cfg.callerPhone;
              console.log('✅ Loaded caller phone from config:', cfg.callerPhone);
            }
            console.log('Loaded agent config for callId', callId, session.agentConfig);
          } else {
            console.warn('No pending call config found for callId', callId);
          }
        }
      } catch (err) {
        console.warn('Failed to extract callId from start params:', err);
      }

      tryConnectModel();
      break;
    case "media":
      session.latestMediaTimestamp = msg.media.timestamp;
      if (isOpen(session.modelConn)) {
        jsonSend(session.modelConn, {
          type: "input_audio_buffer.append",
          audio: msg.media.payload,
        });
      }
      break;
    case "mark":
      if (session.markQueue?.length) session.markQueue.shift();
      break;
    case "close":
      closeAllConnections();
      break;
  }
}

function handleFrontendMessage(data: RawData) {
  const msg = parseMessage(data);
  if (!msg) return;

  if (isOpen(session.modelConn)) {
    jsonSend(session.modelConn, msg);
  }

  if (msg.type === "session.update") {
    session.saved_config = msg.session;
  }
}

function tryConnectModel() {
  if (!session.twilioConn || !session.streamSid || !session.openAIApiKey)
    return;
  if (isOpen(session.modelConn)) return;

  session.modelConn = new WebSocket(
    `wss://api.openai.com/v1/realtime?model=${process.env.OPENAI_REALTIME_MODEL || "gpt-4o-realtime-preview-2024-12-17"}`,
    {
      headers: {
        Authorization: `Bearer ${session.openAIApiKey}`,
        "OpenAI-Beta": "realtime=v1",
      },
    }
  );

  session.modelConn.on("open", () => {
    const config = session.saved_config || {};

    // If agentConfig is set from the pending call, use that name/instructions; otherwise fall back to default
    const agentName = session.agentConfig?.name || 'Voice Rep';
    const agentTone = session.agentConfig?.tone || 'Professional & Friendly';
    const agentGoal = session.agentConfig?.goal || 'appointment';
    const productDescription = session.agentConfig?.productDescription || 'voice AI solutions for marketing and sales';
    const openingInstruction = session.agentConfig?.opening || `Hello! This is ${agentName}. How are you doing today?`;

    // Map goal to instructions
    const goalInstructions = {
      'appointment': `Your goal is to briefly explain the value of ${productDescription}, then schedule a 15-minute demo or appointment. If someone asks about a demo video or wants to see a preview, share this link: https://youtu.be/5Cb7tLv5Rko`,
      'product_demo': `Your goal is to explain the benefits of ${productDescription} and schedule a product demonstration. You can share our demo video at https://youtu.be/5Cb7tLv5Rko if they want to see it first.`,
      'lead_qualification': `Your goal is to qualify the lead by understanding their needs related to ${productDescription}. If interested, you can show them our demo at https://youtu.be/5Cb7tLv5Rko`,
      'survey': `Your goal is to conduct a brief survey about ${productDescription} and collect customer feedback.`,
      'default': `Your goal is to have a helpful conversation about ${productDescription} and assist the customer. Our demo video is available at https://youtu.be/5Cb7tLv5Rko if they want to learn more.`
    };

    const goalInstruction = goalInstructions[agentGoal as keyof typeof goalInstructions] || goalInstructions.default;

    jsonSend(session.modelConn, {
      type: "session.update",
      session: {
        ...config,
        input_audio_format: "g711_ulaw",
        output_audio_format: "g711_ulaw",
        voice: config.voice || process.env.OPENAI_REALTIME_VOICE || "alloy",
        // Phone lines are noisy: a slightly higher threshold avoids false barge-ins,
        // and ~500ms of silence ends a turn without long awkward pauses.
        turn_detection: {
          type: "server_vad",
          threshold: 0.6,
          prefix_padding_ms: 300,
          silence_duration_ms: 500,
        },
        input_audio_transcription: { model: "whisper-1" },
        tools: functions.map((f) => f.schema),
        tool_choice: "auto",
        instructions: `You are ${agentName}. Use this exact name when introducing yourself and NEVER substitute it with generic phrases like "Voice Rep" or "Sales Representative".

${goalInstruction}

Product Demo Link: https://youtu.be/5Cb7tLv5Rko - Share this link when customers ask about demos, videos, or want to see the product in action.

Behavior:
- Always use the exact agent opening line provided and include the agent's name exactly as given
- Keep responses short and conversational (1-2 sentences max)
- If customer asks "do you have a demo?" or "can I see it?", say "Yes! You can watch our demo at youtube dot com slash watch question mark v equals 5 C b 7 t L v 5 R k o"
- Ask if they'd like to schedule a demo

IMPORTANT - Before scheduling a demo, you MUST collect:
1. Customer's full name - Ask: "May I have your name please?"
2. Customer's email address - Ask: "What's the best email to send the confirmation to?"
3. Preferred time - Ask: "When would be a good time for you?"
4. Phone number (OPTIONAL) - Only collect if customer volunteers it. Do NOT ask for phone number unless customer offers it.

- When you have name, email, and time, IMMEDIATELY call the schedule_demo tool
- After booking, confirm: "Perfect! I've scheduled a demo for [time]. You'll receive a confirmation at [email]. Looking forward to speaking with you, [name]!"

Important: Under NO circumstances should you produce text or audio in the voice of the customer or any third party. You must only speak as the agent (${agentName}). Do NOT simulate the customer's reply or generate audio that pretends to be the other party. If you need to reason about a customer's reply, do so internally or in non-audio text only.

Tone: ${agentTone}`,
        ...config,
      },
    });

    console.log('Using opening instruction for model:', openingInstruction);

    // Send the opening instruction once as a response - the model will speak it naturally
    jsonSend(session.modelConn, {
      type: "response.create",
      response: {
        modalities: ["text", "audio"],
        instructions: `Speak this opening line naturally: "${openingInstruction}"`,
      },
    });

    session.modelConn!.on("message", handleModelMessage);
    session.modelConn!.on("error", closeModel);
    session.modelConn!.on("close", closeModel);
  });
}

function handleModelMessage(data: RawData) {
  const event = parseMessage(data);
  if (!event) return;

  jsonSend(session.frontendConn, event);

  switch (event.type) {
    case "input_audio_buffer.speech_started":
      handleTruncation();
      break;

    case "response.audio.delta":
      if (session.twilioConn && session.streamSid) {
        if (session.responseStartTimestamp === undefined) {
          session.responseStartTimestamp = session.latestMediaTimestamp || 0;
        }
        if (event.item_id) session.lastAssistantItem = event.item_id;

        // Stream audio to the caller the moment it arrives.
        jsonSend(session.twilioConn, {
          event: "media",
          streamSid: session.streamSid,
          media: { payload: event.delta },
        });
        sendMark();
      }
      break;

    case "response.done":
      // Next response gets a fresh start timestamp for truncation maths.
      session.responseStartTimestamp = undefined;
      break;

    case "error":
      console.error("Realtime API error:", event.error || event);
      break;

    case "response.output_item.done": {
      const { item } = event;
      if (item.type === "function_call") {
        handleFunctionCall(item)
          .then((output) => {
            if (session.modelConn) {
              jsonSend(session.modelConn, {
                type: "conversation.item.create",
                item: {
                  type: "function_call_output",
                  call_id: item.call_id,
                  output: JSON.stringify(output),
                },
              });
              jsonSend(session.modelConn, { type: "response.create" });
            }
          })
          .catch((err) => {
            console.error("Error handling function call:", err);
          });
      }
      break;
    }
  }
}

function sendMark() {
  if (!session.twilioConn || !session.streamSid) return;
  const name = `m${Date.now()}`;
  jsonSend(session.twilioConn, { event: "mark", streamSid: session.streamSid, mark: { name } });
  (session.markQueue ||= []).push(name);
}

function handleTruncation() {
  if (
    !session.lastAssistantItem ||
    session.responseStartTimestamp === undefined ||
    !session.markQueue?.length
  )
    return;

  const elapsedMs =
    (session.latestMediaTimestamp || 0) - (session.responseStartTimestamp || 0);
  const audio_end_ms = elapsedMs > 0 ? elapsedMs : 0;

  if (isOpen(session.modelConn)) {
    jsonSend(session.modelConn, {
      type: "conversation.item.truncate",
      item_id: session.lastAssistantItem,
      content_index: 0,
      audio_end_ms,
    });
  }

  if (session.twilioConn && session.streamSid) {
    jsonSend(session.twilioConn, {
      event: "clear",
      streamSid: session.streamSid,
    });
  }

  session.markQueue = [];
  session.lastAssistantItem = undefined;
  session.responseStartTimestamp = undefined;
}

function closeModel() {
  cleanupConnection(session.modelConn);
  session.modelConn = undefined;
  if (!session.twilioConn && !session.frontendConn) session = {};
}

function closeAllConnections() {
  if (session.twilioConn) {
    session.twilioConn.close();
    session.twilioConn = undefined;
  }
  if (session.modelConn) {
    session.modelConn.close();
    session.modelConn = undefined;
  }
  if (session.frontendConn) {
    session.frontendConn.close();
    session.frontendConn = undefined;
  }
  session.streamSid = undefined;
  session.lastAssistantItem = undefined;
  session.responseStartTimestamp = undefined;
  session.latestMediaTimestamp = undefined;
  session.saved_config = undefined;
}

function cleanupConnection(ws?: WebSocket) {
  if (isOpen(ws)) ws.close();
}

function parseMessage(data: RawData): any {
  try {
    return JSON.parse(data.toString());
  } catch {
    return null;
  }
}

function jsonSend(ws: WebSocket | undefined, obj: unknown) {
  if (!isOpen(ws)) return;
  ws.send(JSON.stringify(obj));
}

function isOpen(ws?: WebSocket): ws is WebSocket {
  return !!ws && ws.readyState === WebSocket.OPEN;
}
