import { useEffect, useRef, useState } from 'react';
import {
  Search,
  Sidebar as SidebarIcon,
  Menu,
  Bell,
  ClipboardList,
  Activity,
  Map,
  Trash2,
  Plus,
  Mic,
  ArrowUp,
  ActivitySquare,
  Zap,
  Clock,
  AudioLines,
  Moon,
  Sun,
  ChevronDown,
  LogOut,
  X,
  Settings
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';

const DerykLogo = () => (
  <img src="/sidebar-logo.png" alt="DERYK Logo" className="w-[41px] h-[52px] object-cover flex-none" />
);

export default function MissionControl() {
  const { user, token, signOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [chats, setChats] = useState([]);
  const [missionText, setMissionText] = useState('');
  const [sending, setSending] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('deryk-theme') || 'default');

  // Active conversation
  const [activeChatId, setActiveChatId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [streamingReply, setStreamingReply] = useState(null);
  const endRef = useRef(null);

  const toggleSidebar = () => setSidebarOpen(!sidebarOpen);
  const toggleTheme = () => setTheme(theme === 'default' ? 'black' : 'default');

  // The mobile drawer must always show its full content (chat list + logout),
  // regardless of the desktop collapse state — otherwise opening it on a phone
  // can reveal only a bare collapsed strip with no way to switch chats or log out.
  const showFull = sidebarOpen || mobileOpen;

  const displayName = user?.display_name || user?.email || 'User';
  const initial = displayName.charAt(0).toUpperCase();

  // Theme lives on the root element so Login/Signup inherit it too
  useEffect(() => {
    document.documentElement.classList.toggle('theme-black', theme === 'black');
    localStorage.setItem('deryk-theme', theme);
  }, [theme]);

  // Size the app to the *visible* viewport, not the layout viewport. When the
  // mobile keyboard opens, the browser otherwise scrolls the page up and the
  // header slides off the top; tracking visualViewport keeps the header pinned
  // and the composer sitting just above the keyboard (the ChatGPT behaviour).
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const apply = () => {
      document.documentElement.style.setProperty('--app-height', `${vv.height}px`);
    };
    apply();
    vv.addEventListener('resize', apply);
    vv.addEventListener('scroll', apply);
    return () => {
      vv.removeEventListener('resize', apply);
      vv.removeEventListener('scroll', apply);
      document.documentElement.style.removeProperty('--app-height');
    };
  }, []);

  useEffect(() => {
    if (!token) return;
    api.listChats(token).then(setChats).catch(() => {});
  }, [token]);

  // Auto-scroll to the newest message while a conversation is open
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingReply]);

  const openChat = async (chatId) => {
    setActiveChatId(chatId);
    setMobileOpen(false);
    setStreamingReply(null);
    setMessages([]);
    try {
      const msgs = await api.listMessages(token, chatId);
      setMessages(msgs);
    } catch {
      // leave the thread empty if it fails to load
    }
  };

  const newChat = () => {
    setActiveChatId(null);
    setMessages([]);
    setStreamingReply(null);
    setMissionText('');
    setMobileOpen(false);
  };

  const streamReplyInto = async (chatId, content) => {
    let assistantText = '';
    setStreamingReply('');
    await api.sendMessageStream(token, chatId, content, {
      onDelta: (delta) => {
        assistantText += delta;
        setStreamingReply(assistantText);
      },
      onDone: (payload) => {
        setMessages((prev) => [
          ...prev,
          { id: payload.message_id, role: 'assistant', content: assistantText },
        ]);
        setStreamingReply(null);
      },
    });
  };

  const handleSend = async () => {
    const content = missionText.trim();
    if (!content || sending) return;
    setSending(true);
    setMissionText('');

    // Optimistically show the user's message
    setMessages((prev) => [...prev, { id: `local-${Date.now()}`, role: 'user', content }]);

    try {
      let chatId = activeChatId;
      // First message: create the chat (title = first message) and open it
      if (!chatId) {
        const chat = await api.createChat(token, content);
        chatId = chat.id;
        setChats((prev) => [chat, ...prev]);
        setActiveChatId(chatId);
      }
      await streamReplyInto(chatId, content);
    } catch {
      // roll the optimistic user message back on failure
      setMessages((prev) => prev.filter((m) => m.content !== content || m.role !== 'user'));
      setStreamingReply(null);
    } finally {
      setSending(false);
    }
  };

  const handleInputKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSend();
    }
  };

  const { supported: micSupported, listening, start: startListening, stop: stopListening } =
    useSpeechRecognition({
      onResult: (transcript) =>
        setMissionText((prev) => (prev ? `${prev} ${transcript}` : transcript)),
    });

  const toggleMic = () => {
    if (listening) stopListening();
    else startListening();
  };

  const handleDeleteChat = async (chatId) => {
    const previous = chats;
    setChats((prev) => prev.filter((c) => c.id !== chatId));
    if (chatId === activeChatId) newChat();
    try {
      await api.deleteChat(token, chatId);
    } catch {
      // restore on failure so the user doesn't silently lose the row
      // (a 404 is already swallowed as success inside api.deleteChat)
      setChats(previous);
    }
  };

  const inConversation = activeChatId !== null;

  const composer = (
    <div className="input-wrap relative w-full max-w-[881px] mx-auto">
      <div className="input-glow" />
      <div className="input-card relative w-full h-[54px] sm:h-[83px] flex items-center justify-between px-3 sm:px-6">
        <input
          type="text"
          placeholder="Heyy DERYK..."
          value={missionText}
          onChange={(e) => setMissionText(e.target.value)}
          onKeyDown={handleInputKeyDown}
          className="flex-1 min-w-0 bg-transparent border-none outline-none text-base sm:text-lg font-semibold text-white placeholder:text-white/50"
        />

        <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0 ml-2 sm:ml-3">
          <button
            onClick={handleSend}
            disabled={sending || !missionText.trim()}
            title="Send"
            className="w-8 h-8 rounded-lg bg-[#6495ED] flex items-center justify-center hover:brightness-110 hover:-translate-y-px transition-all cursor-pointer border-none outline-none disabled:opacity-50 disabled:hover:translate-y-0 shadow-[0_4px_14px_rgba(100,149,237,0.35)]"
          >
            <ArrowUp size={18} strokeWidth={2.5} className="text-[#1E1E1E]" />
          </button>

          <span className="relative flex items-center justify-center ml-2">
            {listening && <span className="mic-ring" />}
            <Mic
              size={20}
              strokeWidth={1.5}
              onClick={micSupported ? toggleMic : undefined}
              title={
                micSupported
                  ? listening
                    ? 'Listening... click to stop'
                    : 'Search by voice'
                  : 'Voice input is not supported in this browser'
              }
              className={`transition-colors relative ${
                micSupported ? 'cursor-pointer hover:text-gray-200' : 'cursor-not-allowed opacity-40'
              } ${listening ? 'text-red-400' : 'text-white'}`}
            />
          </span>

          <AudioLines
            size={20}
            strokeWidth={1.5}
            className="text-white cursor-pointer hover:text-gray-200 transition-colors ml-1"
          />
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="flex h-screen w-full overflow-hidden font-sans"
      style={{ height: 'var(--app-height, 100dvh)', backgroundColor: 'var(--bg-dark)', color: 'var(--text-primary)' }}
    >

      {/* Mobile backdrop */}
      {mobileOpen && (
        <div className="sidebar-backdrop md:hidden" onClick={() => setMobileOpen(false)} />
      )}

      {/* Sidebar */}
      <div
        className={`sidebar-container fade-in ${showFull ? 'sidebar-expanded' : 'sidebar-collapsed'} ${mobileOpen ? 'sidebar-mobile-open' : ''} flex-shrink-0 flex flex-col justify-between`}
      >
        <div className="flex flex-col h-full overflow-hidden">
          {/* Top section: Logo and toggles */}
          <div className="flex items-center justify-between px-2 pt-2 pb-4">
            {showFull ? (
              <div className="flex flex-row justify-between items-center w-[230px] h-[52px] ml-[20px] mt-2 md:mt-[28px] gap-[87px]">
                <DerykLogo />
                <div className="flex flex-row justify-between items-center w-[51px] h-[15px] gap-[17px] flex-none">
                  <Search size={15} className="cursor-pointer text-[#938F8F] hover:text-white flex-none transition-colors" />
                  <SidebarIcon
                    size={19}
                    className="cursor-pointer text-[#938F8F] hover:text-white flex-none transition-colors"
                    onClick={toggleSidebar}
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center w-full gap-6 pt-4 mt-2 md:mt-[28px]">
                <div className="flex items-center justify-center p-2 mb-4 w-[41px]">
                  <img src="/sidebar-logo.png" alt="Logo" className="w-full h-auto object-cover" />
                </div>
                <SidebarIcon size={19} className="cursor-pointer text-[#938F8F] hover:text-white transition-colors" onClick={toggleSidebar} />
              </div>
            )}
          </div>

          {/* Main Menu */}
          {showFull && (
            <div className="flex flex-col gap-1 mt-2">
              <div className="menu-item fade-up" style={{ animationDelay: '.05s' }}>
                <ClipboardList size={18} className="mr-3" />
                <span className="text-sm font-medium">Flight Records</span>
              </div>
              <div className="menu-item fade-up" style={{ animationDelay: '.12s' }}>
                <Activity size={18} className="mr-3" />
                <span className="text-sm font-medium">Telemetry Studio</span>
              </div>
              <div className="menu-item fade-up" style={{ animationDelay: '.19s' }}>
                <Map size={18} className="mr-3" />
                <span className="text-sm font-medium">Mission Studio</span>
              </div>
            </div>
          )}

          {/* Chat History Section */}
          {showFull && (
            <div className="flex flex-col flex-1 mt-8 overflow-hidden">
              <div
                onClick={newChat}
                className="flex items-center px-[18px] mb-6 text-[#94A3B8] hover:text-white cursor-pointer transition-colors"
              >
                <Plus size={16} className="mr-2" />
                <span className="text-sm font-medium">New chat</span>
              </div>
              <div className="flex-1 overflow-y-auto overflow-x-hidden pb-4 flex flex-col gap-[27px] px-[18px]">
                {chats.length === 0 && (
                  <span className="text-[0.8rem] text-[#5b6472]">No missions yet — type one below to get started.</span>
                )}
                {chats.map((chat) => (
                  <div
                    key={chat.id}
                    onClick={() => openChat(chat.id)}
                    className={`fade-up flex justify-between items-center text-[0.85rem] cursor-pointer group transition-colors ${
                      chat.id === activeChatId ? 'text-white' : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <span className="truncate mr-2 flex-1">{chat.title}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteChat(chat.id);
                      }}
                      title="Delete chat"
                      aria-label="Delete chat"
                      className="chat-delete-btn flex-shrink-0 flex items-center justify-center text-[#94A3B8] hover:text-red-400 border-none bg-transparent outline-none cursor-pointer -m-2 p-2"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Mobile-only controls — on desktop these live in the header. Collapsed
            behind a single "Options" toggle in the phone drawer so the theme
            toggle, alerts and agent picker don't each take their own row. */}
        {showFull && (
          <div className="md:hidden flex flex-col border-t border-[var(--border-color)] py-2">
            <button
              onClick={() => setOptionsOpen((o) => !o)}
              className="menu-item text-left bg-transparent border-none outline-none cursor-pointer"
            >
              <Settings size={18} className="mr-3" />
              <span className="text-sm font-medium">Options</span>
              <ChevronDown
                size={14}
                className={`ml-auto transition-transform ${optionsOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {optionsOpen && (
              <div className="flex flex-col">
                <button onClick={toggleTheme} className="menu-item text-left bg-transparent border-none outline-none cursor-pointer">
                  {theme === 'default' ? <Moon size={18} className="mr-3" /> : <Sun size={18} className="mr-3" />}
                  <span className="text-sm font-medium">{theme === 'default' ? 'Dark theme' : 'Light theme'}</span>
                </button>
                <div className="menu-item">
                  <Bell size={18} className="mr-3" />
                  <span className="text-sm font-medium">Alerts</span>
                </div>
                <div className="menu-item">
                  <ActivitySquare size={18} className="mr-3" />
                  <span className="text-sm font-medium">Mission Agents</span>
                  <ChevronDown size={14} className="ml-auto" />
                </div>
              </div>
            )}
          </div>
        )}

        {/* User Profile */}
        <div className={`p-4 border-t border-[var(--border-color)] flex items-center ${!showFull ? 'justify-center' : 'justify-between'}`}>
          <div className="flex items-center min-w-0">
            <div className="relative w-8 h-8 rounded-full border border-gray-500 flex items-center justify-center text-sm bg-[#1A2330] flex-shrink-0">
              {initial}
              <span className="avatar-dot" />
            </div>
            {showFull && <span className="ml-3 text-sm font-medium truncate">{displayName}</span>}
          </div>
          {showFull && (
            <LogOut
              size={16}
              className="text-[#938F8F] hover:text-white cursor-pointer flex-shrink-0 transition-colors"
              onClick={signOut}
            />
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="main-content flex-1 flex flex-col relative min-w-0">

        {/* Header */}
        <div className="fade-up flex justify-between items-center px-4 sm:px-6 h-[64px] w-full relative z-10 shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen((o) => !o)}
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              title="Menu — switch chats, theme, or log out"
              className="md:hidden flex items-center justify-center w-9 h-9 -ml-1 rounded-lg border border-white/10 bg-white/[0.06] text-gray-200 hover:text-white active:bg-white/10 transition-colors cursor-pointer outline-none"
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <img
              src="/new-logo.png"
              alt="DERYK Logo"
              className="h-[14px] w-auto object-contain brightness-0 invert opacity-90 ml-2"
            />
          </div>
          {/* Desktop: controls live in the header. On mobile they move into the
              drawer (below) so they aren't crammed into the corner. */}
          <div className="hidden md:flex items-center gap-4 sm:gap-6 mr-2 sm:mr-4">
            <div className="flex items-center gap-2 cursor-pointer text-gray-400 hover:text-white transition-colors">
              <span className="text-sm">Mission Agents</span>
              <ChevronDown size={14} />
            </div>
            <button
              onClick={toggleTheme}
              title={theme === 'default' ? 'Switch to black theme' : 'Switch to default theme'}
              className="text-gray-400 hover:text-white transition-colors cursor-pointer border-none outline-none bg-transparent p-0 flex items-center"
            >
              {theme === 'default' ? <Moon size={22} /> : <Sun size={22} />}
            </button>
            <Bell size={22} className="text-gray-400 cursor-pointer hover:text-white transition-colors" />
          </div>
        </div>

        {inConversation ? (
          /* ---- Conversation view ---- */
          <div className="flex-1 flex flex-col min-h-0 relative z-10">
            <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
              <div className="mx-auto w-full max-w-[881px] flex flex-col gap-5">
                {messages.map((m) => (
                  <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                        m.role === 'user'
                          ? 'bg-[#6495ED] text-[#0d1420] font-medium'
                          : 'bg-white/[0.06] text-white/90 border border-white/[0.06]'
                      }`}
                    >
                      {m.content}
                    </div>
                  </div>
                ))}
                {streamingReply !== null && (
                  <div className="flex justify-start">
                    <div className="max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap bg-white/[0.06] text-white/90 border border-white/[0.06]">
                      {streamingReply || <span className="text-white/40">…</span>}
                    </div>
                  </div>
                )}
                <div ref={endRef} />
              </div>
            </div>
            <div className="w-full px-4 sm:px-8 pb-6">{composer}</div>
          </div>
        ) : (
          /* ---- Welcome / new-chat screen ---- */
          <div className="flex-1 flex flex-col items-center justify-center relative z-10 w-full px-4 sm:px-8 pb-16 sm:pb-32">
            <h1 className="neuton-font fade-up d-1 font-normal text-3xl sm:text-4xl md:text-5xl mb-6 text-center">
              Hello {displayName}
            </h1>

            <div className="fade-up d-2 w-full">{composer}</div>

            {/* Pill Suggestions */}
            <div className="flex flex-wrap justify-center items-center gap-[22px] mt-8 w-full max-w-[881px]">
              <button onClick={() => setMissionText('Diagnose a telemetry anomaly')} className="pill-button fade-up d-3">
                <ActivitySquare size={16} />
                Diagnose a telemetry anomaly
              </button>
              <button onClick={() => setMissionText('Plan a fleet mission')} className="pill-button fade-up d-4">
                <Zap size={16} className="rotate-180" />
                Plan a fleet mission
              </button>
              <button onClick={() => setMissionText('How PIMS retrieval works')} className="pill-button fade-up d-5">
                <Clock size={16} />
                How PIMS retrieval works
              </button>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}
