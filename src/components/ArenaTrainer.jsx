import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, ArrowRight, Award, Check, Code2, Headphones, Lightbulb,
  LoaderCircle, Mic, MicOff, Play, RotateCcw, ShieldCheck, Sparkles, Star,
  Target, Users, Volume2, X,
} from 'lucide-react';
import { streamChatCompletion } from '../services/aiService.js';

const QUESTION_LIMIT = 5;
const PERSONAS = [
  { id: 'hr', label: 'HR RECRUITER', icon: Users, detail: 'Motivation, personality & culture fit' },
  { id: 'technical', label: 'TECHNICAL LEAD', icon: Code2, detail: 'Projects, problem solving & technical depth' },
  { id: 'behavioral', label: 'BEHAVIORAL STAR', icon: Star, detail: 'Challenging situational STAR questions' },
];
const LANGUAGES = [
  { id: 'english', label: 'ENGLISH SPEAKING COACH', note: 'B1 / B2 · MIXED ID–EN OK' },
  { id: 'indonesia', label: 'INDONESIA PROFESSIONAL', note: 'NATURAL · PROFESIONAL' },
];
const EMPTY_MEMORY = {
  candidateName: '',
  targetRole: '',
  cvContent: '',
  jdContent: '',
  customNotes: '',
};

function readKnowledgeBase() {
  try {
    return { ...EMPTY_MEMORY, ...JSON.parse(localStorage.getItem('knowledgeBase') || '{}') };
  } catch {
    return { ...EMPTY_MEMORY };
  }
}

