import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, ArrowRight, Award, BookOpen, Check, Code2, Eye, EyeOff,
  Headphones, Lightbulb, LoaderCircle, Mic, MicOff, Play, RotateCcw,
  ShieldCheck, Sparkles, Star, Target, Users, Volume2, X,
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
const TRAINING_MODES = [
  { id: 'guided', label: 'GUIDED / REVEAL MODE', detail: 'Answer script and pronunciation audio stay visible.' },
  { id: 'manual', label: 'MANUAL / BLIND MODE', detail: 'Answer naturally; reveal the script only if you get stuck.' },
];
const QUESTION_TOPICS = [
  'motivation', 'career goals', 'key strengths', 'teamwork', 'conflict resolution',
  'leadership', 'project ownership', 'technical trade-offs', 'problem solving',
  'system design', 'debugging', 'learning from feedback', 'handling failure',
  'stakeholder communication', 'prioritization',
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
  const topic = typeof data.topic === 'string' ? data.topic.trim() : '';
  const script = typeof data.script === 'string' ? data.script.trim() : '';
  const hook = typeof data.hook === 'string' ? data.hook.trim() : '';
  const meaning = typeof data.meaning === 'string' ? data.meaning.trim() : '';
  if (
    !question ||
    !QUESTION_TOPICS.some((candidate) => candidate.toLowerCase() === topic.toLowerCase()) ||
    !script || !hook || !meaning
  ) {
    throw new Error('The interviewer response is incomplete or used an unrecognized topic label. Try again.');
  }
  return { question, topic, script, hook, meaning };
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
  const [arenaStep, setArenaStep] = useState('setup');
  const [trainingMode, setTrainingMode] = useState('guided');
  const [persona, setPersona] = useState('hr');
  const [trainingLanguage, setTrainingLanguage] = useState('english');
  const [sessionActive, setSessionActive] = useState(false);
  const [sessionComplete, setSessionComplete] = useState(false);
  const [questionNumber, setQuestionNumber] = useState(0);
  const [question, setQuestion] = useState('');
  const [questionTopic, setQuestionTopic] = useState('');
  const [answerScript, setAnswerScript] = useState(null);
  const [showScript, setShowScript] = useState(false);
  const [answer, setAnswer] = useState('');
  const [report, setReport] = useState(null);
  const [scores, setScores] = useState([]);
  const [askedQuestions, setAskedQuestions] = useState([]);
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
    setQuestionTopic('');
    setAnswerScript(null);
    setShowScript(trainingMode === 'guided');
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
    const blockedTopics = [...previousQuestions];
    const makeMessages = () => [
      {
        role: 'system',
        content: `You are a realistic but supportive interviewer and speaking coach with the persona: ${personaLabel}. ${personaPrompt} ${languagePrompt}
Generate exactly one relevant interview question on a topic not already used. Choose the topic label exactly from this list: ${QUESTION_TOPICS.join(', ')}. Avoid these prior topics and questions: ${blockedTopics.map(({ topic, question: previousQuestion }) => `${topic}: ${previousQuestion}`).join(' | ') || 'None'}.
Use the candidate CV and job description below to make the question and answer script specific. Never invent candidate facts. The answer script must be concise, natural, easy-to-speak B1/B2 English and based only on the supplied profile. The hook is a short opening sentence from the script. The meaning is a faithful Indonesian translation.
Return only valid JSON with this shape: {"topic":"short canonical topic label","question":"one question","hook":"short opening sentence","script":"3 to 5 spoken sentences in B1/B2 English","meaning":"Indonesian translation"}.
Choose a clearly different topic from every topic already listed and use its exact canonical label from the list.`,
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
      for (let attempt = 0; attempt < 3; attempt += 1) {
        let output = '';
        for await (const chunk of streamChatCompletion(apiConfig, makeMessages(), { signal: controller.signal })) {
          output += chunk;
        }
        const next = validateQuestionResponse(parseStructuredResponse(output, 'Interviewer'));
        const normalizedTopic = next.topic.toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        const duplicate = blockedTopics.some((previous) => (
          previous.topic.toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() === normalizedTopic
        ));
        if (duplicate) {
          blockedTopics.push({ topic: next.topic, question: next.question });
          continue;
        }
        if (controllerRef.current !== controller) return;
        setQuestion(next.question);
        setQuestionTopic(next.topic);
        setAnswerScript({ hook: next.hook, script: next.script, meaning: next.meaning });
        setAskedQuestions((current) => [...current, { topic: next.topic, question: next.question }]);
        return;
      }
      throw new Error('The interviewer repeated a topic. Retry to generate a different question.');
    } catch (requestError) {
      if (requestError.name !== 'AbortError') setError(requestError.message);
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setIsLoadingQuestion(false);
      }
    }
  }, [apiConfig, trainingMode]);

  useEffect(() => { speakQuestionRef.current = speakQuestion; }, [speakQuestion]);

  useEffect(() => {
    if (question && sessionActive) speakQuestionRef.current(question);
  }, [question, sessionActive]);

  const launchSimulation = useCallback(() => {
    stopMic();
    window.speechSynthesis?.cancel();
    setAskedQuestions([]);
    setSessionActive(true);
    setSessionComplete(false);
    setArenaStep('interview');
    setQuestionNumber(1);
    setScores([]);
    setAnswer('');
    setReport(null);
    setError('');
    generateQuestion(1, persona, trainingLanguage, []);
  }, [generateQuestion, persona, stopMic, trainingLanguage]);

  const endSession = useCallback(() => {
    stopMic();
    controllerRef.current?.abort();
    controllerRef.current = null;
    window.speechSynthesis?.cancel();
    setIsLoadingQuestion(false);
    setIsEvaluating(false);
    setSessionActive(false);
    setArenaStep('setup');
    setQuestion('');
    setQuestionTopic('');
    setAnswer('');
    setAnswerScript(null);
    setReport(null);
    setError('');
  }, [stopMic]);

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
      setArenaStep('evaluation');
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
      setArenaStep('setup');
      return;
    }
    const nextNumber = questionNumber + 1;
    setQuestionNumber(nextNumber);
    setArenaStep('interview');
    generateQuestion(nextNumber, persona, trainingLanguage, askedQuestions);
  }, [askedQuestions, generateQuestion, persona, questionNumber, trainingLanguage]);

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

  const progressPips = Array.from({ length: QUESTION_LIMIT }, (_, index) => (
    <i key={index} className={index < scores.length ? 'complete' : index + 1 === questionNumber ? 'current' : ''} />
  ));
  const questionRateControl = (
    <div className="tts-rate-control" role="group" aria-label="Speech playback speed">
      <span>RATE</span>
      {[0.85, 1].map((rate) => (
        <button key={rate} className={speechRate === rate ? 'selected' : ''} onClick={() => setSpeechRate(rate)} aria-pressed={speechRate === rate}>
          {rate === 1 ? '1.0x' : '0.85x'}
        </button>
      ))}
    </div>
  );

  return (
    <section className={`arena-workspace arena-stage-${arenaStep} ${compact ? 'arena-compact' : ''}`} aria-label="Arena mock interview trainer">
      {arenaStep === 'setup' && (
        <div className="arena-stage arena-stage-setup" key="setup">
          {sessionComplete && (
            <div className="arena-complete panel" role="status">
              <div className="complete-icon"><Award size={20} /></div>
              <div><span className="arena-kicker">SIMULATION COMPLETE / 05 QUESTIONS</span><h2>TRAINING RUN LOGGED</h2><p>Average score across completed evaluations</p></div>
              <div className="complete-score">{averageScore}<small>/100</small></div>
            </div>
          )}
          <section className="arena-setup-card panel">
            <ArenaCorners />
            <div className="arena-stage-heading">
              <div className="arena-section-mark amber-mark"><ShieldCheck size={16} /></div>
              <div><span className="arena-kicker">03.A / PRE-FLIGHT SETUP</span><h2>CONFIGURE YOUR SESSION</h2></div>
              <span className="setup-question-count">{QUESTION_LIMIT} QUESTIONS</span>
            </div>

            <div className="arena-setup-content">
              <fieldset className="arena-choice-group">
                <legend className="arena-field-label">PILIH MODE LATIHAN <small>REVEAL OR BLIND</small></legend>
                <div className="mode-options">
                  {TRAINING_MODES.map(({ id, label, detail }) => {
                    const Icon = id === 'guided' ? Eye : EyeOff;
                    return (
                      <button key={id} type="button" className={`mode-option ${trainingMode === id ? 'selected' : ''}`} onClick={() => setTrainingMode(id)} aria-pressed={trainingMode === id}>
                        <Icon size={16} />
                        <span><b>{label}</b><small>{detail}</small></span>
                        <i />
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="arena-choice-group">
                <legend className="arena-field-label">PILIH PERSONA PEWAWANCARA <small>INTERVIEW STYLE</small></legend>
                <div className="persona-options">
                  {PERSONAS.map(({ id, label, icon: Icon, detail }) => (
                    <button key={id} type="button" className={`persona-option ${persona === id ? 'selected' : ''}`} onClick={() => setPersona(id)} aria-pressed={persona === id}>
                      <Icon size={15} /><span><b>{id === 'hr' ? 'HR RECRUITER' : id === 'technical' ? 'TECHNICAL LEAD' : 'BEHAVIORAL STAR'}</b><small>{detail}</small></span><i />
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="arena-choice-group">
                <legend className="arena-field-label">PILIH BAHASA <small>INTERVIEW &amp; COACHING</small></legend>
                <div className="language-options">
                  {LANGUAGES.map(({ id, label, note }) => (
                    <button key={id} type="button" className={`training-language ${trainingLanguage === id ? 'selected' : ''}`} onClick={() => setTrainingLanguage(id)} aria-pressed={trainingLanguage === id}>
                      <span>{id === 'english' ? 'ENGLISH SPEAKING COACH' : 'INDONESIA PROFESSIONAL'}</span><small>{note}</small>
                    </button>
                  ))}
                </div>
              </fieldset>

              <button className="launch-simulation" onClick={launchSimulation} disabled={isLoadingQuestion || isEvaluating}>
                {isLoadingQuestion ? <LoaderCircle size={17} className="spin" /> : <Play size={16} />}
                LAUNCH SIMULATION
                <ArrowRight size={15} />
              </button>
              <p className="setup-footnote"><ShieldCheck size={12} /> Questions and coaching are tailored to your locally saved candidate profile.</p>
            </div>
          </section>
        </div>
      )}

      {arenaStep === 'interview' && (
        <div className="arena-stage arena-stage-interview" key="interview">
          <header className="arena-session-header">
            <div className="session-badges">
              <span className={`session-mode-badge ${trainingMode}`}><span />{trainingMode === 'guided' ? 'GUIDED / REVEAL' : 'MANUAL / BLIND'}</span>
              <span className="session-persona-badge">{personaDetails.label}</span>
            </div>
            <div className="arena-session-progress" aria-label={`Question ${questionNumber} of ${QUESTION_LIMIT}`}>
              <b>Q-{String(questionNumber).padStart(2, '0')}</b>
              <div className="progress-pips">{progressPips}</div>
              <small>{scores.length}/{QUESTION_LIMIT} DONE</small>
            </div>
            <button className="end-session" onClick={endSession}><X size={13} /> END SESSION</button>
          </header>

          <div className="arena-interview-grid">
            <section className="arena-panel interviewer-console">
              <ArenaCorners />
              <div className="arena-panel-heading">
                <div className="arena-section-mark amber-mark"><Headphones size={16} /></div>
                <div><span className="arena-kicker">03.B / AI INTERVIEWER</span><h2>{personaDetails.label}</h2></div>
                <span className={`arena-live-status ${isLoadingQuestion ? 'working' : question ? 'ready' : ''}`}><i />{isLoadingQuestion ? 'THINKING' : question ? 'ON THE RECORD' : 'STANDBY'}</span>
              </div>
              <div className="interviewer-body">
                <div className="interviewer-avatar"><span className="avatar-ring"><Headphones size={21} /></span><i /><i /><i /></div>
                <div className="interviewer-copy">
                  <span className="arena-field-label">QUESTION {String(questionNumber).padStart(2, '0')} / {QUESTION_LIMIT}{questionTopic && <small className="question-topic">{questionTopic}</small>}</span>
                  {isLoadingQuestion ? (
                    <div className="question-loading"><LoaderCircle size={16} className="spin" /> Building a fresh question from your profile…</div>
                  ) : question ? (
                    <p className="interview-question">{question}</p>
                  ) : (
                    <p className="interviewer-idle-copy">Your question will appear here.</p>
                  )}
                  {error && !question && !isLoadingQuestion && (
                    <button className="retry-question" onClick={() => generateQuestion(questionNumber, persona, trainingLanguage, askedQuestions)}>
                      <RotateCcw size={12} /> RETRY QUESTION
                    </button>
                  )}
                </div>
              </div>
              <div className="interviewer-action-row">
                {questionRateControl}
                <button className="replay-voice" onClick={() => speakQuestion(question)} disabled={!question || !ttsSupported}><Volume2 size={14} /> REPLAY VOICE</button>
                {trainingMode === 'manual' && (
                  <button className={`sos-reveal ${showScript ? 'revealed' : ''}`} onClick={() => setShowScript((visible) => !visible)} disabled={!answerScript}>
                    <Lightbulb size={13} /> {showScript ? 'HIDE SCRIPT' : 'SOS REVEAL'}
                  </button>
                )}
              </div>
              <div className="speaker-status"><span className={speakerStatus.includes('PLAYING') ? 'feed-pulse' : 'feed-dot'} />{speakerStatus}{!ttsSupported && <span className="tts-fallback"> · TTS UNAVAILABLE</span>}</div>
            </section>

            {(trainingMode === 'guided' || showScript) && (
              <section className="arena-script-card" aria-label="Guided answer script">
                <div className="script-card-heading">
                  <div className="arena-section-mark emerald-mark"><BookOpen size={15} /></div>
                  <div><span className="arena-kicker">{trainingMode === 'guided' ? 'GUIDED / SHADOWING' : 'SOS / REVEALED'}</span><h2>ANSWER FIELD NOTES</h2></div>
                  <span className="script-level">B1 / B2</span>
                </div>
                {answerScript ? (
                  <div className="script-sections">
                    <div className="script-section hook-section"><span>[HOOK]</span><p>{answerScript.hook}</p></div>
                    <div className="script-section"><span>[SCRIPT]</span><p>{answerScript.script}</p></div>
                    <div className="script-section meaning-section"><span>[ARTI]</span><p>{answerScript.meaning}</p></div>
                    <button className="listen-script" onClick={() => speak(answerScript.script, 'english', speechRate, setSpeakerStatus)} disabled={!ttsSupported}>
                      <Volume2 size={14} /> LISTEN SCRIPT
                    </button>
                  </div>
                ) : (
                  <div className="script-loading"><LoaderCircle size={15} className="spin" /> Preparing a CV-based answer script…</div>
                )}
              </section>
            )}
          </div>

          {error && <div className="arena-error" role="alert"><AlertTriangle size={14} /><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss error"><X size={14} /></button></div>}

          <section className="arena-panel candidate-console">
            <ArenaCorners />
            <div className="arena-panel-heading">
              <div className="arena-section-mark emerald-mark"><Mic size={16} /></div>
              <div><span className="arena-kicker">03.C / CANDIDATE MIC CONSOLE</span><h2>YOUR ANSWER</h2></div>
              <span className={`arena-live-status ${micActive ? 'ready' : ''}`}><i />{micActive ? 'RECORDING' : 'MIC STANDBY'}</span>
            </div>
            <div className="candidate-entry">
              <div className="candidate-mic-zone">
                <button className={`candidate-mic-button ${micActive ? 'recording' : ''}`} onClick={toggleMic} disabled={!micSupported || !question || isEvaluating}>
                  {micActive ? <MicOff size={20} /> : <Mic size={20} />}
                  <span>{micActive ? 'STOP' : 'CLICK TO SPEAK'}</span>
                  <small>{micActive ? 'CLICK TO FINISH RECORDING' : 'SPEECH RECOGNITION'}</small>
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
                <textarea id="candidate-answer" value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="Speak, then edit or type your answer here…" disabled={isEvaluating || !question} />
                <div className="transcript-meta"><span><span className={micActive ? 'feed-pulse' : 'feed-dot'} />{micActive ? 'TRANSCRIBING IN REAL TIME' : 'TRANSCRIPT READY'}</span><span>{answer.trim().split(/\s+/).filter(Boolean).length} WORDS</span></div>
              </div>
            </div>
            {!micSupported && <p className="arena-support-note"><Lightbulb size={13} /> Speech recognition is unavailable. Type or paste your answer above.</p>}
            {micError && <p className="arena-inline-error"><AlertTriangle size={13} />{micError}</p>}
            <div className="candidate-submit-row">
              <span>English and Indonesian answers are both welcome.</span>
              <button className="submit-answer" onClick={submitAnswer} disabled={!question || !answer.trim() || isEvaluating}>
                {isEvaluating ? <LoaderCircle size={15} className="spin" /> : <ArrowRight size={15} />}
                {isEvaluating ? 'ANALYZING ANSWER' : 'SUBMIT ANSWER'}
              </button>
            </div>
          </section>
        </div>
      )}

      {arenaStep === 'evaluation' && report && (
        <div className="arena-stage arena-stage-evaluation" key="evaluation">
          <header className="arena-session-header evaluation-session-header">
            <div className="session-badges">
              <span className="session-mode-badge evaluation"><Check size={12} /> COACHING REPORT</span>
              <span className="session-persona-badge">Q-{String(questionNumber).padStart(2, '0')} / {personaDetails.label}</span>
            </div>
            <div className="arena-session-progress">
              <b>{scores.length}/{QUESTION_LIMIT}</b><div className="progress-pips">{progressPips}</div><small>ANSWERS SCORED</small>
            </div>
            <button className="end-session" onClick={endSession}><X size={13} /> END SESSION</button>
          </header>

          <section className="arena-report panel">
            <ArenaCorners />
            <div className="report-heading">
              <div className="arena-section-mark emerald-mark"><Target size={16} /></div>
              <div><span className="arena-kicker">03.D / INSTANT COACHING REPORT</span><h2>YOUR SPEAKING UPGRADE</h2></div>
              <span className="report-score-label"><Award size={14} /> RESPONSE ANALYZED</span>
            </div>
            <div className="evaluation-score-badges">
              <ScoreMeter label="RELEVANCE" score={report.relevance} tone="amber-score" />
              <ScoreMeter label="CLARITY" score={report.clarity} tone="emerald-score" />
            </div>
            <div className="answer-comparison">
              <article className="candidate-answer-card">
                <span className="arena-kicker">YOUR ANSWER / AS SPOKEN</span>
                <p>{answer}</p>
              </article>
              <article className="native-upgrade">
                <div className="upgrade-heading"><div><span className="arena-kicker">SIMPLE B1 / B2 ENGLISH</span><h3>NATIVE UPGRADE</h3></div><span className="upgrade-badge"><Sparkles size={12} /> SPEAKABLE</span></div>
                <p>{report.nativeUpgrade}</p>
                <button className="shadow-button" onClick={speakUpgrade} disabled={!ttsSupported}><Play size={14} fill="currentColor" /> LISTEN &amp; SHADOW</button>
              </article>
            </div>
            <div className="evaluation-feedback">
              <span className="arena-field-label">COACHING NOTES <small>TWO QUICK TAKEAWAYS</small></span>
              <div className="feedback-point good-point"><Check size={14} /><p>{report.quickFeedback.good}</p></div>
              <div className="feedback-point improve-point"><Target size={14} /><p>{report.quickFeedback.improve}</p></div>
            </div>
            <div className="report-footer">
              <span><span className="feed-dot" /> SESSION SCORE / {averageScore} AVG</span>
              <button className="next-question" onClick={nextQuestion}>
                {questionNumber >= QUESTION_LIMIT ? 'FINISH SESSION' : 'NEXT QUESTION'}
                {questionNumber >= QUESTION_LIMIT ? <Check size={14} /> : <ArrowRight size={15} />}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
