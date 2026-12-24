import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ChatTextIcon as MessageSquare, FileTextIcon as FileText, NoteIcon as StickyNote, DiceFiveIcon as Dices, MapTrifoldIcon as MapPinned, SwordIcon as Swords } from '@phosphor-icons/react';
import { SlideOverPanel } from './SlideOverPanel';
import { SessionCharactersPanel } from './SessionCharactersPanel';
import { SessionNotesPanel } from './SessionNotesPanel';
import { SESSION_NOTE_OPEN_EVENT, SESSION_NOTE_PICK_EVENT, type SessionNoteOpenRequest, type SessionNotePickRequest } from './sessionNoteBrowserEvents';
import { SessionDicePanel } from './dice/SessionDicePanel';
import { DiceRollHistoryDrawer } from './dice/DiceRollHistoryDrawer';
import { DiceSessionProvider } from './dice/DiceSessionContext';
import { CampaignChatPanel } from './CampaignChatPanel';
import { isPrivateChatUnread, loadPrivateChatInbox, mergePrivateMessages, refreshPrivateInbox, subscribePrivateChat, type PrivateChatMessage } from '../../../services/supabase/privateChatService';
import { selectedContentMode } from '../../../services/storage/persistenceMode';
import { useCampaign } from '../../campaigns/CampaignContext';
import { useAuth } from '../../auth/AuthContext';
import { useCampaignChannel } from '../../../services/realtime/campaignChannel';
import { loadLatestChatAt, readChatLastSeen, writeChatLastSeen, type ChatMessage } from '../../../services/supabase/chatService';
import type { SessionEntityOpenRequest } from '../../campaigns/CampaignHome';
import { CombatTracker } from '../gm/CombatTracker';
import { SceneEncounterManager } from '../gm/SceneEncounterManager';
import './sessionPanelResize.css';

type SessionPanelId = 'chat' | 'characters' | 'notes' | 'dice' | 'encounters' | 'combat';

const ICONS: { id: SessionPanelId; label: string; icon: typeof FileText; enabled: boolean }[] = [
  { id: 'chat', label: 'Chat', icon: MessageSquare, enabled: true },
  { id: 'characters', label: 'Schede', icon: FileText, enabled: true },
  { id: 'notes', label: 'Note', icon: StickyNote, enabled: true },
  { id: 'dice', label: 'Dadi', icon: Dices, enabled: true },
];

const GM_ICONS: { id: SessionPanelId; label: string; icon: typeof FileText; enabled: boolean }[] = [
  { id: 'encounters', label: 'Incontri', icon: MapPinned, enabled: true },
  { id: 'combat', label: 'Combatti', icon: Swords, enabled: true },
];

const NOTES_PANEL_STORAGE_KEY = 'hollowgate.notes.panel-width';
const NOTES_PANEL_DEFAULT_WIDTH = 1024;
const NOTES_PANEL_MIN_WIDTH = 640;
const CHAT_PANEL_STORAGE_KEY = 'hollowgate.chat.panel-width';
const CHAT_PANEL_DEFAULT_WIDTH = 480;
const CHAT_PANEL_MIN_WIDTH = 320;
const CHARACTERS_PANEL_STORAGE_KEY = 'hollowgate.characters.panel-width';
const CHARACTERS_PANEL_DEFAULT_WIDTH = 1024;
const CHARACTERS_PANEL_MIN_WIDTH = 640;
const DICE_PANEL_STORAGE_KEY = 'hollowgate.dice.panel-width';
const DICE_PANEL_DEFAULT_WIDTH = 1024;
const DICE_PANEL_MIN_WIDTH = 640;
const CHARACTERS_SIDEBAR_STORAGE_KEY = 'hollowgate.characters.sidebar-width';
const CHARACTERS_SIDEBAR_DEFAULT_WIDTH = 256;
const CHARACTERS_SIDEBAR_MIN_WIDTH = 192;
const CHARACTERS_DETAIL_MIN_WIDTH = 360;
const LEFT_SIDEBAR_WIDTH = 100;
const SESSION_RAIL_WIDTH = 80;
const NOTES_PANEL_VIEWPORT_GAP = 16;
const CHARACTERS_PANEL_VIEWPORT_GAP = 16;
const DICE_PANEL_VIEWPORT_GAP = 16;

