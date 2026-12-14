import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, AlertTriangle, AudioLines, Check, ChevronDown, CircleHelp,
  FileAudio2, LoaderCircle, Mic, MicOff, Radio, Send, Sparkles, Square,
  Subtitles, Volume2, Waves, X,
} from 'lucide-react';
import { streamChatCompletion } from '../services/aiService.js';

const EMPTY_MEMORY = {
  candidateName: '',
  targetRole: '',
  cvContent: '',
  jdContent: '',
  customNotes: '',
};
const DEFAULT_BARS = Array(28).fill(5);

function readKnowledgeBase() {
  try {
    return { ...EMPTY_MEMORY, ...JSON.parse(localStorage.getItem('knowledgeBase') || '{}') };
  } catch {
    return { ...EMPTY_MEMORY };
  }
}

function parseAnswerSections(answer) {
  const sections = { hook: '', script: '', meaning: '' };
  const markers = [...answer.matchAll(/\[(HOOK|SCRIPT|INTI\s*\/\s*ARTI)\]/gi)];
  const keys = { hook: 'hook', script: 'script', 'inti / arti': 'meaning' };

  markers.forEach((marker, index) => {
    const key = keys[marker[1].toLowerCase().replace(/\s+/g, ' ')];
    const start = marker.index + marker[0].length;
    const end = markers[index + 1]?.index ?? answer.length;
    sections[key] = answer.slice(start, end).trim();
  });

  if (!markers.length && answer.trim()) sections.script = answer.trim();
  return sections;
}

function AudioRadarPanel({
  audioBars, audioLevel, audioStatus, onToggleAudio, audioActive,
  transcript, draft, setDraft, onSubmit, micActive, micSupported,
  micError, onToggleMic, transcriptLanguage, setTranscriptLanguage,
  autoTrigger, setAutoTrigger,
}) {
  return (
    <aside className="live-panel live-source-panel">
      <div className="live-panel-heading">
        <div className="live-title-icon amber-icon"><Radio size={16} /></div>
        <div><span className="panel-kicker">02.A / SIGNAL ACQUISITION</span><h2>AUDIO RADAR</h2></div>
        <span className={`live-state ${audioActive || micActive ? 'active' : ''}`}><i />{audioActive || micActive ? 'LISTENING' : 'STANDBY'}</span>
      </div>

      <div className={`audio-visualizer ${audioActive ? 'receiving' : ''}`} aria-label={`Audio level ${audioLevel} percent`}>
        <div className="radar-readout"><span className="radar-icon"><Waves size={16} /></span><span>{audioActive ? 'INBOUND AUDIO SIGNAL' : 'NO AUDIO SIGNAL'}</span><b>{String(audioLevel).padStart(2, '0')}<small>%</small></b></div>
        <div className="audio-bars" aria-hidden="true">
          {audioBars.map((height, index) => <i key={index} style={{ height: `${height}%` }} />)}
        </div>
        <div className="audio-scale"><span>LOW</span><span>INPUT GAIN / LIVE</span><span>PEAK</span></div>
      </div>

      <div className="source-status"><span className={audioActive ? 'signal-dot on' : 'signal-dot'} />{audioStatus}</div>
      <button className={`source-button capture-button ${audioActive ? 'is-active' : ''}`} onClick={onToggleAudio}>
        {audioActive ? <Square size={14} /> : <FileAudio2 size={15} />}
        {audioActive ? 'STOP TAB AUDIO' : 'CAPTURE TAB AUDIO'}
        {audioActive && <span className="source-live-tag">LIVE</span>}
      </button>

      <div className="source-divider"><span>OR TRANSCRIBE SPEECH</span><i /></div>
      <div className="mic-controls">
        <button className={`source-button mic-button ${micActive ? 'is-active' : ''}`} onClick={onToggleMic} disabled={!micSupported}>
          {micActive ? <MicOff size={15} /> : <Mic size={15} />}
          {micActive ? 'STOP LISTENING' : 'LISTEN MIC / LIVE SPEECH'}
        </button>
        <label className="language-detect">
          <Subtitles size={12} />
          <select aria-label="Speech recognition language" value={transcriptLanguage} onChange={(event) => setTranscriptLanguage(event.target.value)} disabled={micActive}>
            <option value="en-US">EN-US</option>
            <option value="id-ID">ID-ID</option>
          </select>
          <ChevronDown size={11} />
        </label>
      </div>
      {!micSupported && <p className="support-note"><CircleHelp size={13} /> Speech recognition is unavailable in this browser. Use tab audio or type the question below.</p>}
      {micError && <p className="live-error inline-error"><AlertTriangle size={13} />{micError}</p>}

      <div className="transcript-feed">
        <div className="feed-header"><span><span className={micActive ? 'feed-pulse' : 'feed-dot'} />LIVE QUESTION FEED</span><small>{micActive ? 'TRANSCRIBING' : 'READY'}</small></div>
        <div className={`transcript-text ${transcript ? 'has-text' : ''}`}>
          {transcript || <span className="transcript-placeholder">Transcript will appear here as the interviewer speaks…</span>}
          {micActive && <span className="transcript-caret" />}
        </div>
      </div>

      <form className="quick-question" onSubmit={(event) => { event.preventDefault(); onSubmit(draft); }}>
        <label htmlFor="quick-question">QUICK MANUAL INPUT <span>ENTER TO GENERATE</span></label>
        <div className="quick-input-wrap">
          <input id="quick-question" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Type or paste a question…" />
          <button type="submit" disabled={!draft.trim()} aria-label="Submit question"><Send size={14} /></button>
        </div>
      </form>

      <div className="trigger-row">
        <label className="auto-trigger">
          <input type="checkbox" checked={autoTrigger} onChange={(event) => setAutoTrigger(event.target.checked)} />
          <span className="checkmark"><Check size={10} /></span>
          <span>AUTO-TRIGGER <small>(2s SILENCE)</small></span>
        </label>
        <span className="trigger-hint">FINAL SPEECH → AI</span>
      </div>
    </aside>
  );
}

