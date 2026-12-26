# Voice module testing

## Automated checks

From the project root:

```powershell
npm --prefix backend test
npm run build
```

Tests validate safe missing-key handling and parser logic. They do not call Groq or Gemini and do not exercise a physical microphone.

## Current voice path

1. The browser records audio with MediaRecorder and uploads it to the authenticated backend.
2. The backend transcribes audio with Groq Whisper (`whisper-large-v3`).
3. The transcript is converted into a structured invoice draft. Gemini is used when `GEMINI_API_KEY` is configured; Groq chat extraction uses `openai/gpt-oss-120b` by default when only `GROQ_API_KEY` is configured. Override with `GROQ_TEXT_MODEL` if needed.
4. The user reviews and edits the draft before saving.

Keep both API keys in `backend/.env` only. Do not add them to frontend environment variables or share them in screenshots.

## Manual smoke check

1. Start MySQL and the backend/frontend using `TEAMMATE_SETUP.md`.
2. Sign in and open **Create Invoice** in Chrome or Edge.
3. Allow microphone access, click the microphone, and speak: “Invoice to Rahul Sharma for 3 days consulting at 25000 per day, 18 percent GST.”
4. Click **Done Speaking — Auto-Fill Now**. Confirm the transcript and editable invoice fields appear.
5. Repeat with another recording and confirm the prior transcript is not carried over.
6. Deny microphone access or temporarily remove `GROQ_API_KEY`; confirm a clear error appears and no invented invoice fields are filled.
7. Use a sample text prompt to check text parsing separately from microphone recording.

## Multilingual QA corpus

For detailed team QA, express the same invoice in English with an Indian accent, Hinglish, Hindi, Tamil, Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati, and Punjabi. Include customer names, item names, quantities, unit prices, decimals, GST rates, pauses, and light background noise. Compare both the transcript and numeric fields with the words spoken. Always review the generated draft before saving; speech recognition can mishear names and amounts.

Microphone access requires localhost or HTTPS. Groq API limits and billing can change, so check the provider console before sustained use.
