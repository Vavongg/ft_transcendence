import { useState, useEffect, useRef, type FormEvent } from 'react'
import { io, type Socket } from 'socket.io-client'
import { useLobbySocket } from '../context/lobbySocket.ts'

type Message = { id: number; sender: string; content: string; createdAt: string }
type ChatTab = 'general' | 'room' | 'dm';
type currentTab = { roomId?: string; tab: ChatTab };

// Conteneur du panneau de chat latéral.
export default function ChatPanel() {
  const { room } = useLobbySocket();
  const roomId = room?.roomId;
  const [currentTab, setCurrentTab] = useState<currentTab>({tab: 'general'});

  let activeTab: ChatTab;
  if (currentTab.roomId === roomId) {
    activeTab = currentTab.tab;
  }
  else if (roomId) {
    activeTab = 'room';
  }
  else {
    activeTab = 'general';
  }

  const selectTab = (tab: ChatTab) => {
    setCurrentTab({ roomId, tab });
  };

  return (
    <aside className="flex h-full min-h-0 w-75 shrink-0 flex-col rounded border-l border-white/10 bg-black/40 p-4 text-sm">
      <div role="tablist" aria-label="Chats" className="mb-3 flex gap-1">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'general'}
          onClick={() => selectTab('general')}
          className={`flex-1 rounded px-2 py-1 ${
            activeTab === 'general' ? 'bg-black/35 text-white' : 'bg-white/10 text-white/75'
          }`}
        >
          <strong>General</strong>
        </button>

        {room && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'room'}
            onClick={() => selectTab('room')}
            className={`flex-1 rounded px-2 py-1 ${
            activeTab === 'room' ? 'bg-black/35 text-white' : 'bg-white/10 text-white/75'
          }`}
          >
            <strong>Room</strong>
          </button>
        )}

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'dm'}
          onClick={() => selectTab('dm')}
          className={`flex-1 rounded px-2 py-1 ${
            activeTab === 'dm' ? 'bg-black/35 text-white' : 'bg-white/10 text-white/75'
          }`}
        >
          <strong>DM</strong>
        </button>
      </div>

      <div className={activeTab === 'general' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
        <GeneralChat />
      </div>
      {room && (
        <div className={activeTab === 'room' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
          <RoomChat />
        </div>
      )}

      {activeTab === 'dm' && (
        <div className="flex min-h-0 flex-1 items-center justify-center text-center text-white/50">
          Les messages privés arrivent dans un prochain lot.
        </div>
      )}
    </aside>
  )
}

function RoomChat(){
  const { room, socket } = useLobbySocket();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };
  useEffect(() => {
        scrollToBottom();
  }, [room?.messages.length]);

  useEffect(() => {
    if (!socket) {
      return;
    }
    const onError = (err: { message: string }) => setError(err.message);
    socket.on('room:chat:error',  onError);
    return () => {
      socket.off('room:chat:error', onError);
    };
  }, [socket]);

  if (!room) {
    return null;
  }

  const handleRoomMessage = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content || !socket) { //continue de discuter meme a la fin du match
      return;
    }
    socket.emit('room:chat:send', { content });
    setDraft('');
    setError('');
  };

  return(
    <div className="flex h-full min-h-0 flex-col">
      <div className="my-4 min-h-0 flex-1 space-y-3 overflow-y-auto">
        {room.messages.map((message) => (
            <p key={message.id}>
              <strong>{message.sender} :</strong> {message.content}
            </p>
          )
        )}
      </div>
      {error && <p className="mb-2 text-red-400">{error}</p>}
      <form className="flex gap-2" onSubmit={handleRoomMessage}>
        <input
          aria-label="Room Chat"
          className="min-w-0 flex-1 rounded bg-white/10 p-2"
          placeholder="Room message..."
          onChange={(event) => setDraft(event.target.value)}
          value={draft}
          maxLength={1000}
        />
        <button
          type="submit"
          disabled={!socket || !draft.trim()}
          className="rounded bg-white/10 px-3 py-2"
        >
          →
        </button>
      </form>
    </div>
  )
}

// Gère les messages de démonstration et le brouillon du chat général.
 function GeneralChat() {
    const [messages, setMessages] = useState<Message[]>([]);
    const [notification, setNotification] = useState<string | null>(null);
    const [draft, setDraft] = useState('');
    const [error, setError] = useState('');
    const [connected, setConnected] = useState(false);
    const socketRef = useRef<Socket | null>(null);

    //pour qu'on ramene tjr l'utilisateur au bas du chat s'il y a un new msg
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };
    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    useEffect(() => {
      if (!notification) {
        return;
      }
      const timer = window.setTimeout(() => {setNotification(null);}, 30000); // 60 000 ms = 1 minute
      return () => {
        window.clearTimeout(timer);
      };
    }, [notification]);

    // TMP TESTER
    useEffect(() => {
        const socket = io({ withCredentials: true });
        socketRef.current = socket;
        //if (import.meta.env.DEV) Object.assign(window, { socket }); // [ DEBUG ] rendre le socket accessible sur la console du navigateur

        socket.on('connect', () => setConnected(true));
        socket.on('disconnect', () => setConnected(false));
        socket.on('connect_error', () => setConnected(false));
        socket.on('chat:history', (history: Message[]) => setMessages(history));
        socket.on('chat:notification', (message: string) => {
          setNotification(message);
        });
        socket.on('chat:message', (message: Message) => {
          setMessages((current) => [...current, message]);
        });
        socket.on('chat:error', (err: { message: string }) => setError(err.message));
        socket.on('exception', () => setError('Message invalide'));
        socket.on('session:replaced', () => {
          setError('Your account has been signed in from another location.');
          setConnected(false);
        });
        return () => { 
            socket.disconnect();
            socketRef.current = null;
        };
    }, []); // le [] dit a React de ne pas relancer ce bloc meme si l'user tape du texte

    // Ajoute les messages à l'état local ; msg enregistré dans le backend via Gateway
    const handleSendMessage = (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault(); //evite que ca refresh apres chaque new msg
        const content = draft.trim();
        if (!content)
            return;
        socketRef.current?.emit('chat:send', { content });
        setDraft('')
        setError('');
    };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="my-4 min-h-0 flex-1 space-y-3 overflow-y-auto">
        {messages.map((message) => (
            <p key={message.id}>
              <strong>{message.sender} :</strong> {message.content}
            </p>
        ))}
        {notification && (
          <p className="mb-2 text-xs text-white/60">{notification}</p>
        )}
        <div ref={messagesEndRef}/>
      </div >
      {error && <p className="mb-2 text-red-400">{error}</p>}
      <form className="flex gap-2" onSubmit={handleSendMessage}>
        <input
          aria-label="General Chat"
          className="min-w-0 flex-1 rounded bg-white/10 p-2"
          placeholder="General message..."
          onChange={(e) => setDraft(e.target.value)}
          value = {draft}
          maxLength={1000}
        />
        <button type="submit" disabled={!connected || !draft.trim()} className="rounded bg-white/10 px-3 py-2">
          →
        </button>
      </form>
    </div>
  )
}
