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
  Pin,
  Mic,
  ArrowUp,
  ActivitySquare,
  Zap,
  Clock,
  Moon,
  Sun,
  ChevronDown,
  LogOut,
  X,
  Settings,
  Radar
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import MissionView from '../components/MissionView';

const DerykLogo = () => (
  <img src="/sidebar-logo.png" alt="DERYK Logo" className="w-[41px] h-[52px] object-cover flex-none" />
);

export default function MissionControl() {
  const { user, token, signOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [missionViewOpen, setMissionViewOpen] = useState(false);
  const [chats, setChats] = useState([]);
  const [missionText, setMissionText] = useState('');
  const [sending, setSending] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('deryk-theme') || 'default');
  const [pinnedIds, setPinnedIds] = useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem('deryk-pinned') || '[]'));
    } catch {
      return new Set();
    }
  });
  const [suggestions, setSuggestions] = useState([
    { id: 'telemetry', icon: ActivitySquare, label: 'Diagnose a telemetry anomaly', iconClass: '' },
    { id: 'fleet', icon: Zap, label: 'Plan a fleet mission', iconClass: 'rotate-180' },
    { id: 'pims', icon: Clock, label: 'How PIMS retrieval works', iconClass: '' },
  ]);

  const dismissSuggestion = (id) => setSuggestions((prev) => prev.filter((s) => s.id !== id));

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
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Auto-grow the composer textarea with its content, up to a max height —
  // ChatGPT's composer behaviour — instead of a single-line input that just
  // scrolls long text out of view.
  const textareaRef = useRef(null);
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 208)}px`;
  }, [missionText]);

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

  const togglePin = (chatId) => {
    setPinnedIds((prev) => {
      const next = new Set(prev);
      if (next.has(chatId)) next.delete(chatId);
      else next.add(chatId);
      localStorage.setItem('deryk-pinned', JSON.stringify([...next]));
      return next;
    });
  };

  const pinnedChats = chats.filter((c) => pinnedIds.has(c.id));
  const recentChats = chats.filter((c) => !pinnedIds.has(c.id));

  const inConversation = activeChatId !== null;

  // One chat row — shared by the Pinned and Recents lists. `pinned` swaps the
  // trailing action between unpin and pin, and shows a lead dot in the pinned list.
  const chatRow = (chat, pinned) => (
    <div
      key={chat.id}
      onClick={() => openChat(chat.id)}
      className={`flex justify-between items-center text-[0.9rem] cursor-pointer group transition-colors rounded-lg px-2 py-2 ${
        chat.id === activeChatId ? 'text-white bg-white/10' : 'text-[#94A3B8] hover:text-white hover:bg-white/[0.06]'
      }`}
    >
      <span className="flex items-center min-w-0 flex-1 mr-2">
        {pinned && <Pin size={12} className="mr-2 flex-shrink-0 text-[#6495ED] fill-[#6495ED]" />}
        <span className="truncate">{chat.title}</span>
      </span>
      <div className="flex items-center flex-shrink-0 gap-0.5">
        <button
          onClick={(e) => {
            e.stopPropagation();
            togglePin(chat.id);
          }}
          title={pinned ? 'Unpin chat' : 'Pin chat'}
          aria-label={pinned ? 'Unpin chat' : 'Pin chat'}
          className={`chat-delete-btn flex items-center justify-center border-none bg-transparent outline-none cursor-pointer p-1 transition-colors ${
            pinned ? 'text-[#6495ED] hover:text-white' : 'text-[#94A3B8] hover:text-white'
          }`}
        >
          <Pin size={15} className={pinned ? 'fill-current' : ''} />
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleDeleteChat(chat.id);
          }}
          title="Delete chat"
          aria-label="Delete chat"
          className="chat-delete-btn flex items-center justify-center text-[#94A3B8] hover:text-red-400 border-none bg-transparent outline-none cursor-pointer p-1"
        >
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  );

  const composer = (
    <div className="input-wrap relative w-full max-w-[768px] mx-auto">
      <div className="input-glow" />
      <div className="input-card relative w-full min-h-[52px] flex items-end justify-between px-2 py-[9px]">
        <button
          title="Add files and more"
          className="w-9 h-9 rounded-full flex items-center justify-center border-none bg-transparent outline-none text-white cursor-pointer hover:bg-white/10 transition-colors flex-shrink-0"
        >
          <Plus size={19} strokeWidth={1.75} />
        </button>

        <textarea
          ref={textareaRef}
          rows={1}
          placeholder="Message DERYK..."
          value={missionText}
          onChange={(e) => setMissionText(e.target.value)}
          onKeyDown={handleInputKeyDown}
          className="flex-1 min-w-0 resize-none bg-transparent border-none outline-none text-base leading-6 font-normal text-white placeholder:text-white/50 ml-2 max-h-[208px] overflow-y-auto py-[5px]"
        />

        <div className="flex items-center gap-1 flex-shrink-0 ml-2">
          <button
            onClick={micSupported ? toggleMic : undefined}
            disabled={!micSupported}
            title={
              micSupported
                ? listening
                  ? 'Listening... click to stop'
                  : 'Search by voice'
                : 'Voice input is not supported in this browser'
            }
            className={`relative w-9 h-9 rounded-full flex items-center justify-center border-none bg-transparent outline-none transition-colors flex-shrink-0 ${
              micSupported ? 'cursor-pointer hover:bg-white/10' : 'cursor-not-allowed opacity-40'
            }`}
          >
            {listening && <span className="mic-ring" />}
            <Mic size={19} strokeWidth={1.5} className={listening ? 'text-red-400' : 'text-white'} />
          </button>

          <button
            onClick={handleSend}
            disabled={sending || !missionText.trim()}
            title="Send"
            className="w-9 h-9 rounded-full bg-[#6495ED] flex items-center justify-center hover:brightness-110 transition-all cursor-pointer border-none outline-none disabled:opacity-40 flex-shrink-0"
          >
            <ArrowUp size={18} strokeWidth={2.5} className="text-[#1E1E1E]" />
          </button>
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
          {/* Top section: Logo and toggles — aligned to the main header band (52px) */}
          <div className="flex items-center justify-between px-2 pb-4">
            {showFull ? (
              <div className="flex flex-row justify-between items-center w-[232px] h-[52px] ml-0 gap-[60px]">
                <DerykLogo />
                <div className="flex flex-row items-center gap-1 flex-none">
                  <button
                    title="Search"
                    className="flex items-center justify-center w-7 h-7 rounded-md border-none bg-transparent outline-none cursor-pointer text-[#938F8F] hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <Search size={16} strokeWidth={1.75} />
                  </button>
                  <button
                    title="Collapse sidebar"
                    onClick={toggleSidebar}
                    className="flex items-center justify-center w-7 h-7 rounded-md border-none bg-transparent outline-none cursor-pointer text-[#938F8F] hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <SidebarIcon size={16} strokeWidth={1.75} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center w-full gap-1">
                <div className="flex items-center justify-center h-[52px] w-[34px]">
                  <img src="/sidebar-logo.png" alt="Logo" className="w-full h-auto object-cover" />
                </div>
                <button
                  title="Expand sidebar"
                  onClick={toggleSidebar}
                  className="flex items-center justify-center w-9 h-9 rounded-lg border-none bg-transparent outline-none cursor-pointer text-[#938F8F] hover:text-white hover:bg-white/10 transition-colors mb-2"
                >
                  <SidebarIcon size={18} strokeWidth={1.75} />
                </button>
                <button
                  title="New chat"
                  onClick={newChat}
                  className="flex items-center justify-center w-9 h-9 rounded-lg border-none bg-transparent outline-none cursor-pointer text-[#938F8F] hover:text-white hover:bg-white/10 transition-colors"
                >
                  <Plus size={18} strokeWidth={1.75} />
                </button>
                <button
                  title="Flight Records"
                  className="flex items-center justify-center w-9 h-9 rounded-lg border-none bg-transparent outline-none cursor-pointer text-[#938F8F] hover:text-white hover:bg-white/10 transition-colors"
                >
                  <ClipboardList size={18} strokeWidth={1.75} />
                </button>
                <button
                  title="Telemetry Studio"
                  className="flex items-center justify-center w-9 h-9 rounded-lg border-none bg-transparent outline-none cursor-pointer text-[#938F8F] hover:text-white hover:bg-white/10 transition-colors"
                >
                  <Activity size={18} strokeWidth={1.75} />
                </button>
                <button
                  title="Mission Studio"
                  className="flex items-center justify-center w-9 h-9 rounded-lg border-none bg-transparent outline-none cursor-pointer text-[#938F8F] hover:text-white hover:bg-white/10 transition-colors"
                >
                  <Map size={18} strokeWidth={1.75} />
                </button>
              </div>
            )}
          </div>

          {/* Main Menu — New chat leads, then the studios (ChatGPT-style nav group) */}
          {showFull && (
            <div className="flex flex-col gap-0.5 mt-1">
              <div onClick={newChat} className="menu-item overflow-hidden">
                <Plus size={18} className="mr-3 flex-none" />
                <span className="text-[15px] font-medium whitespace-nowrap">New chat</span>
              </div>
              <div className="menu-item overflow-hidden">
                <ClipboardList size={18} className="mr-3 flex-none" />
                <span className="text-[15px] font-medium whitespace-nowrap">Flight Records</span>
              </div>
              <div className="menu-item overflow-hidden">
                <Activity size={18} className="mr-3 flex-none" />
                <span className="text-[15px] font-medium whitespace-nowrap">Telemetry Studio</span>
              </div>
              <div className="menu-item overflow-hidden">
                <Map size={18} className="mr-3 flex-none" />
                <span className="text-[15px] font-medium whitespace-nowrap">Mission Studio</span>
              </div>
            </div>
          )}

          {/* Chat History — Pinned then Recents, like ChatGPT */}
          {showFull && (
            <div className="flex flex-col flex-1 mt-4 overflow-hidden">
              <div className="flex-1 overflow-y-auto overflow-x-hidden pb-4 pl-[6px] pr-[10px]">
                {chats.length === 0 && (
                  <span className="block text-[0.85rem] text-[#5b6472] px-2 whitespace-nowrap overflow-hidden">No missions yet — type one below to get started.</span>
                )}

                {pinnedChats.length > 0 && (
                  <>
                    <span className="block px-2 mt-1 mb-1 text-[13px] font-medium text-[#8a93a3] whitespace-nowrap overflow-hidden">Pinned</span>
                    <div className="flex flex-col gap-[2px] mb-3">
                      {pinnedChats.map((chat) => chatRow(chat, true))}
                    </div>
                  </>
                )}

                {recentChats.length > 0 && (
                  <>
                    <span className="block px-2 mt-1 mb-1 text-[13px] font-medium text-[#8a93a3] whitespace-nowrap overflow-hidden">Recents</span>
                    <div className="flex flex-col gap-[2px]">
                      {recentChats.map((chat) => chatRow(chat, false))}
                    </div>
                  </>
                )}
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
        <div className="fade-up flex justify-between items-center px-4 sm:px-6 h-[52px] w-full relative z-10 shrink-0">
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
              className="h-[14px] w-auto object-contain brightness-0 invert opacity-100 drop-shadow-[0_0_3px_rgba(255,255,255,0.3)] ml-2"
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
              onClick={() => setMissionViewOpen((o) => !o)}
              title={missionViewOpen ? 'Hide mission view' : 'Show live mission view'}
              className={`transition-colors cursor-pointer border-none outline-none bg-transparent p-0 flex items-center ${missionViewOpen ? 'text-white' : 'text-gray-400 hover:text-white'}`}
            >
              <Radar size={20} />
            </button>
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

        {missionViewOpen && <MissionView onClose={() => setMissionViewOpen(false)} />}

        {inConversation ? (
          /* ---- Conversation view ---- */
          <div className="flex-1 flex flex-col min-h-0 relative z-10">
            <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
              <div className="mx-auto w-full max-w-[768px] flex flex-col gap-10">
                {messages.map((m) => (
                  <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={
                        m.role === 'user'
                          ? 'user-bubble max-w-[70%] min-w-0 rounded-[22px] px-4 py-2.5 text-base leading-6 whitespace-pre-wrap break-words font-normal'
                          : 'max-w-full min-w-0 text-base leading-6 whitespace-pre-wrap break-words text-white'
                      }
                    >
                      {m.content}
                    </div>
                  </div>
                ))}
                {streamingReply !== null && (
                  <div className="flex justify-start">
                    <div className="max-w-full min-w-0 text-base leading-6 whitespace-pre-wrap break-words text-white">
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
          <div className="flex-1 flex flex-col items-center justify-center relative z-10 w-full px-4 sm:px-8 pt-16 pb-8 sm:pb-16">
            <h1 className="fade-up d-1 font-normal text-[24px] sm:text-[26px] mb-7 text-center text-white tracking-tight">
              Hello {displayName}
            </h1>

            <div className="fade-up d-2 w-full">{composer}</div>

            {/* Suggestions — ChatGPT-style minimal rows, dismissable via the hover X.
                Fixed min-height reserves the row space so dismissing one doesn't
                shift the heading/composer (ChatGPT keeps them anchored). */}
            <div className="flex flex-col items-stretch gap-0.5 mt-3 w-full max-w-[768px] mx-auto min-h-[132px]">
              {suggestions.map((s, i) => {
                const Icon = s.icon;
                return (
                  <div
                    key={s.id}
                    onClick={() => setMissionText(s.label)}
                    className={`suggestion-row group fade-up d-${i + 3}`}
                  >
                    <Icon size={18} strokeWidth={1.75} className={`text-[#6495ED] flex-shrink-0 ${s.iconClass}`} />
                    <span className="flex-1">{s.label}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        dismissSuggestion(s.id);
                      }}
                      title="Remove suggestion"
                      aria-label="Remove suggestion"
                      className="suggestion-x flex-shrink-0 flex items-center justify-center rounded-md p-1 text-[#94A3B8] hover:text-white hover:bg-white/10 border-none bg-transparent outline-none cursor-pointer"
                    >
                      <X size={15} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

    </div>
  );
}
