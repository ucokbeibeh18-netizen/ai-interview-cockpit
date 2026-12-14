import { useMemo, useState } from 'react';
import {
  Activity, AlertTriangle, ArrowUpRight, AudioLines, Check, ChevronDown,
  CircleHelp, Command, Cpu, Database, Eye, EyeOff, FileText, Fingerprint,
  Gauge, Headphones, LoaderCircle, LockKeyhole, Radio, Save, ShieldCheck,
  Signal, Sparkles, Terminal, Upload, Wifi, WifiOff, X,
} from 'lucide-react';
import {
  DEFAULT_API_CONFIG, getApiConfig, pingAgentRouter, saveApiConfig,
} from './services/aiService.js';
import LiveHud from './components/LiveHud.jsx';
import ArenaTrainer from './components/ArenaTrainer.jsx';

const MEMORY_KEY = 'knowledgeBase';
const EMPTY_MEMORY = {
  candidateName: '',
  targetRole: '',
  cvContent: '',
  jdContent: '',
  customNotes: '',
};

const SAMPLE_MEMORY = {
  candidateName: 'Alex Morgan',
  targetRole: 'Senior Full-Stack Engineer',
  cvContent: `Senior software engineer with 7+ years building scalable web products.\n\nEXPERIENCE\n• Staff Engineer at Northstar Labs (2021–present): Led migration to a modular React + TypeScript platform used by 180k monthly users. Cut page load time by 42% and improved release cadence from biweekly to daily.\n• Software Engineer at Brightworks (2018–2021): Built Node.js APIs and event-driven services on AWS. Introduced observability standards and mentored 3 junior engineers.\n\nTECH STACK\nReact, TypeScript, Node.js, PostgreSQL, Redis, AWS, Docker, GraphQL\n\nEDUCATION\nBSc Computer Science — University of Washington`,
  jdContent: `We are looking for a Senior Full-Stack Engineer to shape reliable, user-centered products from concept to launch.\n\nWHAT YOU'LL DO\n• Own features across our React/TypeScript frontend and Node.js services.\n• Design maintainable APIs and data models with product and design partners.\n• Raise the bar on performance, reliability, and engineering practices.\n• Mentor teammates and communicate trade-offs clearly.\n\nREQUIREMENTS\n5+ years of professional experience, strong TypeScript/JavaScript fundamentals, experience with cloud-native systems, and a collaborative, pragmatic approach.`,
  customNotes: `Salary target: $165k–$185k base, flexible for total compensation.\nReason for move: Looking for a smaller product team with more end-to-end ownership.\nInterview reminders: Use STAR format. Lead with the impact; quantify trade-offs. Ask about team roadmap and on-call expectations.`,
};

const MEMORY_TABS = [
  { id: 'cvContent', label: 'CV & EXPERIENCE', icon: FileText, number: '01' },
  { id: 'jdContent', label: 'JOB DESCRIPTION', icon: Database, number: '02' },
  { id: 'customNotes', label: 'CHEAT-NOTES', icon: Fingerprint, number: '03' },
];

const MODULES = [
  { id: 'vault', number: '01', label: 'KNOWLEDGE VAULT', icon: Database },
  { id: 'live', number: '02', label: 'LIVE HUD', icon: AudioLines },
  { id: 'arena', number: '03', label: 'ARENA TRAINER', icon: Headphones },
];

function loadMemory() {
  try {
    return { ...EMPTY_MEMORY, ...JSON.parse(localStorage.getItem(MEMORY_KEY) || '{}') };
  } catch {
    return { ...EMPTY_MEMORY };
  }
}

function TechCorners() {
  return <span aria-hidden="true" className="tech-corners"><i /><i /><i /><i /></span>;
}

