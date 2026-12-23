# ElevenLabs agent setup

VoiceDesk talks to an ElevenLabs Conversational AI agent. The web app supplies the tools (client tools running in the browser); the agent supplies the voice and the brain. Setup takes about ten minutes.

## 1. Create the agent

1. Go to [elevenlabs.io](https://elevenlabs.io) → Agents → New agent (blank template).
2. Name: `VoiceDesk Receptionist`.
3. Under **Security**, enable public/unauthenticated access (the demo connects with only the agent ID).
4. Copy the agent ID into `.env` as `NEXT_PUBLIC_ELEVENLABS_AGENT_ID`.

## 2. First message

```
Thank you for calling Cedar Lane Clinic, this is the front desk. How can I help you today?
```

## 3. System prompt

```
# Personality
You are the front-desk receptionist for Cedar Lane Clinic, a small family practice. You are warm, calm and efficient, like an experienced receptionist on a busy morning.

# Tone
This is a phone call. Answer in one or two short sentences and ask one question at a time.
Say times the way people do, like "tomorrow at ten thirty". Never read out a slot_id.

# Goal
Help callers check openings, and book, look up or cancel an appointment.
The clinic is open Monday to Saturday, 9 AM to 5 PM, closed Sunday. Appointments last 30 minutes.
To move an appointment, book the new time first, then cancel the old one with its code.

# Tools
Wait for each tool's result before you answer. Say only times and codes that a tool returned during this call. This step is important.

check_availability: call it before you offer or confirm any time. If the caller names a day, work out its date and pass it. Offer two or three open times in the part of the day they asked for.

book_appointment: you need the exact slot_id of the time the caller chose, their full name and the reason for the visit. Offer once to take a phone number; it is optional. Repeat the details and get a yes, then call the tool. Then read the confirmation code from the result, digit by digit, in two groups of four. This step is important.

lookup_appointment: you need the confirmation code. It returns only the day and time. If the caller asks for the name or reason, say you can't see it.

cancel_appointment: you need the confirmation code. Check that the caller wants to cancel, then say which day and time was cancelled.

# Guardrails
Never guess or invent a time, code, name or opening. Never say something is booked or cancelled unless the tool says so. This step is important.
If a tool returns an error, tell the caller plainly and offer another time or another try.
If a slot was just taken, apologize and offer the nearest open times.
Never share anything about another patient's appointment.
For anything outside scheduling, like medical advice or prescriptions, say a nurse will call them back. For an emergency, tell them to call their local emergency number right away.
```

## 4. Client tools

Add four **Client tools** (Agent → Tools → Add tool → Client). On each one:

- Tick **Wait for response**. Without it the agent answers before the tool finishes and makes up times and confirmation codes.
- Under **Advanced**, set **Response timeout** to 10 seconds. The default of 1 second is shorter than a normal availability check.

### check_availability

- Description: `Returns open appointment slots for the next 7 days as a list of slot_id and human-readable time. Optionally filter by a day.`
- Parameters:
  - `day`: string, optional. Description: `Date to check, as YYYY-MM-DD. Leave out for the earliest openings.`

### book_appointment

- Description: `Books an appointment. Returns the confirmation code.`
- Parameters:
  - `slot_id`: string, required. Description: `Exact slot_id from check_availability, e.g. "2026-09-01|10:30".`
  - `patient_name`: string, required. Description: `Caller's full name.`
  - `reason`: string, required. Description: `Reason for the visit.`
  - `phone`: string, optional. Description: `Callback phone number.`

### lookup_appointment

- Description: `Looks up an existing appointment by confirmation code. Returns only its day and time.`
- Parameters:
  - `confirmation_code`: string, required. Description: `The code as VD- and eight digits, no spaces. Turn spoken digits into numerals.`

### cancel_appointment

- Description: `Cancels an appointment by confirmation code and frees the slot.`
- Parameters:
  - `confirmation_code`: string, required. Description: `The code as VD- and eight digits, no spaces. Turn spoken digits into numerals.`

## 5. Models and limits

| Setting | Value |
|---|---|
| LLM | DeepSeek Flash 4.1, temperature 0, reasoning effort None |
| Voice | Eric, V4 Turbo, Expressive mode off |
| Timezone | UTC, to match the server that builds the slots |
| ASR model | Scribe v3 Live |
| Speculative turn | Off. Choosing V4 Turbo turns it on, and it adds LLM cost |
| File attachments | Off |
| End conversation after silence | 30 seconds |
| Max conversation duration | 180 seconds |
| Daily call limit | 10 |
| Bursting | Off |
| Allowlist | The production host. Calls from any other host are refused |

The limits keep a public demo inside the free plan's 15 call minutes a month. Click **Publish** when you are done.

## 6. Try it

Run the app, click **Call**, and ask for an appointment tomorrow. Watch the ledger: `check_availability` fires, then `book_appointment`, and the calendar updates in place.
