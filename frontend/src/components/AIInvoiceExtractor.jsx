import { useState, useRef, useEffect } from 'react';
import {
  Mic, MicOff, UploadCloud, FileText, Check, Loader2, X, Sparkles,
  AlertCircle, Volume2, Play
} from 'lucide-react';
import { aiService } from '../services';

export default function AIInvoiceExtractor({ onExtracted, existingCustomers = [] }) {
  const [activeTab, setActiveTab] = useState('nlp'); // 'nlp' | 'ocr'
  const [textPrompt, setTextPrompt] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [filePreview, setFilePreview] = useState(null);

  const recognitionRef = useRef(null);
  const fileInputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const isListeningRef = useRef(false);
  const lastFinalTranscriptRef = useRef('');

  // Initialize Web Speech API with Continuous Recognition
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      setSpeechSupported(true);
      try {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-IN'; // Indian English

        recognition.onresult = (event) => {
          const finalTranscript = [];
          const interimTranscript = [];
          for (let i = 0; i < event.results.length; i += 1) {
            const result = event.results[i];
            const transcript = result[0]?.transcript?.trim();
            if (!transcript) continue;
            (result.isFinal ? finalTranscript : interimTranscript).push(transcript);
          }
          // SpeechRecognition repeats earlier final results in event.results. Rebuild from
          // the full result list instead of appending, which avoids duplicate words.
          lastFinalTranscriptRef.current = finalTranscript.join(' ');
          const fullText = `${lastFinalTranscriptRef.current} ${interimTranscript.join(' ')}`.trim();
          if (fullText) {
            setTextPrompt(fullText);
          }
        };

        recognition.onend = () => {
          if (isListeningRef.current) {
            try {
              recognition.start();
            } catch (err) {
              // Retry shortly if browser needs a moment
              setTimeout(() => {
                if (isListeningRef.current) {
                  try {
                    recognition.start();
                  } catch (e) {
                    console.warn('Speech recognition restart notice:', e);
                  }
                }
              }, 250);
            }
          } else {
            setIsListening(false);
          }
        };

        recognition.onerror = (err) => {
          // Do not cut off on pause/no-speech!
          if (err.error === 'no-speech' || err.error === 'aborted') {
            return;
          }
          console.warn('Speech recognition event:', err.error);
          if (err.error === 'not-allowed' || err.error === 'service-not-allowed') {
            isListeningRef.current = false;
            setIsListening(false);
            setErrorMsg('Microphone access was denied. Allow microphone access in browser settings, then try again.');
          } else {
            isListeningRef.current = false;
            setIsListening(false);
            setErrorMsg(`Voice recognition stopped (${err.error}). Try again or enter the invoice details as text.`);
          }
        };

        recognitionRef.current = recognition;
      } catch (e) {
        console.warn('SpeechRecognition initialization failed:', e);
      }
    }
  }, []);

  useEffect(() => () => {
    isListeningRef.current = false;
    if (recognitionRef.current) {
      recognitionRef.current.onresult = null;
      recognitionRef.current.onend = null;
      recognitionRef.current.onerror = null;
      try { recognitionRef.current.abort(); } catch (e) {}
    }
    const recorder = mediaRecorderRef.current;
    if (recorder?.state === 'recording') {
      recorder.stream?.getTracks().forEach((track) => track.stop());
      try { recorder.stop(); } catch (e) {}
    }
  }, []);

  // ─── Stop Listening And Optionally Auto-Extract ───
  const stopListening = (autoExtract = false) => {
    const usingRecorder = mediaRecorderRef.current?.state === 'recording';
    isListeningRef.current = false;
    setIsListening(false);

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {}
    }

    if (usingRecorder) {
      try {
        mediaRecorderRef.current.stop();
      } catch (e) {}
    }

    if (autoExtract && !usingRecorder) {
      setTimeout(() => {
        const textToExtract = lastFinalTranscriptRef.current.trim() || textPrompt;
        if (textToExtract && textToExtract.trim()) {
          handleExtractTextWithPhrase(textToExtract.trim());
        } else {
          setErrorMsg('No speech was captured. Try speaking again or enter the invoice details as text.');
        }
      }, 300);
    }
  };

  // ─── Toggle Live Microphone Recording ───
  const toggleListening = () => {
    setErrorMsg('');
    setStatusMsg('');

    if (isListening) {
      stopListening(false);
      return;
    }

    // Always send recorded audio to the backend ASR provider so browser-specific
    // Web Speech behavior cannot bypass Groq Whisper or change transcription quality.
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      let recordingStream = null;
      navigator.mediaDevices.getUserMedia({ audio: true })
        .then((stream) => {
          recordingStream = stream;
          audioChunksRef.current = [];
          const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
            .find((type) => MediaRecorder.isTypeSupported?.(type));
          const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
          mediaRecorderRef.current = recorder;
          isListeningRef.current = true;

          recorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) {
              audioChunksRef.current.push(e.data);
            }
          };

          recorder.onstop = async () => {
            stream.getTracks().forEach((track) => track.stop());
            setIsListening(false);
            isListeningRef.current = false;
            const audioBlob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
            if (audioBlob.size > 0) {
              await handleSendAudioRecording(audioBlob);
            } else {
              setErrorMsg('No audio was captured. Please try recording again.');
            }
          };

          lastFinalTranscriptRef.current = '';
          recorder.start();
          setIsListening(true);
          setStatusMsg('Recording for multilingual Whisper transcription... Click "Done Speaking — Auto-Fill Now" when finished.');
        })
        .catch((err) => {
          console.warn('Microphone permission or hardware error:', err);
          recordingStream?.getTracks().forEach((track) => track.stop());
          isListeningRef.current = false;
          setIsListening(false);
          setErrorMsg(err.name === 'NotAllowedError'
            ? 'Microphone access was denied. Allow microphone access in browser settings, then try again.'
            : 'Could not start microphone recording. Check your microphone and browser permissions, then try again.');
        });
    } else {
      setErrorMsg('Microphone recording is not supported in this browser. Enter invoice details as text instead.');
    }
  };

  // ─── Send Recorded Audio Blob to Backend ───
  const handleSendAudioRecording = async (blob) => {
    try {
      setExtracting(true);
      setStatusMsg('Transcribing with multilingual Whisper and preparing the invoice draft...');
      const formData = new FormData();
      const type = (blob.type || 'audio/webm').split(';')[0].toLowerCase();
      const extension = type.includes('mp4') ? 'mp4'
        : type.includes('wav') ? 'wav'
          : type.includes('mpeg') || type.includes('mp3') ? 'mp3'
            : type.includes('ogg') ? 'ogg'
              : type.includes('flac') ? 'flac' : 'webm';
      formData.append('audio', blob, `voice-recording.${extension}`);

      const res = await aiService.transcribeVoice(formData);
      const extracted = res.data?.data;

      if (extracted?.transcription) setTextPrompt(extracted.transcription);

      if (extracted?.items?.length) {
        setStatusMsg(`Voice transcribed & auto-filled ${extracted.items.length} line item(s) for "${extracted.customer_name || 'Client'}"!`);
        onExtracted(extracted);
      } else {
        throw new Error('No readable items recognized in voice audio.');
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message || 'Voice transcription failed.');
    } finally {
      setExtracting(false);
    }
  };

  // Sample prompts help reviewers try parsing without pretending to capture microphone audio.
  const loadSamplePrompt = (phrase) => {
    if (isListening || extracting) return;
    setErrorMsg('');
    setStatusMsg('Sample text loaded. Select “Extract & Auto-Fill” to parse it; this did not use the microphone.');
    setTextPrompt(phrase);
  };

  // ─── Extract text with specific phrase ───
  const handleExtractTextWithPhrase = async (phraseToExtract) => {
    try {
      setExtracting(true);
      setErrorMsg('');
      setStatusMsg('Analyzing transcribed speech and calculating GST...');

      const res = await aiService.parseInvoice(phraseToExtract);
      const extracted = res.data?.data;

      if (!extracted || !extracted.items || !extracted.items.length) {
        throw new Error('Could not parse valid invoice line items.');
      }

      setStatusMsg(`Voice processed: extracted ${extracted.items.length} line item(s) for "${extracted.customer_name || 'Client'}"!`);
      onExtracted(extracted);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message || 'Failed to extract from voice text.');
    } finally {
      setExtracting(false);
    }
  };

  // ─── Handle Text / Voice NLP Extraction Form Submit ───
  const handleExtractText = async (e) => {
    if (e) e.preventDefault();
    if (!textPrompt.trim()) {
      setErrorMsg('Please enter or speak invoice details.');
      return;
    }
    await handleExtractTextWithPhrase(textPrompt.trim());
  };

  // ─── Drag & Drop / File Upload ───
  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelected(e.target.files[0]);
    }
  };

  const handleFileSelected = (file) => {
    setErrorMsg('');
    setStatusMsg('');
    setSelectedFile(file);

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (e) => setFilePreview(e.target.result);
      reader.readAsDataURL(file);
    } else {
      setFilePreview(null);
    }
  };

  const handleExtractImage = async () => {
    if (!selectedFile) {
      setErrorMsg('Please select or drop an invoice image or document first.');
      return;
    }

    try {
      setExtracting(true);
      setErrorMsg('');
      setStatusMsg('Reading the image and preparing an invoice draft...');

      const formData = new FormData();
      formData.append('image', selectedFile);

      const res = await aiService.extractImage(formData);
      const extracted = res.data?.data;

      if (!extracted || !extracted.items || !extracted.items.length) {
        throw new Error('No readable invoice line items could be extracted from image.');
      }

      setStatusMsg(`OCR extracted ${extracted.items.length} item(s) for "${extracted.customer_name || 'Extracted Client'}"! Form auto-filled.`);
      onExtracted(extracted);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message || 'Failed to extract invoice from document.');
    } finally {
      setExtracting(false);
    }
  };

  return (
    <div className="rounded-lg border border-blue-200 bg-white shadow-xs overflow-hidden">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 bg-blue-50/50 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded bg-blue-600 text-white shadow-xs">
            <Sparkles size={13} />
          </div>
          <div>
            <span className="text-xs font-semibold text-gray-900">AI Instant Invoice Auto-Fill</span>
            <span className="ml-2 text-[11px] text-gray-500 hidden sm:inline">
              Multilingual voice, text parsing, and image-assisted invoice drafts
            </span>
          </div>
        </div>

        {/* Tab Toggle */}
        <div className="flex items-center rounded-md border border-gray-200 bg-white p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('nlp')}
            className={`rounded px-2.5 py-1 font-medium transition ${
              activeTab === 'nlp'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Voice & Text Input
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ocr')}
            className={`rounded px-2.5 py-1 font-medium transition ${
              activeTab === 'ocr'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            OCR Document Upload
          </button>
        </div>
      </div>

      <div className="p-4">
        {/* Status & Error Alerts */}
        {statusMsg && (
          <div className="mb-3 flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            <Check size={14} className="shrink-0 text-emerald-600" />
            <span>{statusMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="mb-3 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            <AlertCircle size={14} className="shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Active Microphone Listening Bar */}
        {isListening && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-red-300 bg-red-50 p-2.5 text-xs text-red-900 shadow-xs">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600"></span>
              </span>
              <span className="font-semibold text-red-950">
                Microphone active. Speak, then finish when ready.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stopListening(true)}
                className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 transition"
              >
                <Sparkles size={12} />
                <span>Done Speaking — Auto-Fill Now</span>
              </button>
              <button
                type="button"
                onClick={() => stopListening(false)}
                className="rounded border border-red-300 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 transition"
              >
                Stop
              </button>
            </div>
          </div>
        )}

        {/* TAB 1: Voice & Text NLP */}
        {activeTab === 'nlp' && (
          <div className="space-y-3">
            <form onSubmit={handleExtractText} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={textPrompt}
                  onChange={(e) => setTextPrompt(e.target.value)}
                  placeholder="Speak or type: 'Invoice for ali 5 chairs at 1500' or 'Bill to Rahul for 5 laptops at 40000'..."
                  className={`w-full rounded-md border bg-white py-2 pl-3 pr-10 text-xs text-gray-900 placeholder:text-gray-400 outline-none transition ${
                    isListening
                      ? 'border-red-400 ring-2 ring-red-100'
                      : 'border-gray-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'
                  }`}
                  disabled={extracting}
                />

                {/* Microphone Toggle Button */}
                <button
                  type="button"
                  onClick={toggleListening}
                  title={isListening ? 'Stop listening' : 'Start continuous voice recognition'}
                  className={`absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1.5 transition ${
                    isListening
                      ? 'bg-red-600 text-white shadow-xs animate-bounce'
                      : 'text-blue-600 hover:bg-blue-50 hover:text-blue-700'
                  }`}
                >
                  {isListening ? <MicOff size={14} /> : <Mic size={14} />}
                </button>
              </div>

              <button
                type="submit"
                disabled={extracting || !textPrompt.trim()}
                onClick={() => {
                  if (isListening) {
                    stopListening(false);
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-blue-700 transition disabled:opacity-50 shrink-0"
              >
                {extracting ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    <span>Extracting...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={13} />
                    <span>Extract & Auto-Fill</span>
                  </>
                )}
              </button>
            </form>

            {/* Sample text prompts; these do not test microphone capture. */}
          <div className="rounded-md border border-gray-200 bg-gray-50/70 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-700">
                  <Volume2 size={14} className="text-blue-600" />
                  <span>Sample prompts (these do not record audio):</span>
                </div>
              <span className="text-[10px] text-gray-400">Choose a sample, then review it and click Extract & Auto-Fill.</span>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {/* These examples populate the text field; they do not simulate microphone input. */}
                {existingCustomers && existingCustomers.slice(0, 3).map((cust) => (
                  <button
                    key={cust.id}
                    type="button"
                    disabled={isListening || extracting}
                    onClick={() =>
                      loadSamplePrompt(
                        `Invoice for ${cust.name}, 5 units office supply at 1500, 18% GST, due in 15 days`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 shadow-xs hover:bg-emerald-100 transition disabled:opacity-50"
                  >
                    <Play size={10} className="fill-emerald-600 text-emerald-600" />
                    <span>Your Client: {cust.name} (5 Units @ ₹1500)</span>
                  </button>
                ))}

                <button
                  type="button"
                  disabled={isListening || extracting}
                  onClick={() =>
                    loadSamplePrompt(
                      'Invoice to Rahul Enterprises for 3 days consulting at 25000 per day, 18% GST, due in 15 days'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-medium text-blue-700 shadow-xs hover:bg-blue-50 transition disabled:opacity-50"
                >
                  <Play size={10} className="fill-blue-600 text-blue-600" />
                  <span>Demo: Rahul Enterprises (Consulting 3 Days)</span>
                </button>

                <button
                  type="button"
                  disabled={isListening || extracting}
                  onClick={() =>
                    loadSamplePrompt(
                      'Bill for Sharma Logistics, 500 liters Diesel delivery at 92 per liter, 18% GST, due in 15 days'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-700 shadow-xs hover:bg-gray-50 transition disabled:opacity-50"
                >
                  <Play size={10} className="fill-gray-600 text-gray-600" />
                  <span>Demo: Sharma Logistics (Diesel 500L)</span>
                </button>

                <button
                  type="button"
                  disabled={isListening || extracting}
                  onClick={() =>
                    loadSamplePrompt(
                      'Create invoice for Ramesh Bakery, 100 loaves of whole wheat bread at 45 rupees, 5% GST'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-700 shadow-xs hover:bg-gray-50 transition disabled:opacity-50"
                >
                  <Play size={10} className="fill-gray-600 text-gray-600" />
                  <span>Demo: Ramesh Bakery (100 Loaves)</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: OCR Document & Image Upload */}
        {activeTab === 'ocr' && (
          <div className="space-y-3">
            <div
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 text-center cursor-pointer transition ${
                dragActive
                  ? 'border-blue-500 bg-blue-50/60'
                  : selectedFile
                  ? 'border-emerald-300 bg-emerald-50/30'
                  : 'border-gray-200 bg-gray-50/50 hover:bg-gray-50 hover:border-gray-300'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                onChange={handleFileChange}
                className="hidden"
              />

              {selectedFile ? (
                <div className="flex items-center gap-3">
                  {filePreview ? (
                    <img
                      src={filePreview}
                      alt="Upload Preview"
                      className="h-12 w-12 rounded object-cover border border-gray-200 shadow-xs"
                    />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded bg-blue-100 text-blue-700">
                      <FileText size={20} />
                    </div>
                  )}
                  <div className="text-left">
                    <p className="text-xs font-semibold text-gray-900">{selectedFile.name}</p>
                    <p className="text-[11px] text-gray-500">
                      {(selectedFile.size / 1024).toFixed(1)} KB — Ready for OCR extraction
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedFile(null);
                      setFilePreview(null);
                    }}
                    className="ml-2 rounded p-1 text-gray-400 hover:bg-gray-200 hover:text-gray-700"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-50 text-blue-600 mb-2">
                    <UploadCloud size={18} />
                  </div>
                  <p className="text-xs font-semibold text-gray-900">
                    Drag and drop your invoice image or purchase bill here
                  </p>
                  <p className="mt-0.5 text-[11px] text-gray-500">
                    Supports PNG, JPG, WEBP, or scanned document up to 10MB
                  </p>
                </>
              )}
            </div>

            {selectedFile && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleExtractImage}
                  disabled={extracting}
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-blue-700 transition disabled:opacity-50"
                >
                  {extracting ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Extracting with OCR...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={13} />
                      <span>Extract & Auto-Fill Form</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
