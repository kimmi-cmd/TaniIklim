import { FormEvent, useEffect, useRef, useState } from "react";

type IconProps = { className?: string };
const officialSources = {
  weather: { name: "MetMalaysia", url: "https://www.met.gov.my/" },
  farming: {
    name: "FAO CSA",
    url: "https://www.fao.org/climate-smart-agriculture-sourcebook/en/",
  },
};
type Citation = { sources: (keyof typeof officialSources)[]; reason: string };
type Reply = { text: string; citation: Citation; voiceDuration?: number };
type Message = {
  id: number;
} & ({ role: "user"; text: string } | ({ role: "bot"; warning?: boolean } & Reply));

type View = "chat" | "actions" | "forecast";
type ForecastDay = {
  day: string;
  date: string;
  weather: string;
  chance: number;
  high: number;
  low: number;
  advice: string;
};

const botReplies: (Reply & { prompt?: string; keywords: RegExp })[] = [
  {
    prompt: "Sesuai membaja hari ini?",
    keywords: /\b(?:\w*baja\w*|npk)\b/i,
    text: "Untuk senario hujan lebat ini, elok tangguh tabur baja NPK. Selepas hujan reda, periksa tanah dan sambung membaja hanya apabila tiada air bertakung.",
    voiceDuration: 17,
    citation: {
      sources: ["farming", "weather"],
      reason: "Menangguhkan pembajaan mengurangkan risiko nutrien dihanyutkan oleh air larian.",
    },
  },
  {
    prompt: "Perlu bersihkan parit?",
    keywords: /\b(?:parit|saliran|bertakung)\b/i,
    text: "Ya, jika cuaca masih selamat, buang daun dan sampah yang menyumbat parit. Jangan masuk ke dalam parit ketika hujan lebat atau air mengalir deras.",
    voiceDuration: 15,
    citation: {
      sources: ["farming", "weather"],
      reason: "Saliran yang lancar membantu mengurangkan air bertakung di batas tanaman.",
    },
  },
  {
    prompt: "Lindungi anak benih?",
    keywords: /anak benih|anak pokok|lindungi|sungkupan/i,
    text: "Jika cuaca masih selamat, letakkan dulang anak benih di tempat berbumbung dan berpengudaraan baik. Pastikan lubang saliran tidak tersumbat.",
    voiceDuration: 16,
    citation: {
      sources: ["farming"],
      reason: "Tempat berbumbung mengurangkan hentaman hujan dan saliran yang baik mengelakkan akar terendam.",
    },
  },
  {
    keywords: /perosak|racun|serangga/i,
    text: "Periksa bahagian bawah daun untuk mengesan perosak. Kenal pasti perosak sebelum memilih rawatan dan ikut arahan pada label jika perlu menggunakan racun.",
    voiceDuration: 19,
    citation: {
      sources: ["farming"],
      reason: "Mengenal pasti perosak dahulu membantu memilih rawatan yang sesuai dan mengelakkan semburan yang tidak perlu.",
    },
  },
  {
    keywords: /siram|pengairan/i,
    text: "Dalam senario ini, tangguhkan siraman petang. Periksa kelembapan tanah selepas hujan dan siram hanya jika tanaman memerlukannya.",
    voiceDuration: 13,
    citation: {
      sources: ["farming"],
      reason: "Memeriksa kelembapan tanah dahulu membantu mengelakkan siraman berlebihan.",
    },
  },
  {
    prompt: "Semak hujan hari ini?",
    keywords: /hujan|cuaca|ribut|ramalan/i,
    text: "Dalam senario demo Kuala Selangor, risiko hujan ialah 85% dan hujan lebat dijangka selepas 3:00 PTG. Semak amaran rasmi sebelum merancang kerja luar.",
    voiceDuration: 14,
    citation: {
      sources: ["weather"],
      reason: "Amaran rasmi membantu memilih masa yang lebih selamat untuk bekerja di luar.",
    },
  },
];

const fallbackReply: Reply = {
  text: "Soalan ini di luar topik demo. Cuba tanya tentang hujan, baja, saliran atau cara melindungi anak benih.",
  voiceDuration: 12,
  citation: {
    sources: ["weather", "farming"],
    reason: "Untuk topik di luar demo, semak amaran atau panduan rasmi sebelum membuat keputusan kerja kebun.",
  },
};