function AnswerTeleprompter({
  question, answer, isGenerating, error, fontSize, setFontSize,
  onGenerate, onSimplify, onClear, hasAnswer, canGenerate,
}) {
  const sections = useMemo(() => parseAnswerSections(answer), [answer]);
  const sizes = ['S', 'M', 'L'];

  return (
    <section className={`live-panel teleprompter-panel font-${fontSize.toLowerCase()}`}>
      <div className="live-panel-heading teleprompter-heading">
        <div className="live-title-icon emerald-icon"><AudioLines size={17} /></div>
        <div><span className="panel-kicker">02.B / RESPONSE TELEPROMPTER</span><h2>HYBRID ANSWER DISPLAY</h2></div>
        <div className="font-controls" role="group" aria-label="Script font size">
          <span>FONT</span>
          {sizes.map((size) => <button key={size} className={fontSize === size ? 'selected' : ''} onClick={() => setFontSize(size)} aria-pressed={fontSize === size}>{size}</button>)}
        </div>
      </div>

      {question && (
        <div className="current-question">
          <span>INCOMING QUESTION</span>
          <p>{question}</p>
        </div>
      )}

      {!question && !answer && !isGenerating ? (
        <div className="teleprompter-empty">
          <div className="empty-wave"><AudioLines size={23} /><span /><span /><span /></div>
          <strong>YOUR RESPONSE WILL APPEAR HERE</strong>
          <span>Send a question from the live feed to begin.</span>
        </div>
      ) : (
        <div className="answer-sections" aria-live="polite">
          <article className="answer-block hook-block">
            <div className="answer-label"><span className="answer-number">01</span><span className="answer-kind">[ HOOK ]</span><small>BUY A MOMENT</small></div>
            <p className={sections.hook ? 'answer-copy populated' : 'answer-copy pending'}>
              {sections.hook || (isGenerating ? 'Waiting for opening line…' : 'Opening line')}
            </p>
          </article>
          <article className="answer-block script-block">
            <div className="answer-label"><span className="answer-number">02</span><span className="answer-kind">[ SCRIPT ]</span><small>SAY THIS</small></div>
            <p className={`answer-copy script-copy ${sections.script ? 'populated' : 'pending'}`}>
              {sections.script || (isGenerating ? 'Building your answer…' : 'Your clear, speakable answer')}
              {isGenerating && sections.script && <span className="stream-caret" />}
            </p>
          </article>
          <article className="answer-block meaning-block">
            <div className="answer-label"><span className="answer-number">03</span><span className="answer-kind">[ INTI / ARTI ]</span><small>UNDERSTAND IT</small></div>
            <p className={sections.meaning ? 'answer-copy populated' : 'answer-copy pending'}>
              {sections.meaning || (isGenerating ? 'Preparing Indonesian context…' : 'Ringkasan makna dalam Bahasa Indonesia')}
            </p>
          </article>
        </div>
      )}

      {error && <div className="live-error answer-error"><AlertTriangle size={14} /><span>{error}</span><button onClick={onClear} aria-label="Dismiss error"><X size={14} /></button></div>}

      <div className="teleprompter-controls">
        <button className="generate-button" onClick={onGenerate} disabled={!canGenerate || isGenerating}>
          {isGenerating ? <LoaderCircle size={16} className="spin" /> : <Activity size={16} />}
          {isGenerating ? 'GENERATING RESPONSE' : 'GENERATE ANSWER'}
          {!isGenerating && <kbd>SPACEBAR</kbd>}
        </button>
        <button className="simplify-button" onClick={onSimplify} disabled={!hasAnswer || isGenerating}><Sparkles size={14} /> SIMPLIFY MORE</button>
        <button className="clear-button" onClick={onClear} disabled={!question && !answer && !error}><X size={14} /> CLEAR HUD</button>
      </div>
      <div className="teleprompter-footnote"><Volume2 size={13} /><span>Speak naturally. Short sentences. Your experience, your voice.</span><span className="stream-state">{isGenerating ? <><span className="feed-pulse" /> STREAMING</> : <><span className="feed-dot" /> {hasAnswer ? 'READY TO SPEAK' : 'AWAITING QUESTION'}</>}</span></div>
    </section>
  );
}