function clampNotesPanelWidth(width: number, viewportWidth: number) {
  const maxWidth = Math.max(0, viewportWidth - LEFT_SIDEBAR_WIDTH - SESSION_RAIL_WIDTH - NOTES_PANEL_VIEWPORT_GAP);
  const minWidth = Math.min(NOTES_PANEL_MIN_WIDTH, maxWidth);
  return Math.min(Math.max(width, minWidth), maxWidth);
}

function clampChatPanelWidth(width: number, viewportWidth: number) {
  const maxWidth = Math.max(0, viewportWidth - LEFT_SIDEBAR_WIDTH - SESSION_RAIL_WIDTH - NOTES_PANEL_VIEWPORT_GAP);
  const minWidth = Math.min(CHAT_PANEL_MIN_WIDTH, maxWidth);
  return Math.min(Math.max(width, minWidth), maxWidth);
}

function clampCharactersPanelWidth(width: number, viewportWidth: number) {
  const maxWidth = Math.max(0, viewportWidth - LEFT_SIDEBAR_WIDTH - SESSION_RAIL_WIDTH - CHARACTERS_PANEL_VIEWPORT_GAP);
  const minWidth = Math.min(CHARACTERS_PANEL_MIN_WIDTH, maxWidth);
  return Math.min(Math.max(width, minWidth), maxWidth);
}

function clampDicePanelWidth(width: number, viewportWidth: number) {
  const maxWidth = Math.max(0, viewportWidth - LEFT_SIDEBAR_WIDTH - SESSION_RAIL_WIDTH - DICE_PANEL_VIEWPORT_GAP);
  const minWidth = Math.min(DICE_PANEL_MIN_WIDTH, maxWidth);
  return Math.min(Math.max(width, minWidth), maxWidth);
}

function clampCharactersSidebarWidth(width: number, panelWidth: number) {
  const maxWidth = Math.max(CHARACTERS_SIDEBAR_MIN_WIDTH, panelWidth - CHARACTERS_DETAIL_MIN_WIDTH);
  return Math.min(Math.max(width, CHARACTERS_SIDEBAR_MIN_WIDTH), maxWidth);
}

function readStoredNotesPanelWidth() {
  if (typeof window === 'undefined') return NOTES_PANEL_DEFAULT_WIDTH;
  try {
    const stored = window.localStorage.getItem(NOTES_PANEL_STORAGE_KEY);
    const parsed = stored === null ? NOTES_PANEL_DEFAULT_WIDTH : Number(stored);
    const candidate = Number.isFinite(parsed) ? parsed : NOTES_PANEL_DEFAULT_WIDTH;
    return clampNotesPanelWidth(candidate, window.innerWidth);
  } catch {
    return clampNotesPanelWidth(NOTES_PANEL_DEFAULT_WIDTH, window.innerWidth);
  }
}

function readStoredChatPanelWidth() {
  if (typeof window === 'undefined') return CHAT_PANEL_DEFAULT_WIDTH;
  try {
    const stored = window.localStorage.getItem(CHAT_PANEL_STORAGE_KEY);
    const parsed = stored === null ? CHAT_PANEL_DEFAULT_WIDTH : Number(stored);
    const candidate = Number.isFinite(parsed) ? parsed : CHAT_PANEL_DEFAULT_WIDTH;
    return clampChatPanelWidth(candidate, window.innerWidth);
  } catch {
    return clampChatPanelWidth(CHAT_PANEL_DEFAULT_WIDTH, window.innerWidth);
  }
}