const exampleQuestion =
  "Contoh: Saya tanam sawi di Kuala Selangor, sesuai tak tabur baja NPK pagi ni?";
const loadingSteps = {
  weather: "Menyemak amaran cuaca MetMalaysia...",
  guidance: "Merujuk garis panduan KPKM & FAO...",
};

const forecast: ForecastDay[] = [
  {
    weather: "Hujan lebat",
    chance: 85,
    high: 30,
    low: 24,
    advice: "Tangguh baja dan semburan. Bersihkan parit sebelum tengah hari.",
  },
  {
    weather: "Ribut petang",
    chance: 75,
    high: 31,
    low: 24,
    advice: "Buat kerja luar pada waktu pagi. Ikat tanaman muda dengan kemas.",
  },
  {
    weather: "Hujan ringan",
    chance: 55,
    high: 32,
    low: 25,
    advice: "Sesuai untuk merumput pada pagi. Elakkan semburan selepas 2 petang.",
  },
  {
    weather: "Berawan",
    chance: 35,
    high: 33,
    low: 25,
    advice: "Hari terbaik untuk menabur baja selepas tanah tidak lagi bertakung.",
  },
  {
    weather: "Cerah berkala",
    chance: 25,
    high: 33,
    low: 25,
    advice: "Siram awal pagi dan periksa tanda perosak pada daun.",
  },
].map((day, index) => {
  const date = new Date(Date.now() + index * 86_400_000);
  const timeZone = "Asia/Kuala_Lumpur";
  return {
    ...day,
    day: ["Hari Ini", "Esok"][index] ?? date.toLocaleDateString("ms-MY", { weekday: "long", timeZone }),
    date: date.toLocaleDateString("ms-MY", { weekday: "short", day: "numeric", month: "short", timeZone }),
  };
});

const farmTasks = [
  { id: "fertilizer", label: "Tangguh tabur baja", note: "Periksa tanah selepas hujan reda" },
  { id: "drain", label: "Bersihkan parit saliran", note: "Siapkan sebelum 12:00 tengah hari" },
  { id: "beds", label: "Tutup batas tanaman", note: "Guna plastik atau sungkupan kering" },
  { id: "tools", label: "Alih peralatan ke tempat tinggi", note: "Simpan baja di tempat kering" },
];

function LeafIcon({ className = "size-6" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M19.8 4.2C12.9 4.4 7.7 6.5 5.4 10.3c-1.5 2.5-.9 5.4 1.2 7 2.1 1.5 5 1.1 6.7-.9 2.5-3 2.2-7.2 6.5-12.2Z"
        fill="currentColor"
      />
      <path
        d="M4 20c2.2-4.6 5.7-7.7 10.4-9.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PlayIcon({ className = "size-6" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.8c0-1 1.1-1.5 1.9-.9l8.3 6.2c.6.4.6 1.3 0 1.8l-8.3 6.2c-.8.6-1.9 0-1.9-.9V5.8Z" />
    </svg>
  );
}

function PauseIcon({ className = "size-6" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="7" y="5" width="3.5" height="14" rx="1" />
      <rect x="13.5" y="5" width="3.5" height="14" rx="1" />
    </svg>
  );
}