function App() {
  const [apiConfig, setApiConfig] = useState(() => ({ ...DEFAULT_API_CONFIG, ...getApiConfig() }));
  const [memory, setMemory] = useState(loadMemory);
  const [activeMemoryTab, setActiveMemoryTab] = useState('cvContent');
  const [activeModule, setActiveModule] = useState('vault');
  const [targetLanguage, setTargetLanguage] = useState('AUTO [ID/EN]');
  const [compact, setCompact] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [connection, setConnection] = useState({ status: 'idle', message: '', latency: null });
  const [notice, setNotice] = useState('');
  const [savedAt, setSavedAt] = useState('');

  const charCount = useMemo(
    () => Object.values(memory).reduce((total, value) => total + value.length, 0),
    [memory],
  );
  const isOnline = connection.status === 'online';
  const moduleHeading = activeModule === 'vault'
    ? { index: '01', title: <>KNOWLEDGE <span>VAULT</span></>, subtitle: 'Configure your neural link. Load the context that makes every answer yours.' }
    : activeModule === 'live'
      ? { index: '02', title: <>LIVE <span>HUD</span></>, subtitle: 'Listen, capture the question, and get a clear answer you can say with confidence.' }
      : { index: '03', title: <>ARENA <span>TRAINER</span></>, subtitle: 'Build your speaking confidence with realistic interview practice.' };

  function updateApiConfig(field, value) {
    const next = { ...apiConfig, [field]: value };
    setApiConfig(next);
    saveApiConfig(next);
    if (connection.status !== 'idle') setConnection({ status: 'idle', message: '', latency: null });
  }

  function updateMemory(field, value) {
    setMemory((current) => ({ ...current, [field]: value }));
  }

  async function handlePing() {
    setConnection({ status: 'checking', message: '', latency: null });
    try {
      const latency = await pingAgentRouter(apiConfig);
      setConnection({ status: 'online', message: 'NEURAL LINK ESTABLISHED', latency });
    } catch (error) {
      setConnection({ status: 'offline', message: error.message, latency: null });
    }
  }

  function handleSaveMemory() {
    localStorage.setItem(MEMORY_KEY, JSON.stringify(memory));
    const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(new Date());
    setSavedAt(time);
    setNotice('MEMORY MATRIX SAVED');
    window.setTimeout(() => setNotice(''), 2800);
  }

  function injectSample() {
    setMemory({ ...SAMPLE_MEMORY });
    setActiveMemoryTab('cvContent');
    setNotice('SAMPLE PROFILE INJECTED');
    window.setTimeout(() => setNotice(''), 2800);
  }

  const activeTab = MEMORY_TABS.find((tab) => tab.id === activeMemoryTab);

  return (
    <main className={compact ? 'app-shell compact-mode min-h-screen' : 'app-shell min-h-screen'}>
      <header className="telemetry-bar">
        <a className="brand" href="#" aria-label="VOX Cockpit home">
          <span className="brand-mark"><AudioLines size={17} strokeWidth={2.2} /></span>
          <span>VOX <b>//</b> COCKPIT</span>
          <span className="build-tag">BUILD 01.0</span>
        </a>
        <div className={`link-status ${connection.status === 'idle' ? 'offline' : connection.status}`}>
          <span className="status-pulse" />
          {connection.status === 'checking' ? 'LINKING' : isOnline ? 'ONLINE' : 'OFFLINE'}
        </div>
        <div className="telemetry-right">
          <div className="language-select">
            <Signal size={13} />
            <select aria-label="Target language" value={targetLanguage} onChange={(event) => setTargetLanguage(event.target.value)}>
              <option>AUTO [ID/EN]</option>
              <option>ENGLISH B1/B2</option>
              <option>INDONESIA</option>
            </select>
            <ChevronDown size={12} className="select-chevron" />
          </div>
          <span className="top-divider" />
          <button className={`compact-toggle ${compact ? 'enabled' : ''}`} onClick={() => setCompact((value) => !value)}>
            <span className="toggle-track"><span /></span>
            COMPACT MODE
          </button>
        </div>
      </header>

      <div className="workspace">
        <section className={`page-heading ${activeModule === 'live' ? 'live-page-heading' : activeModule === 'arena' ? 'arena-page-heading' : ''}`}>
          <div>
            <div className="eyebrow"><span className="eyebrow-index">SYSTEM / {moduleHeading.index}</span><span className="eyebrow-line" /> INTERVIEW INTELLIGENCE</div>
            <h1>{moduleHeading.title}</h1>
            <p className="page-subtitle">{moduleHeading.subtitle}</p>
          </div>
          <div className="session-card">
            <span className="session-icon"><ShieldCheck size={17} /></span>
            <div><small>SESSION INTEGRITY</small><strong>LOCAL-FIRST <span>●</span></strong></div>
            <span className="session-id">VX-01</span>
          </div>
        </section>

        {activeModule === 'vault' ? (
          <section className="bento-grid" aria-label="Knowledge Vault setup">
            <aside className="panel neural-panel">
              <TechCorners />
              <div className="panel-heading">
                <div className="panel-title-icon amber-icon"><Radio size={17} /></div>
                <div><span className="panel-kicker">01.A / CONNECTIVITY</span><h2>NEURAL LINK</h2></div>
                <span className="panel-heading-state"><span className="tiny-dot" /> SECURE</span>
              </div>

              <div className="api-form">
                <label className="field-label" htmlFor="base-url">BASE URL <span>ENDPOINT</span></label>
                <div className="input-wrap">
                  <span className="input-prefix"><Terminal size={14} /></span>
                  <input id="base-url" value={apiConfig.baseUrl} onChange={(event) => updateApiConfig('baseUrl', event.target.value)} placeholder="https://agentrouter.org/v1" spellCheck="false" />
                </div>

                <label className="field-label" htmlFor="api-key">API KEY <span>ENCRYPTED AT REST</span></label>
                <div className="input-wrap">
                  <span className="input-prefix"><LockKeyhole size={14} /></span>
                  <input id="api-key" type={showKey ? 'text' : 'password'} value={apiConfig.apiKey} onChange={(event) => updateApiConfig('apiKey', event.target.value)} placeholder="Paste your AgentRouter key" autoComplete="off" />
                  <button type="button" className="input-action" onClick={() => setShowKey((value) => !value)} aria-label={showKey ? 'Hide API key' : 'Show API key'}>{showKey ? <EyeOff size={15} /> : <Eye size={15} />}</button>
                </div>

                <label className="field-label" htmlFor="model-name">MODEL ID <span>ACTIVE ENGINE</span></label>
                <div className="input-wrap">
                  <span className="input-prefix"><Cpu size={14} /></span>
                  <input id="model-name" value={apiConfig.model} onChange={(event) => updateApiConfig('model', event.target.value)} placeholder="deepseek-v4.1-flash" spellCheck="false" />
                  <span className="model-badge">LLM</span>
                </div>

                <label className="field-label" htmlFor="cors-proxy">CORS PROXY <span>OPTIONAL</span></label>
                <div className="input-wrap">
                  <span className="input-prefix"><Upload size={14} /></span>
                  <input id="cors-proxy" value={apiConfig.corsProxy} onChange={(event) => updateApiConfig('corsProxy', event.target.value)} placeholder="https://proxy/?url=" spellCheck="false" />
                </div>
                <p className="field-hint"><CircleHelp size={12} /> Supports a proxy prefix or a URL containing <code>{'{url}'}</code>.</p>
              </div>

              <button className="ping-button" onClick={handlePing} disabled={connection.status === 'checking'}>
                {connection.status === 'checking' ? <LoaderCircle size={16} className="spin" /> : <Activity size={16} />}
                {connection.status === 'checking' ? 'PINGING NEURAL LINK' : 'PING NEURAL LINK'}
                <ArrowUpRight size={15} className="button-arrow" />
              </button>

              <div className={`connection-result ${connection.status}`}>
                <div className="result-icon">
                  {connection.status === 'online' ? <Check size={15} /> : connection.status === 'offline' ? <AlertTriangle size={15} /> : connection.status === 'checking' ? <LoaderCircle size={15} className="spin" /> : <WifiOff size={15} />}
                </div>
                <div className="result-copy">
                  <strong>{connection.status === 'online' ? connection.message : connection.status === 'offline' ? 'LINK FAILURE' : connection.status === 'checking' ? 'HANDSHAKE IN PROGRESS' : 'AWAITING HANDSHAKE'}</strong>
                  <span>{connection.message && connection.status === 'offline' ? connection.message : 'OpenAI-compatible /chat/completions'}</span>
                </div>
                {connection.status === 'online' && <span className="latency">{connection.latency} <small>ms</small></span>}
              </div>

              <div className="panel-footnote"><Wifi size={13} /><span>Credentials stay in this browser. Never committed.</span><span className="footnote-code">TLS / READY</span></div>
            </aside>

            <section className="panel memory-panel">
              <TechCorners />
              <div className="panel-heading memory-heading">
                <div className="panel-title-icon emerald-icon"><Fingerprint size={17} /></div>
                <div><span className="panel-kicker">01.B / CONTEXT INGESTION</span><h2>CANDIDATE MEMORY MATRIX</h2></div>
                <div className="memory-counter"><span>{String(charCount).padStart(4, '0')}</span><small>CHARS</small></div>
              </div>

              <div className="identity-row">
                <div className="identity-field">
                  <label className="field-label" htmlFor="candidate-name">CANDIDATE NAME <span>IDENTITY</span></label>
                  <div className="input-wrap"><span className="input-prefix"><Fingerprint size={14} /></span><input id="candidate-name" value={memory.candidateName} onChange={(event) => updateMemory('candidateName', event.target.value)} placeholder="Your full name" /></div>
                </div>
                <div className="identity-field">
                  <label className="field-label" htmlFor="target-role">TARGET POSITION <span>MISSION OBJECTIVE</span></label>
                  <div className="input-wrap"><span className="input-prefix"><Command size={14} /></span><input id="target-role" value={memory.targetRole} onChange={(event) => updateMemory('targetRole', event.target.value)} placeholder="e.g. Senior Product Designer" /></div>
                </div>
              </div>

              <div className="memory-tabs" role="tablist" aria-label="Memory editor sections">
                {MEMORY_TABS.map(({ id, label, icon: Icon, number }) => (
                  <button key={id} role="tab" aria-selected={activeMemoryTab === id} className={activeMemoryTab === id ? 'memory-tab active' : 'memory-tab'} onClick={() => setActiveMemoryTab(id)}>
                    <Icon size={14} /><span>{label}</span><small>{number}</small>
                  </button>
                ))}
              </div>

              <div className="editor-container">
                <div className="editor-toolbar">
                  <div className="editor-file"><span className="file-indicator" />{activeTab.label}<span className="editor-unsaved">LIVE EDIT</span></div>
                  <span className="editor-format">PLAIN TEXT <ChevronDown size={12} /></span>
                </div>
                <textarea
                  aria-label={activeTab.label}
                  value={memory[activeMemoryTab]}
                  onChange={(event) => updateMemory(activeMemoryTab, event.target.value)}
                  placeholder={activeMemoryTab === 'cvContent' ? 'Paste your CV, work history, achievements, and technical strengths…' : activeMemoryTab === 'jdContent' ? 'Paste the role description, requirements, and team details…' : 'Private reminders: salary expectations, motivation, questions to ask…'}
                  spellCheck="false"
                />
                <div className="editor-footer"><span><span className="cursor-dot" /> MEMORY BUFFER OPEN</span><span>{memory[activeMemoryTab].length} CHARACTERS</span></div>
              </div>

              <div className="memory-actions">
                <div className="action-group">
                  <button className="secondary-button" onClick={injectSample}><Sparkles size={15} /> INJECT SAMPLE PROFILE</button>
                  <span className="sample-note">ENGINEER / DEVELOPER</span>
                </div>
                <div className="save-group">
                  {savedAt && <span className="saved-at"><Check size={13} /> SAVED {savedAt}</span>}
                  <button className="save-button" onClick={handleSaveMemory}><Save size={15} /> SAVE MEMORY</button>
                </div>
              </div>
              <div className="memory-footnote"><ShieldCheck size={13} /><span>Your profile is stored locally on this device only.</span><span className="memory-footnote-right"><Gauge size={13} /> CONTEXT BUFFER / 64K</span></div>
            </section>
          </section>
        ) : activeModule === 'live' ? (
          <LiveHud apiConfig={apiConfig} targetLanguage={targetLanguage} compact={compact} />
        ) : activeModule === 'arena' ? (
          <ArenaTrainer apiConfig={apiConfig} compact={compact} />
        ) : (
          <section className="module-placeholder panel">
            <TechCorners />
            <div className="placeholder-radar"><span /><span /><span /><AudioLines size={32} /></div>
            <span className="panel-kicker">SYSTEM / {activeModule === 'live' ? '02' : '03'} — MODULE STANDBY</span>
            <h2>{activeModule === 'live' ? 'LIVE AUDIO & TELEPROMPTER' : 'VOICE SIMULATION COACH'}</h2>
            <p>{activeModule === 'live' ? 'MODULE 02: LIVE AUDIO & TELEPROMPTER — READY FOR STAGE 2' : 'MODULE 03: VOICE SIMULATION COACH — READY FOR STAGE 3'}</p>
            <div className="placeholder-status"><span className="status-pulse" /> STANDBY / AWAITING DEPLOYMENT</div>
          </section>
        )}
      </div>

      <footer className="system-footer">
        <span><span className="footer-live-dot" /> VOX SYSTEMS <span className="footer-separator">/</span> INTERVIEW COPILOT</span>
        <span>LOCAL SESSION <span className="footer-separator">·</span> {new Date().toISOString().slice(0, 10)}</span>
        <span className="footer-right"><Sparkles size={12} /> DESIGNED FOR THE MOMENT THAT MATTERS</span>
      </footer>

      <nav className="command-dock" aria-label="Main modules">
        {MODULES.map(({ id, number, label, icon: Icon }) => (
          <button key={id} className={activeModule === id ? 'dock-item active' : 'dock-item'} onClick={() => setActiveModule(id)} aria-current={activeModule === id ? 'page' : undefined}>
            <span className="dock-icon"><Icon size={16} /></span>
            <span className="dock-label"><small>{number} //</small>{label}</span>
            {activeModule === id && <span className="dock-active-indicator" />}
          </button>
        ))}
        <span className="dock-end"><span className="dock-end-dot" /> SYS<br />READY</span>
      </nav>

      {notice && <div className="toast" role="status"><Check size={15} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss notification"><X size={14} /></button></div>}
    </main>
  );
}

export default App;