function parseStructuredResponse(text, label) {
  const content = text.replace(/```(?:json)?/gi, '').trim();
  const firstBrace = content.indexOf('{');
  const lastBrace = content.lastIndexOf('}');
  if (firstBrace < 0 || lastBrace <= firstBrace) {
    throw new Error(`${label} response was not valid JSON. Try again.`);
  }
  try {
    return JSON.parse(content.slice(firstBrace, lastBrace + 1));
  } catch {
    throw new Error(`${label} response could not be parsed. Try again.`);
  }
}

function validateQuestionResponse(data) {
  const question = typeof data.question === 'string' ? data.question.trim() : '';
  const hints = Array.isArray(data.hints) ? data.hints.filter((hint) => typeof hint === 'string' && hint.trim()).slice(0, 2) : [];
  if (!question || hints.length !== 2) {
    throw new Error('The interviewer response is missing a question or its two hint keywords.');
  }
  return { question, hints };
}

function validateEvaluation(data) {
  const relevance = Number(data.relevance);
  const clarity = Number(data.clarity);
  const nativeUpgrade = typeof data.nativeUpgrade === 'string' ? data.nativeUpgrade.trim() : '';
  const quickFeedback = data.quickFeedback;
  if (
    !Number.isFinite(relevance) || relevance < 0 || relevance > 100 ||
    !Number.isFinite(clarity) || clarity < 0 || clarity > 100 ||
    !nativeUpgrade ||
    typeof quickFeedback?.good !== 'string' || !quickFeedback.good.trim() ||
    typeof quickFeedback?.improve !== 'string' || !quickFeedback.improve.trim()
  ) {
    throw new Error('The coaching report is incomplete. Submit the answer again.');
  }
  return { relevance, clarity, nativeUpgrade, quickFeedback };
}

function ArenaCorners() {
  return <span aria-hidden="true" className="arena-corners"><i /><i /><i /><i /></span>;
}

function speak(text, language, rate, setStatus) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    setStatus('Text-to-speech is not supported in this browser.');
    return false;
  }

  window.speechSynthesis.cancel();
  const utterance = new window.SpeechSynthesisUtterance(text);
  const languageCode = language === 'indonesia' ? 'id-ID' : 'en-US';
  const voices = window.speechSynthesis.getVoices();
  const preferredLanguages = language === 'indonesia' ? ['id-id', 'id'] : ['en-us', 'en-gb', 'en'];
  const voice = preferredLanguages
    .map((preferred) => voices.find((candidate) => candidate.lang.toLowerCase() === preferred))
    .find(Boolean)
    || voices.find((candidate) => candidate.lang.toLowerCase().startsWith(languageCode.slice(0, 2)));
  if (voice) utterance.voice = voice;
  utterance.lang = languageCode;
  utterance.rate = rate;
  utterance.onstart = () => setStatus('VOICE OUTPUT / PLAYING');
  utterance.onend = () => setStatus(voice ? `VOICE OUTPUT / ${voice.lang}` : `VOICE OUTPUT / ${languageCode}`);
  utterance.onerror = (event) => setStatus(`Text-to-speech error: ${event.error}`);

  try {
    window.speechSynthesis.speak(utterance);
    return true;
  } catch (error) {
    setStatus(`Could not play speech: ${error.message}`);
    return false;
  }
}

function ScoreMeter({ label, score, tone }) {
  return (
    <div className={`arena-score ${tone}`}>
      <div className="score-topline"><span>{label}</span><small>0—100</small></div>
      <div className="score-number">{score}<span>/100</span></div>
      <div className="score-track"><i style={{ width: `${score}%` }} /></div>
    </div>
  );
}

export default function ArenaTrainer({ apiConfig, compact }) {
  const [persona, setPersona] = useState('hr');
  const [trainingLanguage, setTrainingLanguage] = useState('english');
  const [sessionActive, setSessionActive] = useState(false);
  const [sessionComplete, setSessionComplete] = useState(false);
  const [questionNumber, setQuestionNumber] = useState(0);
  const [question, setQuestion] = useState('');
  const [hints, setHints] = useState([]);
  const [showHint, setShowHint] = useState(false);
  const [answer, setAnswer] = useState('');
  const [report, setReport] = useState(null);
  const [scores, setScores] = useState([]);
  const [isLoadingQuestion, setIsLoadingQuestion] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [error, setError] = useState('');
  const [micError, setMicError] = useState('');
  const [micLanguage, setMicLanguage] = useState('en-US');
  const [micActive, setMicActive] = useState(false);
  const [micSupported] = useState(() => typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition));
  const [ttsSupported] = useState(() => typeof window !== 'undefined' && Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance));
  const [speakerStatus, setSpeakerStatus] = useState('VOICE OUTPUT / STANDBY');
  const [speechRate, setSpeechRate] = useState(1);
  const recognitionRef = useRef(null);
  const controllerRef = useRef(null);
  const questionHistoryRef = useRef([]);
  const micActiveRef = useRef(false);
  const micRestartTimerRef = useRef(0);

  const personaDetails = PERSONAS.find((item) => item.id === persona);
  const languageDetails = LANGUAGES.find((item) => item.id === trainingLanguage);
  const averageScore = scores.length
    ? Math.round(scores.reduce((total, item) => total + item.relevance + item.clarity, 0) / (scores.length * 2))
    : 0;

  useEffect(() => {
    setMicLanguage(trainingLanguage === 'english' ? 'en-US' : 'id-ID');
  }, [trainingLanguage]);

  const speakQuestion = useCallback((text) => {
    speak(text, trainingLanguage, speechRate, setSpeakerStatus);
  }, [speechRate, trainingLanguage]);
  const speakQuestionRef = useRef(speakQuestion);

  const speakUpgrade = useCallback(() => {
    if (report?.nativeUpgrade) speak(report.nativeUpgrade, 'english', speechRate, setSpeakerStatus);
  }, [report, speechRate]);

  const stopMic = useCallback(() => {
    micActiveRef.current = false;
    window.clearTimeout(micRestartTimerRef.current);
    try {
      recognitionRef.current?.stop();
    } catch (stopError) {
      setMicError(`Could not stop microphone: ${stopError.message}`);
    }
    recognitionRef.current = null;
    setMicActive(false);
  }, []);

  const generateQuestion = useCallback(async (number, selectedPersona, selectedLanguage, previousQuestions = []) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setIsLoadingQuestion(true);
    setError('');
    setQuestion('');
    setHints([]);
    setShowHint(false);
    setAnswer('');
    setReport(null);
    setMicError('');
    const memory = readKnowledgeBase();
    const personaLabel = PERSONAS.find((item) => item.id === selectedPersona)?.label || 'HR RECRUITER';
    const languagePrompt = selectedLanguage === 'english'
      ? 'Ask the question in simple, clear B1/B2 English. The candidate may answer in English or mixed Indonesian-English.'
      : 'Ask the question in natural professional Indonesian.';
    const personaPrompt = selectedPersona === 'technical'
      ? 'Focus on project ownership, technical choices, trade-offs, problem solving, and relevant technical details.'
      : selectedPersona === 'behavioral'
        ? 'Ask a challenging situational behavioral question suitable for a STAR (Situation, Task, Action, Result) answer.'
        : 'Focus on motivation, personality, collaboration, and culture fit.';
    const messages = [
      {
        role: 'system',
        content: `You are a realistic but supportive interviewer with the persona: ${personaLabel}. ${personaPrompt} ${languagePrompt}
Generate exactly one relevant interview question. Avoid repeating these prior questions: ${previousQuestions.join(' | ') || 'None'}.
Use the candidate CV and job description below to make it specific. Never invent candidate facts.
Return only valid JSON with this shape: {"question":"one question","hints":["keyword one","keyword two"]}.
The hints must be exactly two short keywords that can help a blank candidate start answering.`,
      },
      {
        role: 'user',
        content: `Candidate: ${memory.candidateName || 'Not provided'}
Target role: ${memory.targetRole || 'Not provided'}
CV and experience:
${memory.cvContent || 'Not provided'}

Job description:
${memory.jdContent || 'Not provided'}

Private candidate notes:
${memory.customNotes || 'Not provided'}

Generate interview question ${number} of ${QUESTION_LIMIT}.`,
      },
    ];

    try {
      let output = '';
      for await (const chunk of streamChatCompletion(apiConfig, messages, { signal: controller.signal })) {
        output += chunk;
      }
      const next = validateQuestionResponse(parseStructuredResponse(output, 'Interviewer'));
      if (controllerRef.current !== controller) return;
      questionHistoryRef.current = [...previousQuestions, next.question];
      setQuestion(next.question);
      setHints(next.hints);
    } catch (requestError) {
      if (requestError.name !== 'AbortError') setError(requestError.message);
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setIsLoadingQuestion(false);
      }
    }
  }, [apiConfig]);

  useEffect(() => { speakQuestionRef.current = speakQuestion; }, [speakQuestion]);

  useEffect(() => {
    if (question && sessionActive) speakQuestionRef.current(question);
  }, [question, sessionActive]);

  const launchSimulation = useCallback(() => {
    stopMic();
    window.speechSynthesis?.cancel();
    questionHistoryRef.current = [];
    setSessionActive(true);
    setSessionComplete(false);
    setQuestionNumber(1);
    setScores([]);
    setAnswer('');
    setReport(null);
    setError('');
    generateQuestion(1, persona, trainingLanguage, []);
  }, [generateQuestion, persona, stopMic, trainingLanguage]);

  const toggleMic = useCallback(() => {
    if (micActiveRef.current) {
      stopMic();
      return;
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setMicError('Speech recognition is not available. Type or edit your answer below.');
      return;
    }

    try {
      const recognition = new Recognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = micLanguage;
      recognition.onresult = (event) => {
        let nextAnswer = '';
        for (let index = 0; index < event.results.length; index += 1) {
          nextAnswer += `${event.results[index][0].transcript} `;
        }
        setAnswer(nextAnswer.trim());
      };
      recognition.onerror = (event) => {
        if (event.error === 'no-speech') return;
        setMicError(event.error === 'not-allowed'
          ? 'Microphone access was denied. Allow access or type your answer.'
          : `Speech recognition error: ${event.error}`);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          micActiveRef.current = false;
          setMicActive(false);
        }
      };
      recognition.onend = () => {
        if (!micActiveRef.current) {
          setMicActive(false);
          recognitionRef.current = null;
          return;
        }
        micRestartTimerRef.current = window.setTimeout(() => {
          if (!micActiveRef.current) return;
          try {
            recognition.start();
          } catch (restartError) {
            micActiveRef.current = false;
            setMicActive(false);
            recognitionRef.current = null;
            setMicError(`Could not restart speech recognition: ${restartError.message}`);
          }
        }, 250);
      };
      recognition.start();
      recognitionRef.current = recognition;
      micActiveRef.current = true;
      setMicActive(true);
      setMicError('');
    } catch (startError) {
      setMicError(`Could not start microphone: ${startError.message}`);
    }
  }, [micLanguage, stopMic]);

  const submitAnswer = useCallback(async () => {
    if (!question || !answer.trim()) return;
    stopMic();
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setIsEvaluating(true);
    setError('');
    setReport(null);
    const memory = readKnowledgeBase();
    const messages = [
      {
        role: 'system',
        content: `You are an encouraging English speaking coach evaluating a mock interview answer.
Evaluate how relevant the answer is to the question and the candidate's real CV (0-100), and how clear and easy to follow the spoken answer is (0-100).
Rewrite the answer as correct, natural, concise, easy-to-speak B1/B2 workplace English. If the candidate mixed Indonesian and English, translate the intended meaning without inventing facts. If training is in Indonesian, still provide the Native Upgrade in English for speaking practice.
Give one short thing done well and one short improvement action.
Return only valid JSON with this shape: {"relevance":0,"clarity":0,"nativeUpgrade":"...","quickFeedback":{"good":"...","improve":"..."}}.
Use integer scores from 0 to 100. Do not include markdown or extra fields.`,
      },
      {
        role: 'user',
        content: `Training persona: ${personaDetails.label}
Training language: ${languageDetails.label}
Candidate: ${memory.candidateName || 'Not provided'}
Target role: ${memory.targetRole || 'Not provided'}
CV:
${memory.cvContent || 'Not provided'}

Job description:
${memory.jdContent || 'Not provided'}

Interview question:
${question}

Candidate's spoken answer:
${answer.trim()}`,
      },
    ];

    try {
      let output = '';
      for await (const chunk of streamChatCompletion(apiConfig, messages, { signal: controller.signal })) {
        output += chunk;
      }
      const result = validateEvaluation(parseStructuredResponse(output, 'Coach'));
      if (controllerRef.current !== controller) return;
      setReport(result);
      setScores((current) => [...current, { relevance: result.relevance, clarity: result.clarity }]);
    } catch (requestError) {
      if (requestError.name !== 'AbortError') setError(requestError.message);
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setIsEvaluating(false);
      }
    }
  }, [answer, apiConfig, languageDetails.label, personaDetails.label, question, stopMic]);

  const nextQuestion = useCallback(() => {
    if (questionNumber >= QUESTION_LIMIT) {
      setSessionComplete(true);
      setSessionActive(false);
      window.speechSynthesis?.cancel();
      return;
    }
    const nextNumber = questionNumber + 1;
    setQuestionNumber(nextNumber);
    generateQuestion(nextNumber, persona, trainingLanguage, questionHistoryRef.current);
  }, [generateQuestion, persona, questionNumber, trainingLanguage]);

  useEffect(() => () => {
    controllerRef.current?.abort();
    micActiveRef.current = false;
    window.clearTimeout(micRestartTimerRef.current);
    try {
      recognitionRef.current?.stop();
    } catch (stopError) {
      console.warn('Arena microphone cleanup failed.', stopError);
    }
    window.speechSynthesis?.cancel();
  }, []);

  return (
    <section className={`arena-workspace ${compact ? 'arena-compact' : ''}`} aria-label="Arena mock interview trainer">
      <section className="arena-preflight panel">
        <ArenaCorners />
        <div className="arena-preflight-header">
          <div className="arena-section-mark amber-mark"><ShieldCheck size={16} /></div>
          <div><span className="arena-kicker">03.A / PRE-FLIGHT SETUP</span><h2>CONFIGURE YOUR SESSION</h2></div>
          <div className="arena-progress">
            <span>{sessionComplete ? 'SESSION COMPLETE' : `QUESTION ${String(questionNumber || 0).padStart(2, '0')} / ${String(QUESTION_LIMIT).padStart(2, '0')}`}</span>
            <div className="progress-pips">{Array.from({ length: QUESTION_LIMIT }, (_, index) => <i key={index} className={index < scores.length ? 'complete' : index + 1 === questionNumber && scores.length < questionNumber ? 'current' : ''} />)}</div>
          </div>
        </div>

        <div className="arena-setup-body">
          <div className="arena-setup-group persona-group">
            <span className="arena-field-label">INTERVIEWER PERSONA <small>SELECT YOUR OPPONENT</small></span>
            <div className="persona-options">
              {PERSONAS.map(({ id, label, icon: Icon, detail }) => (
                <button key={id} className={`persona-option ${persona === id ? 'selected' : ''}`} onClick={() => setPersona(id)} disabled={sessionActive && !sessionComplete} aria-pressed={persona === id}>
                  <Icon size={15} /><span><b>{label}</b><small>{detail}</small></span><i />
                </button>
              ))}
            </div>
          </div>
          <div className="arena-setup-bottom">
            <div className="arena-setup-group language-group">
              <span className="arena-field-label">TRAINING LANGUAGE <small>COACH OUTPUT</small></span>
              <div className="language-options">
                {LANGUAGES.map(({ id, label, note }) => (
                  <button key={id} className={`training-language ${trainingLanguage === id ? 'selected' : ''}`} onClick={() => setTrainingLanguage(id)} disabled={sessionActive && !sessionComplete} aria-pressed={trainingLanguage === id}>
                    <span>{label}</span><small>{note}</small>
                  </button>
                ))}
              </div>
            </div>
            <button className="launch-simulation" onClick={launchSimulation} disabled={isLoadingQuestion || isEvaluating}>
              {isLoadingQuestion ? <LoaderCircle size={16} className="spin" /> : sessionActive ? <RotateCcw size={15} /> : <Play size={15} />}
              {sessionActive ? 'RESTART SIMULATION' : 'LAUNCH SIMULATION'}
            </button>
          </div>
        </div>
      </section>

      {sessionComplete && (
        <div className="arena-complete panel" role="status">
          <div className="complete-icon"><Award size={21} /></div>
          <div><span className="arena-kicker">SIMULATION COMPLETE / 05 QUESTIONS</span><h2>TRAINING RUN LOGGED</h2><p>Average score across completed evaluations</p></div>
          <div className="complete-score">{averageScore}<small>/100</small></div>
          <button onClick={launchSimulation}><RotateCcw size={14} /> RUN AGAIN</button>
        </div>
      )}

      <div className="arena-console-stack">
        <section className="arena-panel interviewer-console">
          <ArenaCorners />
          <div className="arena-panel-heading">
            <div className="arena-section-mark amber-mark"><Headphones size={16} /></div>
            <div><span className="arena-kicker">03.B / AI INTERVIEWER CONSOLE</span><h2>{sessionActive ? personaDetails.label : 'INTERVIEWER STANDBY'}</h2></div>
            <span className={`arena-live-status ${isLoadingQuestion ? 'working' : question && sessionActive ? 'ready' : ''}`}><i />{isLoadingQuestion ? 'THINKING' : question && sessionActive ? 'ON THE RECORD' : 'IDLE'}</span>
          </div>
          <div className="interviewer-body">
            <div className="interviewer-avatar"><span className="avatar-ring"><Headphones size={21} /></span><i /><i /><i /></div>
            <div className="interviewer-copy">
              <span className="arena-field-label">{sessionActive ? `QUESTION ${String(questionNumber).padStart(2, '0')} / ${QUESTION_LIMIT}` : 'SIMULATION NOT STARTED'}</span>
              {isLoadingQuestion ? (
                <div className="question-loading"><LoaderCircle size={16} className="spin" /> Building a question from your profile…</div>
              ) : question ? (
                <p className="interview-question">{question}</p>
              ) : (
                <p className="interviewer-idle-copy">Launch a simulation to meet your interviewer. Questions are generated from your CV and target role.</p>
              )}
              {error && sessionActive && !question && !isLoadingQuestion && (
                <button className="retry-question" onClick={() => generateQuestion(questionNumber, persona, trainingLanguage, questionHistoryRef.current)}>
                  <RotateCcw size={12} /> RETRY QUESTION
                </button>
              )}
              {showHint && hints.length > 0 && (
                <div className="hint-keywords"><span>HINT SIGNALS</span>{hints.map((hint) => <b key={hint}>{hint}</b>)}</div>
              )}
            </div>
            <div className="interviewer-controls">
              <div className="tts-rate-control" role="group" aria-label="Speech playback speed">
                <span>RATE</span>
                {[0.85, 1].map((rate) => <button key={rate} className={speechRate === rate ? 'selected' : ''} onClick={() => setSpeechRate(rate)}>{rate === 1 ? '1.0' : rate.toFixed(2)}×</button>)}
              </div>
              <button className="replay-voice" onClick={() => speakQuestion(question)} disabled={!question || !ttsSupported}><Volume2 size={14} /> REPLAY VOICE</button>
              <button className="show-hint" onClick={() => setShowHint((visible) => !visible)} disabled={!hints.length}><Lightbulb size={14} /> {showHint ? 'HIDE HINT' : 'SHOW HINT'}</button>
            </div>
          </div>
          <div className="speaker-status"><span className={speakerStatus.includes('PLAYING') ? 'feed-pulse' : 'feed-dot'} />{speakerStatus}{!ttsSupported && <span className="tts-fallback"> · TTS UNAVAILABLE — READ QUESTION ON SCREEN</span>}</div>
        </section>

        <section className="arena-panel candidate-console">
          <ArenaCorners />
          <div className="arena-panel-heading">
            <div className="arena-section-mark emerald-mark"><Mic size={16} /></div>
            <div><span className="arena-kicker">03.C / CANDIDATE RESPONSE</span><h2>VOICE-TO-TEXT ANSWER</h2></div>
            <span className={`arena-live-status ${micActive ? 'ready' : ''}`}><i />{micActive ? 'RECORDING' : 'MIC STANDBY'}</span>
          </div>
          <div className="candidate-entry">
            <div className="candidate-mic-zone">
              <button className={`candidate-mic-button ${micActive ? 'recording' : ''}`} onClick={toggleMic} disabled={!micSupported || !sessionActive || !question || isEvaluating}>
                {micActive ? <MicOff size={20} /> : <Mic size={20} />}
                <span>{micActive ? 'STOP SPEAKING' : 'CLICK TO SPEAK'}</span>
                <small>{micActive ? 'CAPTURING ANSWER / CLICK TO FINISH' : 'PRESS TO RECORD YOUR ANSWER'}</small>
              </button>
              <label className="mic-language-select"><span>VOICE INPUT</span>
                <select value={micLanguage} onChange={(event) => setMicLanguage(event.target.value)} disabled={micActive}>
                  <option value="en-US">ENGLISH / EN-US</option>
                  <option value="id-ID">INDONESIAN / ID-ID</option>
                </select>
              </label>
            </div>
            <div className="candidate-transcript-zone">
              <label htmlFor="candidate-answer" className="arena-field-label">ANSWER TRANSCRIPT <small>EDIT BEFORE SUBMIT</small></label>
              <textarea id="candidate-answer" value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder={sessionActive ? 'Your spoken answer appears here. You can edit or type your response…' : 'Launch a simulation first to start answering.'} disabled={!sessionActive || isEvaluating} />
              <div className="transcript-meta"><span><span className={micActive ? 'feed-pulse' : 'feed-dot'} />{micActive ? 'TRANSCRIBING IN REAL TIME' : 'TRANSCRIPT READY'}</span><span>{answer.trim().split(/\s+/).filter(Boolean).length} WORDS</span></div>
            </div>
          </div>
          {!micSupported && <p className="arena-support-note"><Lightbulb size={13} /> Speech recognition is not supported here. Type or paste your answer in the transcript box.</p>}
          {micError && <p className="arena-inline-error"><AlertTriangle size={13} />{micError}</p>}
          <div className="candidate-submit-row">
            <span>Mixed English / Indonesian speech can be corrected in the transcript before sending.</span>
            <button className="submit-answer" onClick={submitAnswer} disabled={!sessionActive || !question || !answer.trim() || isEvaluating}>
              {isEvaluating ? <LoaderCircle size={15} className="spin" /> : <ArrowRight size={15} />}
              {isEvaluating ? 'COACHING YOUR ANSWER' : 'SUBMIT ANSWER'}
            </button>
          </div>
        </section>
      </div>

      {error && <div className="arena-error" role="alert"><AlertTriangle size={15} /><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss error"><X size={14} /></button></div>}

      {report && (
        <section className="arena-report panel">
          <ArenaCorners />
          <div className="report-heading">
            <div className="arena-section-mark emerald-mark"><Target size={16} /></div>
            <div><span className="arena-kicker">03.D / INSTANT COACHING REPORT</span><h2>YOUR SPEAKING UPGRADE</h2></div>
            <span className="report-score-label"><Award size={14} /> RESPONSE ANALYZED</span>
          </div>
          <div className="report-grid">
            <div className="scores-column">
              <ScoreMeter label="RELEVANCE / CV ALIGNMENT" score={report.relevance} tone="amber-score" />
              <ScoreMeter label="CLARITY / DELIVERY" score={report.clarity} tone="emerald-score" />
              <div className="quick-feedback">
                <span className="arena-field-label">QUICK FEEDBACK <small>ONE WIN / ONE NEXT STEP</small></span>
                <div className="feedback-point good-point"><Check size={13} /><p>{report.quickFeedback.good}</p></div>
                <div className="feedback-point improve-point"><Target size={13} /><p>{report.quickFeedback.improve}</p></div>
              </div>
            </div>
            <div className="native-upgrade">
              <div className="upgrade-heading"><div><span className="arena-kicker">SIMPLE B1 / B2 ENGLISH</span><h3>NATIVE UPGRADE</h3></div><span className="upgrade-badge"><Sparkles size={12} /> SPEAKABLE</span></div>
              <p>{report.nativeUpgrade}</p>
              <button className="shadow-button" onClick={speakUpgrade} disabled={!ttsSupported}><Play size={14} fill="currentColor" /> LISTEN &amp; SHADOW</button>
            </div>
          </div>
          <div className="report-footer">
            <span><span className="feed-dot" /> SESSION SCORE / {averageScore} AVG</span>
            <button className="next-question" onClick={nextQuestion}>
              {questionNumber >= QUESTION_LIMIT ? 'FINISH SESSION' : 'NEXT QUESTION'}
              {questionNumber >= QUESTION_LIMIT ? <Check size={14} /> : <ArrowRight size={15} />}
            </button>
          </div>
        </section>
      )}

      {sessionComplete && <p className="arena-bottom-note"><ShieldCheck size={13} /> Session summary recorded for this run. Launch a new simulation to reset the score.</p>}
    </section>
  );
}