function readStoredCharactersPanelWidth() {
  if (typeof window === 'undefined') return CHARACTERS_PANEL_DEFAULT_WIDTH;
  try {
    const stored = window.localStorage.getItem(CHARACTERS_PANEL_STORAGE_KEY);
    const parsed = stored === null ? CHARACTERS_PANEL_DEFAULT_WIDTH : Number(stored);
    const candidate = Number.isFinite(parsed) ? parsed : CHARACTERS_PANEL_DEFAULT_WIDTH;
    return clampCharactersPanelWidth(candidate, window.innerWidth);
  } catch {
    return clampCharactersPanelWidth(CHARACTERS_PANEL_DEFAULT_WIDTH, window.innerWidth);
  }
}

function readStoredDicePanelWidth() {
  if (typeof window === 'undefined') return DICE_PANEL_DEFAULT_WIDTH;
  try {
    const stored = window.localStorage.getItem(DICE_PANEL_STORAGE_KEY);
    const parsed = stored === null ? DICE_PANEL_DEFAULT_WIDTH : Number(stored);
    const candidate = Number.isFinite(parsed) ? parsed : DICE_PANEL_DEFAULT_WIDTH;
    return clampDicePanelWidth(candidate, window.innerWidth);
  } catch {
    return clampDicePanelWidth(DICE_PANEL_DEFAULT_WIDTH, window.innerWidth);
  }
}

function readStoredCharactersSidebarWidth() {
  if (typeof window === 'undefined') return CHARACTERS_SIDEBAR_DEFAULT_WIDTH;
  try {
    const stored = window.localStorage.getItem(CHARACTERS_SIDEBAR_STORAGE_KEY);
    if (stored === null) return CHARACTERS_SIDEBAR_DEFAULT_WIDTH;
    const parsed = Number(stored);
    return Number.isFinite(parsed) ? parsed : CHARACTERS_SIDEBAR_DEFAULT_WIDTH;
  } catch {
    return CHARACTERS_SIDEBAR_DEFAULT_WIDTH;
  }
}

interface SessionRightSidebarProps {
  // Comando esterno (da CampaignHome.tsx via App.tsx) per aprire il
  // pannello "Schede" con un'entita' specifica gia' selezionata - stesso
  // pannello che si apre premendo l'icona, non uno nuovo.
  openCharacterRequest?: SessionEntityOpenRequest | null;
}