function MicIcon({ className = "size-6" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="8.5" y="3" width="7" height="12" rx="3.5" fill="currentColor" />
      <path
        d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function RainIcon({ className = "size-6" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path
        d="M9.5 22.5h13.2a6.3 6.3 0 0 0 .8-12.5A8.5 8.5 0 0 0 7.3 12.6a5 5 0 0 0 2.2 9.9Z"
        fill="currentColor"
      />
      <path
        d="m11 25-1 3m7-3-1 3m7-3-1 3"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function DropletIcon({ className = "size-6" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 3s6 6.3 6 11a6 6 0 1 1-12 0c0-4.7 6-11 6-11Z" fill="currentColor" />
    </svg>
  );
}

function RefreshIcon({ className = "size-6" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M19 8a8 8 0 1 0 .5 7M19 4v4h-4"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SendIcon({ className = "size-6" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="m4 4 17 8-17 8 3-8-3-8Z" fill="currentColor" />
      <path d="M7 12h9" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function CloseIcon({ className = "size-6" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="m6 6 12 12M18 6 6 18"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function NavIcon({ type }: { type: View }) {
  if (type === "actions") {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="5" y="4" width="14" height="16" rx="2.5" stroke="currentColor" strokeWidth="2" />
        <path
          d="m8 9 1.5 1.5L12 8m-4 7 1.5 1.5L12 14m2-5h2m-2 6h2"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (type === "forecast") {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M7 4v3m10-3v3M4.5 10h15"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <rect x="4.5" y="6" width="15" height="14" rx="3" stroke="currentColor" strokeWidth="2" />
        <path
          d="M8 14h3m2 0h3m-8 3h3"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 5.5h14v10H10l-5 4v-14Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M8 9h8m-8 3h5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function formatTime(seconds: number) {
  return `0:${Math.floor(seconds).toString().padStart(2, "0")}`;
}

function VoiceNote({ duration, light = false }: { duration: number; light?: boolean }) {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setProgress((current) => {
        const next = current + 0.1;
        if (next >= duration) {
          setPlaying(false);
          return 0;
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [duration, playing]);

  return (
    <div className={`voice-note ${light ? "voice-note-light" : ""}`}>
      <button
        type="button"
        onClick={() => setPlaying((value) => !value)}
        aria-label={playing ? "Jeda nota suara" : "Mainkan nota suara"}
        className="voice-play"
      >
        {playing ? (
          <PauseIcon className="size-5" />
        ) : (
          <PlayIcon className="size-5 translate-x-px" />
        )}
      </button>
      <div className="voice-progress-wrap">
        <input
          className="voice-progress"
          type="range"
          min="0"
          max={duration}
          step="0.1"
          value={progress}
          onChange={(event) => setProgress(Number(event.target.value))}
          aria-label="Kedudukan nota suara"
          style={{ "--progress": `${(progress / duration) * 100}%` } as React.CSSProperties}
        />
        <div className="voice-meta">
          <span>{playing ? "Sedang dimainkan" : progress > 0 ? "Dijeda" : "Nota suara"}</span>
          <span className="tabular-nums">{formatTime(progress || duration)}</span>
        </div>
      </div>
    </div>
  );
}

function SourceFooter({ citation }: { citation: Citation }) {
  return (
    <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm leading-snug text-emerald-950">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2 py-1 text-xs font-extrabold text-emerald-900">
        <LeafIcon className="size-3.5" />
        Rujukan Rasmi (RAG)
      </span>
      <p className="mt-2">{citation.reason}</p>
      <div className="flex flex-wrap items-center gap-x-3 font-extrabold text-emerald-800">
        <span>Sumber:</span>
        {citation.sources.map((source) => (
          <a
            key={source}
            href={officialSources[source].url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center underline underline-offset-2 focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
          >
            {officialSources[source].name}
          </a>
        ))}
      </div>
    </div>
  );
}

function TypingIndicator({ step }: { step: keyof typeof loadingSteps | null }) {
  return (
    <div role="status" aria-live="polite" aria-atomic="true">
      {step && (
        <div className="message-row">
          <div className="typing-bubble">
            <div className="typing-avatar shrink-0">
              <LeafIcon className="size-4" />
            </div>
            <div>
              <span className="text-xs font-extrabold text-emerald-800">Simulasi semakan</span>
              <p>{loadingSteps[step]}</p>
              <div className="typing-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const initialMessages: Message[] = [
  {
    id: 1,
    role: "bot",
    warning: true,
    voiceDuration: 16,
    text: "Dalam contoh cuaca Kuala Selangor ini, hujan lebat dijangka petang ini. Tangguh tabur baja dan bersihkan parit saliran jika cuaca masih selamat.",
    citation: {
      sources: ["weather", "farming"],
      reason: "Menangguhkan pembajaan mengurangkan risiko baja dihanyutkan, manakala parit yang bersih mengurangkan air bertakung.",
    },
  },
  {
    id: 2,
    role: "bot",
    text: "Hai, Pak Cik Rahman! Cuba tanya tentang cuaca atau kerja kebun. Balasan demo ini menggunakan maklumat contoh, bukan semakan langsung.",
    citation: {
      sources: ["weather"],
      reason: "Semak MetMalaysia sebelum keluar berkebun kerana cuaca sebenar boleh berbeza daripada senario demo.",
    },
  },
];

export default function App() {
  const [activeView, setActiveView] = useState<View>("chat");
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [loadingStep, setLoadingStep] = useState<keyof typeof loadingSteps | null>(null);
  const typing = loadingStep !== null;
  const [recording, setRecording] = useState(false);
  const [input, setInput] = useState("");
  const [temperature, setTemperature] = useState(29);
  const [humidity, setHumidity] = useState(84);
  const [updatedAt, setUpdatedAt] = useState("Baru dikemas kini");
  const [refreshing, setRefreshing] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [selectedForecast, setSelectedForecast] = useState<ForecastDay | null>(null);
  const [completedTasks, setCompletedTasks] = useState<string[]>(["fertilizer"]);
  const [showActionVoice, setShowActionVoice] = useState(false);
  const chatAreaRef = useRef<HTMLDivElement>(null);
  const lastMessageRef = useRef<HTMLDivElement>(null);
  const replyTimerRef = useRef<number | null>(null);
  const messageIdRef = useRef(3);
  const drawerRef = useRef<HTMLElement>(null);
  const drawerOpen = alertOpen || selectedForecast !== null;

  useEffect(() => {
    const chat = chatAreaRef.current;
    if (chat && messages.length > initialMessages.length) {
      const lastMessage = lastMessageRef.current;
      chat.scrollTop = !loadingStep && lastMessage
        ? Math.min(lastMessage.offsetTop - 8, chat.scrollHeight - chat.clientHeight)
        : chat.scrollHeight;
    }
  }, [activeView, messages, loadingStep]);

  useEffect(() => {
    if (!drawerOpen) return;
    const drawer = drawerRef.current;
    const opener = document.activeElement;
    drawer?.querySelector("button")?.focus();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
      else document.querySelector<HTMLElement>('.bottom-nav [aria-current="page"]')?.focus();
    };
  }, [drawerOpen]);

  useEffect(
    () => () => {
      if (replyTimerRef.current) window.clearTimeout(replyTimerRef.current);
    },
    [],
  );

  const refreshWeather = () => {
    if (refreshing) return;
    setRefreshing(true);
    window.setTimeout(() => {
      setTemperature((value) => (value === 29 ? 30 : 29));
      setHumidity((value) => (value === 84 ? 86 : 84));
      setUpdatedAt(
        `Dikemas kini ${new Date().toLocaleTimeString("ms-MY", {
          hour: "numeric",
          minute: "2-digit",
        })}`,
      );
      setRefreshing(false);
    }, 700);
  };

  const sendMessage = (question: string, fromComposer = false) => {
    const cleanQuestion = question.trim();
    if (!cleanQuestion || replyTimerRef.current !== null) return;

    const questionMessage: Message = { id: messageIdRef.current++, role: "user", text: cleanQuestion };
    setMessages((current) => [...current, questionMessage]);
    if (fromComposer) setInput("");
    setLoadingStep("weather");
    setRecording(false);
    replyTimerRef.current = window.setTimeout(() => {
      setLoadingStep("guidance");
      replyTimerRef.current = window.setTimeout(() => {
        const reply =
          botReplies.find(({ prompt }) => prompt === cleanQuestion) ??
          botReplies.find(({ keywords }) => keywords.test(cleanQuestion)) ??
          fallbackReply;
        const answer: Message = {
          id: messageIdRef.current++,
          role: "bot",
          ...reply,
        };
        setMessages((current) => [...current, answer]);
        replyTimerRef.current = null;
        setLoadingStep(null);
      }, 1200);
    }, 1000);
  };

  const submitMessage = (event: FormEvent) => {
    event.preventDefault();
    sendMessage(input, true);
  };

  const changeView = (view: View) => {
    setActiveView(view);
    setAlertOpen(false);
    setSelectedForecast(null);
  };

  const toggleTask = (id: string) => {
    setCompletedTasks((current) =>
      current.includes(id) ? current.filter((task) => task !== id) : [...current, id],
    );
  };

  const viewTitles: Record<View, { title: string; subtitle: string }> = {
    chat: { title: "Chat & Amaran", subtitle: "Tanya Tanilklim bila-bila masa" },
    actions: { title: "Tindakan Kebun", subtitle: "Tugas penting untuk hari ini" },
    forecast: { title: "Ramalan 5 Hari", subtitle: "Rancang kerja kebun lebih awal" },
  };

  return (
    <main className="app-backdrop">
      <section className="phone-shell" aria-label="Aplikasi Tanilklim">
        <header className="app-header">
          <div className="brand-mark">
            <LeafIcon className="size-7" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-[1.7rem] font-extrabold leading-none tracking-[-0.04em]">
              Tanilklim
            </h1>
            <p className="mt-1 text-sm leading-tight font-semibold text-emerald-100">
              Pembantu Cuaca &amp; Pertanian Pintar
            </p>
          </div>
          <div className="online-pill">
            <span className="live-dot" />
            Demo V2
          </div>
        </header>

        {activeView === "chat" ? (
          <section className="weather-panel" aria-label="Cuaca semasa">
            <div className="weather-main">
              <div className="weather-icon">
                <RainIcon className="size-10" />
              </div>
              <div className="weather-temp">
                <span>{temperature}°</span>
                <div>
                  <strong>Hujan renyai</strong>
                  <small>Kuala Selangor</small>
                </div>
              </div>
              <div className="humidity">
                <DropletIcon className="size-5" />
                <span>
                  <small>Kelembapan</small>
                  <strong>{humidity}%</strong>
                </span>
              </div>
            </div>
            <div className="rain-alert">
              <button
                type="button"
                className="rain-alert-details"
                onClick={() => setAlertOpen(true)}
                aria-haspopup="dialog"
              >
                <span className="alert-symbol" aria-hidden="true">
                  !
                </span>
                <span className="rain-alert-copy">
                  <strong>Risiko hujan tinggi: 85% (MetMalaysia)</strong>
                  {" — "}
                  Hujan lebat dijangka selepas 3:00 PTG
                </span>
              </button>
              <button
                type="button"
                onClick={refreshWeather}
                aria-label="Kemas kini contoh cuaca"
                disabled={refreshing}
              >
                <RefreshIcon className={`size-5 ${refreshing ? "animate-spin" : ""}`} />
              </button>
            </div>
            <p className="weather-updated">Data contoh, bukan amaran rasmi · {updatedAt}</p>
          </section>
        ) : (
          <section className="section-heading">
            <span>{activeView === "actions" ? "Hari ini" : "Kuala Selangor"}</span>
            <h2>{viewTitles[activeView].title}</h2>
            <p>{viewTitles[activeView].subtitle}</p>
          </section>
        )}

        {activeView === "chat" && (
          <>
            <div className="chat-area" ref={chatAreaRef}>
              <div className="day-divider">
                <span>PERBUALAN HARI INI</span>
              </div>

              {messages.map((message, index) => (
                <div
                  key={message.id}
                  ref={index === messages.length - 1 ? lastMessageRef : undefined}
                  className={`message-row ${message.role === "user" ? "justify-end" : ""}`}
                >
                  {message.role === "bot" && message.warning ? (
                    <div className="warning-bubble">
                      <div className="warning-label">
                        <span className="warning-icon" aria-hidden="true">
                          !
                        </span>
                        Amaran Cuaca
                      </div>
                      <p className="warning-copy">{message.text}</p>
                      {message.voiceDuration && (
                        <div className="warning-audio">
                          <p>Dengar mesej</p>
                          <VoiceNote duration={message.voiceDuration} />
                        </div>
                      )}
                      <SourceFooter citation={message.citation} />
                      <span className="message-time text-amber-800">8:42 PG</span>
                    </div>
                  ) : (
                    <div
                      className={`bubble ${
                        message.role === "user" ? "farmer-bubble" : "assistant-bubble"
                      }`}
                    >
                      <p className="wrap-anywhere">{message.text}</p>
                      {message.role === "bot" && message.voiceDuration && (
                        <VoiceNote duration={message.voiceDuration} />
                      )}
                      {message.role === "bot" && <SourceFooter citation={message.citation} />}
                      <span className="message-time">
                        {new Date().toLocaleTimeString("ms-MY", {
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                        {message.role === "user" ? " · ✓✓" : ""}
                      </span>
                    </div>
                  )}
                </div>
              ))}

              <TypingIndicator step={loadingStep} />
            </div>

            <section className="quick-reply-panel" aria-label="Soalan pantas">
              <div className="quick-reply-heading">
                <span>Soalan pantas</span>
                <small>Tekan untuk bertanya</small>
              </div>
              <div className="quick-replies">
                {botReplies.map(({ prompt }) =>
                  prompt && (
                    <button
                      type="button"
                      key={prompt}
                      onClick={() => sendMessage(prompt)}
                      disabled={typing}
                    >
                      <span>{prompt}</span>
                      <span aria-hidden="true">›</span>
                    </button>
                  ),
                )}
              </div>
            </section>

            <form className="composer-wrap" onSubmit={submitMessage}>
              <div className={`composer ${recording ? "is-recording" : ""}`}>
                <textarea
                  rows={3}
                  className="field-sizing-content min-h-[3lh] max-h-[5lh] resize-none rounded-md"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      event.currentTarget.form?.requestSubmit();
                    }
                  }}
                  placeholder={recording ? "Simulasi rakaman..." : exampleQuestion}
                  aria-label="Soalan anda"
                  disabled={recording}
                />
                {input.trim() ? (
                  <button type="submit" className="mic-button" aria-label="Hantar mesej" disabled={typing}>
                    <SendIcon className="size-6" />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="mic-button"
                    onClick={() => setRecording((value) => !value)}
                    aria-label={recording ? "Hentikan rakaman" : "Rakam mesej suara"}
                  >
                    {recording ? (
                      <span className="size-3 rounded-sm bg-white" />
                    ) : (
                      <MicIcon className="size-6" />
                    )}
                  </button>
                )}
              </div>
            </form>
          </>
        )}

        {activeView === "actions" && (
          <section className="screen-content actions-screen">
            <div className="progress-card">
              <div>
                <span>Kemajuan hari ini</span>
                <strong>
                  {completedTasks.length} daripada {farmTasks.length} siap
                </strong>
              </div>
              <div
                className="progress-ring"
                style={
                  {
                    "--done": `${(completedTasks.length / farmTasks.length) * 100}%`,
                  } as React.CSSProperties
                }
              >
                <span>{Math.round((completedTasks.length / farmTasks.length) * 100)}%</span>
              </div>
            </div>

            <div className="task-list">
              {farmTasks.map((task) => {
                const done = completedTasks.includes(task.id);
                return (
                  <label key={task.id} className={`task-card ${done ? "is-done" : ""}`}>
                    <input type="checkbox" checked={done} onChange={() => toggleTask(task.id)} />
                    <span className="custom-check" aria-hidden="true">
                      {done ? "✓" : ""}
                    </span>
                    <span className="task-copy">
                      <strong>{task.label}</strong>
                      <small>{task.note}</small>
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="action-note">
              <div className="action-note-icon">
                <MicIcon className="size-6" />
              </div>
              <div>
                <strong>Ringkasan untuk Pak Cik</strong>
                <p>Dengar arahan kebun hari ini dalam Bahasa Melayu.</p>
              </div>
              <button
                type="button"
                className="action-voice-button"
                onClick={() => setShowActionVoice((current) => !current)}
                aria-expanded={showActionVoice}
              >
                <PlayIcon className="size-4" />
                {showActionVoice ? "Sembunyikan Nota Suara" : "Dengar Nota Suara"}
              </button>
              {showActionVoice && <VoiceNote duration={18} light />}
            </div>
          </section>
        )}

        {activeView === "forecast" && (
          <section className="screen-content forecast-screen">
            <div className="forecast-summary">
              <RainIcon className="size-10" />
              <div>
                <span>5 hari akan datang</span>
                <strong>{forecast.filter((day) => day.chance >= 50).length} hari berisiko hujan</strong>
                <small>Tekan mana-mana hari untuk nasihat kebun</small>
              </div>
            </div>
            <div className="forecast-list">
              {forecast.map((day) => (
                <button
                  type="button"
                  className="forecast-card"
                  key={day.date}
                  onClick={() => setSelectedForecast(day)}
                  aria-haspopup="dialog"
                >
                  <span className="forecast-date">
                    <strong>{day.day}</strong>
                    <small>{day.date}</small>
                  </span>
                  <span className={`mini-weather ${day.chance >= 70 ? "is-high" : ""}`}>
                    <RainIcon className="size-7" />
                  </span>
                  <span className="forecast-condition">
                    <strong>{day.weather}</strong>
                    <small>{day.chance}% hujan</small>
                  </span>
                  <span className="forecast-temp">
                    <strong>{day.high}°</strong>
                    <small>{day.low}°</small>
                  </span>
                  <span className="forecast-arrow" aria-hidden="true">
                    ›
                  </span>
                </button>
              ))}
            </div>
            <p className="forecast-footnote">Ramalan contoh, bukan data langsung.</p>
          </section>
        )}

        <nav className="bottom-nav" aria-label="Navigasi utama">
          {(
            [
              ["chat", "Chat & Amaran"],
              ["actions", "Tindakan Kebun"],
              ["forecast", "Ramalan 5 Hari"],
            ] as [View, string][]
          ).map(([view, label]) => (
            <button
              type="button"
              key={view}
              className={activeView === view ? "active" : ""}
              onClick={() => changeView(view)}
              aria-current={activeView === view ? "page" : undefined}
            >
              <span className="nav-icon">
                <NavIcon type={view} />
                {view === "actions" && completedTasks.length < farmTasks.length && (
                  <i>{farmTasks.length - completedTasks.length}</i>
                )}
              </span>
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {drawerOpen && (
          <div
            className="drawer-backdrop"
            role="presentation"
            onMouseDown={(event) => {
              if (event.currentTarget === event.target) {
                setAlertOpen(false);
                setSelectedForecast(null);
              }
            }}
          >
            <section
              ref={drawerRef}
              className="detail-drawer max-h-full overflow-y-auto"
              role="dialog"
              aria-modal="true"
              aria-labelledby="drawer-title"
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setAlertOpen(false);
                  setSelectedForecast(null);
                } else if (event.key === "Tab") {
                  const controls = event.currentTarget.querySelectorAll<HTMLElement>("button, a[href]");
                  const first = controls[0];
                  const last = controls[controls.length - 1];
                  if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last?.focus();
                  } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first?.focus();
                  }
                }
              }}
            >
              <div className="drawer-handle" />
              <button
                type="button"
                className="drawer-close"
                onClick={() => {
                  setAlertOpen(false);
                  setSelectedForecast(null);
                }}
                aria-label="Tutup butiran"
              >
                <CloseIcon className="size-5" />
              </button>
              <div className="drawer-alert-icon">
                <RainIcon className="size-9" />
              </div>
              {selectedForecast ? (
                <>
                  <span className="drawer-kicker">{selectedForecast.date}</span>
                  <h2 id="drawer-title">{selectedForecast.weather}</h2>
                  <div className="drawer-stats">
                    <span>
                      <small>Risiko hujan</small>
                      <strong>{selectedForecast.chance}%</strong>
                    </span>
                    <span>
                      <small>Suhu</small>
                      <strong>
                        {selectedForecast.low}°–{selectedForecast.high}°
                      </strong>
                    </span>
                    <span>
                      <small>Lokasi</small>
                      <strong>K. Selangor</strong>
                    </span>
                  </div>
                  <div className="advice-box">
                    <strong>Nasihat untuk kebun</strong>
                    <p>{selectedForecast.advice}</p>
                  </div>
                </>
              ) : (
                <>
                  <span className="drawer-kicker">Contoh amaran cuaca</span>
                  <h2 id="drawer-title">Hujan lebat petang ini</h2>
                  <p className="drawer-copy">
                    Hujan dijangka antara 3:00 hingga 6:00 petang. Beberapa kawasan rendah mungkin
                    mengalami air bertakung.
                  </p>
                  <div className="drawer-stats">
                    <span>
                      <small>Risiko hujan</small>
                      <strong>85%</strong>
                    </span>
                    <span>
                      <small>Anggaran</small>
                      <strong>3 jam</strong>
                    </span>
                    <span>
                      <small>Tahap</small>
                      <strong>Tinggi</strong>
                    </span>
                  </div>
                  <div className="advice-box">
                    <strong>Buat sekarang</strong>
                    <p>Bersihkan parit, tangguh baja dan pindahkan peralatan ke tempat tinggi.</p>
                  </div>
                  <a
                    href={officialSources.weather.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex min-h-11 items-center rounded text-sm font-extrabold text-emerald-800 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
                  >
                    Semak amaran rasmi MetMalaysia
                  </a>
                </>
              )}
              <button
                type="button"
                className="drawer-primary"
                onClick={() => {
                  setAlertOpen(false);
                  setSelectedForecast(null);
                  changeView("actions");
                }}
              >
                Lihat Tindakan Kebun
              </button>
            </section>
          </div>
        )}
      </section>
    </main>
  );
}