export default function LiveHud({ apiConfig, targetLanguage, compact }) {
  const [audioActive, setAudioActive] = useState(false);
  const [audioStatus, setAudioStatus] = useState('Tab audio capture is available in supported browsers.');
  const [audioBars, setAudioBars] = useState(DEFAULT_BARS);
  const [audioLevel, setAudioLevel] = useState(0);
  const [micSupported] = useState(() => typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition));
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState('');
  const [transcriptLanguage, setTranscriptLanguage] = useState('en-US');
  const [transcript, setTranscript] = useState('');
  const [draft, setDraft] = useState('');
  const [autoTrigger, setAutoTrigger] = useState(false);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [fontSize, setFontSize] = useState('M');
  const audioStreamRef = useRef(null);
  const audioContextRef = useRef(null);
  const animationFrameRef = useRef(0);
  const recognitionRef = useRef(null);
  const micActiveRef = useRef(false);
  const micRestartTimerRef = useRef(0);
  const silenceTimerRef = useRef(0);
  const lastAutoQuestionRef = useRef('');
  const transcriptRef = useRef('');
  const autoTriggerRef = useRef(autoTrigger);
  const abortControllerRef = useRef(null);
  const submitRef = useRef(null);

  useEffect(() => {
    autoTriggerRef.current = autoTrigger;
    if (!autoTrigger) window.clearTimeout(silenceTimerRef.current);
  }, [autoTrigger]);

  const stopTabAudio = useCallback(() => {
    cancelAnimationFrame(animationFrameRef.current);
    audioStreamRef.current?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    audioStreamRef.current = null;
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close();
    }
    audioContextRef.current = null;
    setAudioActive(false);
    setAudioLevel(0);
    setAudioBars(DEFAULT_BARS);
  }, []);

  const stopMic = useCallback(() => {
    micActiveRef.current = false;
    window.clearTimeout(micRestartTimerRef.current);
    window.clearTimeout(silenceTimerRef.current);
    try {
      recognitionRef.current?.stop();
    } catch (stopError) {
      setMicError(`Could not stop speech recognition: ${stopError.message}`);
    }
    recognitionRef.current = null;
    setMicActive(false);
  }, []);

  const captureTabAudio = useCallback(async () => {
    if (audioActive) {
      stopTabAudio();
      setAudioStatus('Tab audio capture stopped.');
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setAudioStatus('Tab audio capture is not supported in this browser.');
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      audioStreamRef.current = displayStream;
      displayStream.getVideoTracks().forEach((track) => track.stop());
      const tracks = displayStream.getAudioTracks();
      if (!tracks.length) {
        stopTabAudio();
        setAudioStatus('No tab audio was shared. Select a tab and enable “Share tab audio”.');
        return;
      }

      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        stopTabAudio();
        setAudioStatus('Web Audio API is not supported in this browser.');
        return;
      }
      const context = new AudioContextClass();
      audioContextRef.current = context;
      await context.resume();
      const analyser = context.createAnalyser();
      analyser.fftSize = 128;
      context.createMediaStreamSource(displayStream).connect(analyser);
      const values = new Uint8Array(analyser.frequencyBinCount);
      let lastPaint = 0;
      const draw = (time) => {
        analyser.getByteFrequencyData(values);
        if (time - lastPaint > 48) {
          const bars = Array.from({ length: 28 }, (_, index) => {
            const bin = values[Math.floor(index * values.length / 28)] || 0;
            return Math.max(5, Math.round((bin / 255) * 100));
          });
          setAudioBars(bars);
          setAudioLevel(Math.round(values.reduce((sum, value) => sum + value, 0) / values.length / 255 * 100));
          lastPaint = time;
        }
        animationFrameRef.current = requestAnimationFrame(draw);
      };
      animationFrameRef.current = requestAnimationFrame(draw);
      tracks[0].onended = () => {
        stopTabAudio();
        setAudioStatus('Tab audio source ended.');
      };
      setAudioActive(true);
      setAudioStatus('Listening to shared tab audio. Video track stopped.');
    } catch (captureError) {
      stopTabAudio();
      if (captureError.name === 'NotAllowedError') {
        setAudioStatus('Screen-share permission was cancelled or denied.');
      } else {
        setAudioStatus(`Audio capture failed: ${captureError.message}`);
      }
    }
  }, [audioActive, stopTabAudio]);

  const toggleMic = useCallback(() => {
    if (micActiveRef.current) {
      stopMic();
      setMicError('');
      return;
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setMicError('SpeechRecognition is unavailable. Try Chrome, or enter a question manually.');
      return;
    }

    try {
      const recognition = new Recognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = transcriptLanguage;
      recognition.onresult = (event) => {
        let nextTranscript = '';
        for (let index = 0; index < event.results.length; index += 1) {
          nextTranscript += `${event.results[index][0].transcript} `;
        }
        nextTranscript = nextTranscript.trim();
        setTranscript(nextTranscript);
        transcriptRef.current = nextTranscript;
        if (autoTriggerRef.current && nextTranscript) {
          window.clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = window.setTimeout(() => {
            const previousTranscript = lastAutoQuestionRef.current;
            const questionText = previousTranscript && nextTranscript.startsWith(previousTranscript)
              ? nextTranscript.slice(previousTranscript.length).trim()
              : nextTranscript;
            if (questionText) {
              lastAutoQuestionRef.current = nextTranscript;
              submitRef.current?.(questionText);
            }
          }, 2000);
        }
      };
      recognition.onerror = (event) => {
        if (event.error === 'no-speech') return;
        setMicError(event.error === 'not-allowed'
          ? 'Microphone permission was denied. Allow microphone access or enter a question manually.'
          : `Speech recognition error: ${event.error}`);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          micActiveRef.current = false;
          setMicActive(false);
        }
      };
      recognition.onend = () => {
        if (!micActiveRef.current) return;
        micRestartTimerRef.current = window.setTimeout(() => {
          if (!micActiveRef.current) return;
          try {
            recognition.start();
          } catch (restartError) {
            micActiveRef.current = false;
            setMicActive(false);
            setMicError(`Could not restart speech recognition: ${restartError.message}`);
          }
        }, 250);
      };
      recognition.start();
      recognitionRef.current = recognition;
      micActiveRef.current = true;
      setMicActive(true);
      setMicError('');
      setTranscript('');
      transcriptRef.current = '';
      lastAutoQuestionRef.current = '';
    } catch (startError) {
      setMicError(`Could not start speech recognition: ${startError.message}`);
    }
  }, [stopMic, transcriptLanguage]);

  const requestAnswer = useCallback(async (nextQuestion, simplifySource = '') => {
    const cleanQuestion = nextQuestion.trim();
    if (!cleanQuestion) return;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setQuestion(cleanQuestion);
    setDraft('');
    setAnswer('');
    setError('');
    setIsGenerating(true);

    const memory = readKnowledgeBase();
    const languageInstruction = targetLanguage === 'INDONESIA'
      ? 'Write the spoken answer in natural, professional Indonesian.'
      : targetLanguage === 'ENGLISH B1/B2'
        ? 'Write the spoken answer in clear, easy-to-speak English at B1/B2 level.'
        : 'Match the spoken answer language to the interviewer question (English or Indonesian). For English, use clear B1/B2 English. For Indonesian, use natural professional Indonesian.';
    const formatInstruction = `Return only these three labeled sections in this exact order:
[HOOK] One short, natural time-buyer sentence.
[SCRIPT] 3–4 short, active-voice sentences grounded only in the candidate context below. Use everyday words and make it easy to say out loud.
[INTI / ARTI] 1–2 concise Indonesian lines explaining the spoken answer.
${languageInstruction}
Never invent candidate details. If context is missing, answer honestly without claiming unsupported experience.`;
    const systemPrompt = `You are VOX, a calm interview speaking coach. Help the candidate answer the live interview question with truthful, concise, natural language.

Candidate: ${memory.candidateName || 'Not provided'}
Target role: ${memory.targetRole || 'Not provided'}
CV and experience:
${memory.cvContent || 'Not provided'}

Job description:
${memory.jdContent || 'Not provided'}

Candidate private cheat-notes:
${memory.customNotes || 'Not provided'}

${formatInstruction}`;
    const messages = simplifySource
      ? [
          { role: 'system', content: `${systemPrompt}\nRewrite the existing answer to be much easier to speak: use very basic vocabulary, very short sentences, and preserve the true meaning and all three required sections.` },
          { role: 'user', content: `Interview question: ${cleanQuestion}\n\nExisting answer to simplify:\n${simplifySource}` },
        ]
      : [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Answer this interview question:\n${cleanQuestion}` },
        ];

    try {
      for await (const chunk of streamChatCompletion(apiConfig, messages, { signal: controller.signal })) {
        setAnswer((current) => current + chunk);
      }
    } catch (requestError) {
      if (requestError.name !== 'AbortError') setError(requestError.message);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setIsGenerating(false);
      }
    }
  }, [apiConfig, targetLanguage]);

  const pendingTranscript = transcript.startsWith(lastAutoQuestionRef.current)
    ? transcript.slice(lastAutoQuestionRef.current.length).trim()
    : transcript;
  const handleGenerate = useCallback(() => {
    const nextQuestion = question || pendingTranscript;
    if (!question && nextQuestion) lastAutoQuestionRef.current = transcriptRef.current;
    requestAnswer(nextQuestion);
  }, [pendingTranscript, question, requestAnswer]);
  submitRef.current = requestAnswer;

  const handleSimplify = useCallback(() => {
    if (question && answer) requestAnswer(question, answer);
  }, [answer, question, requestAnswer]);

  const clearHud = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    lastAutoQuestionRef.current = transcriptRef.current;
    setIsGenerating(false);
    setQuestion('');
    setAnswer('');
    setError('');
    setDraft('');
  }, []);

  useEffect(() => {
    function onKeyDown(event) {
      if (event.code !== 'Space' || event.repeat || event.defaultPrevented) return;
      const target = event.target;
      const isTyping = target instanceof HTMLElement && (
        target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
      );
      if (isTyping) return;
      event.preventDefault();
      if (!isGenerating && (question || pendingTranscript)) handleGenerate();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleGenerate, isGenerating, pendingTranscript, question]);

  useEffect(() => () => {
    cancelAnimationFrame(animationFrameRef.current);
    audioStreamRef.current?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') audioContextRef.current.close();
    micActiveRef.current = false;
    window.clearTimeout(micRestartTimerRef.current);
    window.clearTimeout(silenceTimerRef.current);
    try {
      recognitionRef.current?.stop();
    } catch (stopError) {
      console.warn('Speech recognition cleanup failed.', stopError);
    }
    abortControllerRef.current?.abort();
  }, []);

  const hasAnswer = useMemo(() => Boolean(answer.trim()), [answer]);
  const handleManualSubmit = (value) => {
    const nextQuestion = value.trim();
    if (nextQuestion) {
      lastAutoQuestionRef.current = transcriptRef.current;
      requestAnswer(nextQuestion);
    }
  };

  return (
    <section className={`live-hud-grid ${compact ? 'live-compact' : ''}`} aria-label="Live interview copilot">
      <AudioRadarPanel
        audioBars={audioBars}
        audioLevel={audioLevel}
        audioStatus={audioStatus}
        onToggleAudio={captureTabAudio}
        audioActive={audioActive}
        transcript={transcript}
        draft={draft}
        setDraft={setDraft}
        onSubmit={handleManualSubmit}
        micActive={micActive}
        micSupported={micSupported}
        micError={micError}
        onToggleMic={toggleMic}
        transcriptLanguage={transcriptLanguage}
        setTranscriptLanguage={setTranscriptLanguage}
        autoTrigger={autoTrigger}
        setAutoTrigger={setAutoTrigger}
      />
      <AnswerTeleprompter
        question={question}
        answer={answer}
        isGenerating={isGenerating}
        error={error}
        fontSize={fontSize}
        setFontSize={setFontSize}
        onGenerate={handleGenerate}
        onSimplify={handleSimplify}
        onClear={clearHud}
        hasAnswer={hasAnswer}
        canGenerate={Boolean(question || pendingTranscript)}
      />
    </section>
  );
}