export function SessionRightSidebar({ openCharacterRequest = null }: SessionRightSidebarProps) {
  const [openPanel, setOpenPanel] = useState<SessionPanelId | null>(null);
  useEffect(() => {
    const openNotePanel = (event: Event) => {
      const request = (event as CustomEvent<SessionNoteOpenRequest>).detail;
      if (!request?.noteId || request.deliver) return;
      setOpenPanel('notes');
      requestAnimationFrame(() => window.dispatchEvent(new CustomEvent<SessionNoteOpenRequest>(SESSION_NOTE_OPEN_EVENT, { detail: { ...request, deliver: true } })));
    };
    window.addEventListener(SESSION_NOTE_OPEN_EVENT, openNotePanel);
    return () => window.removeEventListener(SESSION_NOTE_OPEN_EVENT, openNotePanel);
  }, []);
  useEffect(() => {
    const openNotePicker = (event: Event) => {
      const request = (event as CustomEvent<SessionNotePickRequest>).detail;
      if (!request?.poiId || request.deliver) return;
      setOpenPanel('notes');
      requestAnimationFrame(() => window.dispatchEvent(new CustomEvent<SessionNotePickRequest>(SESSION_NOTE_PICK_EVENT, { detail: { ...request, deliver: true } })));
    };
    window.addEventListener(SESSION_NOTE_PICK_EVENT, openNotePicker);
    return () => window.removeEventListener(SESSION_NOTE_PICK_EVENT, openNotePicker);
  }, []);
  const notesPanelResizeRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);
  const chatPanelResizeRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);
  const charactersPanelResizeRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);
  const dicePanelResizeRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);
  const charactersSidebarResizeRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);
  const [notesPanelWidth, setNotesPanelWidth] = useState(readStoredNotesPanelWidth);
  const [chatPanelWidth, setChatPanelWidth] = useState(readStoredChatPanelWidth);
  const [charactersPanelWidth, setCharactersPanelWidth] = useState(readStoredCharactersPanelWidth);
  const [dicePanelWidth, setDicePanelWidth] = useState(readStoredDicePanelWidth);
  const [charactersSidebarWidth, setCharactersSidebarWidth] = useState(readStoredCharactersSidebarWidth);
  const [isResizingNotesPanel, setIsResizingNotesPanel] = useState(false);
  const [isResizingChatPanel, setIsResizingChatPanel] = useState(false);
  const [isResizingCharactersPanel, setIsResizingCharactersPanel] = useState(false);
  const [isResizingDicePanel, setIsResizingDicePanel] = useState(false);
  const [isResizingCharactersSidebar, setIsResizingCharactersSidebar] = useState(false);

  // Pallino "nuovi messaggi" sull'icona Chat.
  const { activeCampaign, activeCampaignId } = useCampaign();
  const { user } = useAuth();
  const isOwner = !!user && activeCampaign?.ownerId === user.id;
  const [chatUnread, setChatUnread] = useState(false);
  const [incomingChatMessage, setIncomingChatMessage] = useState<ChatMessage | null>(null);
  const [privateOpen, setPrivateOpen] = useState(false);
  const [privateMessages, setPrivateMessages] = useState<PrivateChatMessage[]>([]);
  const [, setPrivateSeenRevision] = useState(0);
  const cloudChat = selectedContentMode() === 'cloud';
  const privateUnread = !!user && privateMessages.some((message) => isPrivateChatUnread(message, user.id));

  // Rimane montato con la chat chiusa: gli arrivi privati accendono il
  // pallino senza passare dal broadcast condiviso della campagna.
  useEffect(() => {
    setPrivateMessages([]);
    if (!activeCampaignId || !user || !cloudChat) return;
    let cancelled = false;
    const merge = (incoming: PrivateChatMessage[]) => {
      if (!cancelled) setPrivateMessages((current) => mergePrivateMessages(current, incoming));
    };
    const refresh = () => {
      void loadPrivateChatInbox(activeCampaignId)
        .then((inbox) => {
          if (!cancelled) setPrivateMessages((current) => refreshPrivateInbox(current, inbox));
        })
        .catch(() => {
          /* Errore mostrato nel pannello chat. */
        });
    };
    const seen = () => setPrivateSeenRevision((value) => value + 1);
    const focus = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const unsubscribe = subscribePrivateChat(
      activeCampaignId,
      user.id,
      (message) => merge([message]),
      (ready) => {
        if (ready) refresh();
      },
    );
    refresh();
    window.addEventListener('hollowgate:private-chat-seen', seen);
    window.addEventListener('storage', seen);
    document.addEventListener('visibilitychange', focus);
    return () => {
      cancelled = true;
      unsubscribe();
      window.removeEventListener('hollowgate:private-chat-seen', seen);
      window.removeEventListener('storage', seen);
      document.removeEventListener('visibilitychange', focus);
    };
  }, [activeCampaignId, user?.id, cloudChat]);

  // All'ingresso in una campagna: se esiste una voce di chat (messaggio o
  // tiro, anche propri) piu' recente dell'ultimo visto, accendi il pallino
  // (copre anche cio' che e' arrivato con il browser chiuso).
  useEffect(() => {
    if (!activeCampaignId) return;
    let cancelled = false;
    setChatUnread(false);
    void loadLatestChatAt(activeCampaignId).then((latest) => {
      if (cancelled || !latest) return;
      const lastSeen = readChatLastSeen(activeCampaignId);
      if (!lastSeen || latest > lastSeen) setChatUnread(true);
    });
    return () => {
      cancelled = true;
    };
  }, [activeCampaignId]);

  // Aprire la chat spegne il pallino (i messaggi sono sotto gli occhi).
  useEffect(() => {
    if (openPanel === 'chat' && !privateOpen) setChatUnread(false);
  }, [openPanel, privateOpen]);

  // Tiro pubblico entrato nella timeline della chat (mio o di altri): pallino
  // se la chat e' chiusa — anche per i propri tiri, come la cronica tiri —
  // altrimenti il tiro e' gia' visibile e si marca solo il timestamp "visto".
  const handleRollIngested = useCallback(
    (serverCreatedAt: string | null) => {
      if (openPanel === 'chat' && !privateOpen) {
        if (serverCreatedAt && activeCampaignId) writeChatLastSeen(activeCampaignId, serverCreatedAt);
      } else {
        setChatUnread(true);
      }
    },
    [activeCampaignId, openPanel, privateOpen],
  );

  // Messaggi e allegati degli altri partecipanti in tempo reale: pallino se
  // la chat e' chiusa, aggiunta diretta alla timeline se e' aperta.
  useCampaignChannel(activeCampaignId, {
    onBroadcast: {
      chat_message: (message) => {
        const entry = message?.payload?.entry as ChatMessage | undefined;
        if (!entry || (entry.kind !== 'message' && entry.kind !== 'attachment')) return;
        if (user && entry.senderId === user.id) return;
        if (openPanel === 'chat' && !privateOpen) {
          writeChatLastSeen(activeCampaignId, entry.createdAt);
          setIncomingChatMessage(entry);
        } else {
          setChatUnread(true);
        }
      },
    },
  });

  const togglePanel = (id: SessionPanelId) => {
    setOpenPanel((prev) => (prev === id ? null : id));
  };

  useEffect(() => {
    if (!openCharacterRequest) return;
    setOpenPanel('characters');
  }, [openCharacterRequest?.requestId]);

  useEffect(() => {
    const clampToViewport = () => {
      setNotesPanelWidth((currentWidth) => clampNotesPanelWidth(currentWidth, window.innerWidth));
      setChatPanelWidth((currentWidth) => clampChatPanelWidth(currentWidth, window.innerWidth));
      setCharactersPanelWidth((currentWidth) => clampCharactersPanelWidth(currentWidth, window.innerWidth));
      setDicePanelWidth((currentWidth) => clampDicePanelWidth(currentWidth, window.innerWidth));
    };
    window.addEventListener('resize', clampToViewport);
    return () => window.removeEventListener('resize', clampToViewport);
  }, []);

  useEffect(() => {
    setCharactersSidebarWidth((currentWidth) => clampCharactersSidebarWidth(currentWidth, charactersPanelWidth));
  }, [charactersPanelWidth]);

  useEffect(() => {
    try {
      window.localStorage.setItem(NOTES_PANEL_STORAGE_KEY, String(Math.round(notesPanelWidth)));
    } catch {
      // Il resize continua a funzionare anche se lo storage locale e' bloccato.
    }
  }, [notesPanelWidth]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHAT_PANEL_STORAGE_KEY, String(Math.round(chatPanelWidth)));
    } catch {
      // Il resize continua a funzionare anche se lo storage locale e' bloccato.
    }
  }, [chatPanelWidth]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHARACTERS_PANEL_STORAGE_KEY, String(Math.round(charactersPanelWidth)));
    } catch {
      // Il resize continua a funzionare anche se lo storage locale e' bloccato.
    }
  }, [charactersPanelWidth]);

  useEffect(() => {
    try {
      window.localStorage.setItem(DICE_PANEL_STORAGE_KEY, String(Math.round(dicePanelWidth)));
    } catch {
      // Il resize continua a funzionare anche se lo storage locale e' bloccato.
    }
  }, [dicePanelWidth]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHARACTERS_SIDEBAR_STORAGE_KEY, String(Math.round(charactersSidebarWidth)));
    } catch {
      // Il resize continua a funzionare anche se lo storage locale e' bloccato.
    }
  }, [charactersSidebarWidth]);

  const handleNotesPanelResizePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    notesPanelResizeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: notesPanelWidth,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsResizingNotesPanel(true);
  };

  const handleNotesPanelResizePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const resize = notesPanelResizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    const requestedWidth = resize.startWidth + (resize.startX - event.clientX);
    setNotesPanelWidth(clampNotesPanelWidth(requestedWidth, window.innerWidth));
  };

  const finishNotesPanelResize = (event: React.PointerEvent<HTMLDivElement>) => {
    const resize = notesPanelResizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    notesPanelResizeRef.current = null;
    setIsResizingNotesPanel(false);
  };

  const handleChatPanelResizePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    chatPanelResizeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: chatPanelWidth,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsResizingChatPanel(true);
  };

  const handleChatPanelResizePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const resize = chatPanelResizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    const requestedWidth = resize.startWidth + (resize.startX - event.clientX);
    setChatPanelWidth(clampChatPanelWidth(requestedWidth, window.innerWidth));
  };

  const finishChatPanelResize = (event: React.PointerEvent<HTMLDivElement>) => {
    const resize = chatPanelResizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    chatPanelResizeRef.current = null;
    setIsResizingChatPanel(false);
  };

  const handleCharactersPanelResizePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    charactersPanelResizeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: charactersPanelWidth,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsResizingCharactersPanel(true);
  };

  const handleCharactersPanelResizePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const resize = charactersPanelResizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    const requestedWidth = resize.startWidth + (resize.startX - event.clientX);
    setCharactersPanelWidth(clampCharactersPanelWidth(requestedWidth, window.innerWidth));
  };

  const finishCharactersPanelResize = (event: React.PointerEvent<HTMLDivElement>) => {
    const resize = charactersPanelResizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    charactersPanelResizeRef.current = null;
    setIsResizingCharactersPanel(false);
  };

  const handleDicePanelResizePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    dicePanelResizeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: dicePanelWidth,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsResizingDicePanel(true);
  };

  const handleDicePanelResizePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const resize = dicePanelResizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    const requestedWidth = resize.startWidth + (resize.startX - event.clientX);
    setDicePanelWidth(clampDicePanelWidth(requestedWidth, window.innerWidth));
  };

  const finishDicePanelResize = (event: React.PointerEvent<HTMLDivElement>) => {
    const resize = dicePanelResizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dicePanelResizeRef.current = null;
    setIsResizingDicePanel(false);
  };

  const handleCharactersSidebarResizePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    charactersSidebarResizeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: charactersSidebarWidth,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsResizingCharactersSidebar(true);
  };

  const handleCharactersSidebarResizePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const resize = charactersSidebarResizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    const requestedWidth = resize.startWidth + (event.clientX - resize.startX);
    setCharactersSidebarWidth(clampCharactersSidebarWidth(requestedWidth, charactersPanelWidth));
  };

  const finishCharactersSidebarResize = (event: React.PointerEvent<HTMLDivElement>) => {
    const resize = charactersSidebarResizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    charactersSidebarResizeRef.current = null;
    setIsResizingCharactersSidebar(false);
  };

  const notesPanelResizeHandle = (
    <div
      data-note-panel-resizer="true"
      role="separator"
      aria-orientation="vertical"
      aria-label="Ridimensiona finestra note"
      aria-valuemin={NOTES_PANEL_MIN_WIDTH}
      aria-valuenow={Math.round(notesPanelWidth)}
      onPointerDown={handleNotesPanelResizePointerDown}
      onPointerMove={handleNotesPanelResizePointerMove}
      onPointerUp={finishNotesPanelResize}
      onPointerCancel={finishNotesPanelResize}
      onLostPointerCapture={() => {
        notesPanelResizeRef.current = null;
        setIsResizingNotesPanel(false);
      }}
      style={{ left: -4, width: 9, touchAction: 'none' }}
      className="group absolute inset-y-0 z-30 cursor-col-resize"
    >
      <div className={`pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-colors ${isResizingNotesPanel ? 'bg-[var(--dash-accent)]' : 'bg-transparent group-hover:bg-[var(--dash-accent)]'}`} />
    </div>
  );

  const chatPanelResizeHandle = (
    <div
      data-chat-panel-resizer="true"
      role="separator"
      aria-orientation="vertical"
      aria-label="Ridimensiona finestra chat"
      aria-valuemin={CHAT_PANEL_MIN_WIDTH}
      aria-valuenow={Math.round(chatPanelWidth)}
      onPointerDown={handleChatPanelResizePointerDown}
      onPointerMove={handleChatPanelResizePointerMove}
      onPointerUp={finishChatPanelResize}
      onPointerCancel={finishChatPanelResize}
      onLostPointerCapture={() => {
        chatPanelResizeRef.current = null;
        setIsResizingChatPanel(false);
      }}
      style={{ left: -4, width: 9, touchAction: 'none' }}
      className="group absolute inset-y-0 z-30 cursor-col-resize"
    >
      <div className={`pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-colors ${isResizingChatPanel ? 'bg-[var(--dash-accent)]' : 'bg-transparent group-hover:bg-[var(--dash-accent)]'}`} />
    </div>
  );

  const charactersPanelResizeHandle = (
    <div
      data-character-panel-resizer="true"
      role="separator"
      aria-orientation="vertical"
      aria-label="Ridimensiona finestra schede"
      aria-valuemin={CHARACTERS_PANEL_MIN_WIDTH}
      aria-valuenow={Math.round(charactersPanelWidth)}
      onPointerDown={handleCharactersPanelResizePointerDown}
      onPointerMove={handleCharactersPanelResizePointerMove}
      onPointerUp={finishCharactersPanelResize}
      onPointerCancel={finishCharactersPanelResize}
      onLostPointerCapture={() => {
        charactersPanelResizeRef.current = null;
        setIsResizingCharactersPanel(false);
      }}
      style={{ left: -4, width: 9, touchAction: 'none' }}
      className="group absolute inset-y-0 z-30 cursor-col-resize"
    >
      <div className={`pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-colors ${isResizingCharactersPanel ? 'bg-[var(--dash-accent)]' : 'bg-transparent group-hover:bg-[var(--dash-accent)]'}`} />
    </div>
  );

  const dicePanelResizeHandle = (
    <div
      data-dice-panel-resizer="true"
      role="separator"
      aria-orientation="vertical"
      aria-label="Ridimensiona finestra dadi"
      aria-valuemin={DICE_PANEL_MIN_WIDTH}
      aria-valuenow={Math.round(dicePanelWidth)}
      onPointerDown={handleDicePanelResizePointerDown}
      onPointerMove={handleDicePanelResizePointerMove}
      onPointerUp={finishDicePanelResize}
      onPointerCancel={finishDicePanelResize}
      onLostPointerCapture={() => {
        dicePanelResizeRef.current = null;
        setIsResizingDicePanel(false);
      }}
      style={{ left: -4, width: 9, touchAction: 'none' }}
      className="group absolute inset-y-0 z-30 cursor-col-resize"
    >
      <div className={`pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-colors ${isResizingDicePanel ? 'bg-[var(--dash-accent)]' : 'bg-transparent group-hover:bg-[var(--dash-accent)]'}`} />
    </div>
  );

  const charactersSidebarResizeHandle = (
    <div
      data-character-sidebar-resizer="true"
      role="separator"
      aria-orientation="vertical"
      aria-label="Ridimensiona lista schede"
      aria-valuemin={CHARACTERS_SIDEBAR_MIN_WIDTH}
      aria-valuenow={Math.round(charactersSidebarWidth)}
      onPointerDown={handleCharactersSidebarResizePointerDown}
      onPointerMove={handleCharactersSidebarResizePointerMove}
      onPointerUp={finishCharactersSidebarResize}
      onPointerCancel={finishCharactersSidebarResize}
      onLostPointerCapture={() => {
        charactersSidebarResizeRef.current = null;
        setIsResizingCharactersSidebar(false);
      }}
      style={{ left: charactersSidebarWidth - 4, width: 9, touchAction: 'none' }}
      className="group absolute inset-y-0 z-40 cursor-col-resize"
    >
      <div className={`pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-colors ${isResizingCharactersSidebar ? 'bg-[var(--dash-accent)]' : 'bg-transparent group-hover:bg-[var(--dash-accent)]'}`} />
    </div>
  );

  const resizablePanelOpen = openPanel === 'notes' || openPanel === 'chat' || openPanel === 'characters' || openPanel === 'dice';
  const activePanelWidth = openPanel === 'notes' ? notesPanelWidth : openPanel === 'chat' ? chatPanelWidth : openPanel === 'characters' ? charactersPanelWidth : openPanel === 'dice' ? dicePanelWidth : undefined;
  const activePanelResizeHandle = openPanel === 'notes' ? notesPanelResizeHandle : openPanel === 'chat' ? chatPanelResizeHandle : openPanel === 'characters' ? charactersPanelResizeHandle : openPanel === 'dice' ? dicePanelResizeHandle : undefined;

  return (
    <DiceSessionProvider onRollIngested={handleRollIngested}>
      <>
        <aside className="relative z-[950] flex h-full w-20 shrink-0 flex-col items-center gap-1 border-l border-[var(--dash-border)] bg-[var(--dash-sidebar-bg)] py-3">
          {(isOwner ? [...ICONS, ...GM_ICONS] : ICONS).map(({ id, label, icon: Icon, enabled }) => (
            <button key={id} type="button" disabled={!enabled} onClick={() => enabled && togglePanel(id)} aria-label={label} className={`flex w-full flex-col items-center gap-1 rounded-lg px-1 py-2 text-center text-[11px] transition-colors ${openPanel === id ? 'bg-[var(--dash-accent)] text-[var(--dash-text-strong)]' : enabled ? 'text-[var(--dash-text)] hover:bg-[var(--dash-surface-2)] hover:text-[var(--dash-text-strong)]' : 'text-[var(--dash-muted)] opacity-40 cursor-not-allowed'}`}>
              <span className="relative inline-flex">
                <Icon className="h-[18px] w-[18px]" />
                {id === 'chat' && (privateUnread || (chatUnread && (openPanel !== 'chat' || privateOpen))) && <span data-chat-unread aria-hidden="true" className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-[var(--dash-accent)] ring-1 ring-[var(--dash-sidebar-bg)]" />}
              </span>
              {label}
            </button>
          ))}
        </aside>

        <SlideOverPanel isOpen={openPanel !== null} onClose={() => setOpenPanel(null)} widthClassName={resizablePanelOpen ? 'max-w-none' : undefined} panelWidth={activePanelWidth} leftResizeHandle={activePanelResizeHandle}>
          {openPanel === 'chat' && <CampaignChatPanel incomingMessage={incomingChatMessage} onPrivateConversationChange={setPrivateOpen} />}
          {openPanel === 'characters' && (
            <div data-session-characters-resizable="true" className="relative h-full min-h-0 overflow-hidden" style={{ '--characters-list-width': `${charactersSidebarWidth}px` } as CSSProperties}>
              <SessionCharactersPanel initialSelection={openCharacterRequest} />
              {charactersSidebarResizeHandle}
            </div>
          )}
          {openPanel === 'notes' && <SessionNotesPanel />}
          {openPanel === 'dice' && <SessionDicePanel />}
          {openPanel === 'encounters' && isOwner && (
            <div className="h-full overflow-y-auto p-6">
              <SceneEncounterManager />
            </div>
          )}
          {openPanel === 'combat' && isOwner && (
            <div className="h-full overflow-y-auto p-6">
              <CombatTracker />
            </div>
          )}
        </SlideOverPanel>

        <DiceRollHistoryDrawer />
      </>
    </DiceSessionProvider>
  );
}
