import { useEffect, useState } from "react";
import {
  Bot,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Terminal,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type { SessionInfo, SessionMessage } from "@/lib/api";
import { timeAgo } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Markdown } from "@/components/Markdown";

function MessageBubble({ msg }: { msg: SessionMessage }) {
  const ROLE_STYLES: Record<string, { bg: string; text: string; label: string }> = {
    user: { bg: "bg-primary/10", text: "text-primary", label: "User" },
    assistant: { bg: "bg-success/10", text: "text-success", label: "Assistant" },
    system: { bg: "bg-muted", text: "text-muted-foreground", label: "System" },
    tool: { bg: "bg-warning/10", text: "text-warning", label: msg.tool_name ?? "Tool" },
  };

  const style = ROLE_STYLES[msg.role] ?? ROLE_STYLES.system;

  return (
    <div className={`${style.bg} p-3`}>
      <div className="flex items-center gap-2 mb-1">
        <span className={`text-xs font-semibold ${style.text}`}>{style.label}</span>
        {msg.timestamp && (
          <span className="text-[10px] text-muted-foreground">{timeAgo(msg.timestamp)}</span>
        )}
      </div>
      {msg.content && (
        msg.role === "system"
          ? <div className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">{msg.content}</div>
          : <Markdown content={msg.content} />
      )}
      {msg.tool_calls && msg.tool_calls.length > 0 && (
        <div className="mt-2 flex flex-col gap-1">
          {msg.tool_calls.map((tc) => (
            <div key={tc.id} className="border border-warning/20 bg-warning/5 px-2 py-1">
              <span className="text-xs font-mono-ui text-warning font-medium">{tc.function.name}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SessionChatView({ session }: { session: SessionInfo }) {
  const [messages, setMessages] = useState<SessionMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setMessages([]);
    api
      .getSessionMessages(session.id)
      .then((resp) => setMessages(resp.messages))
      .catch((err) => setError(String(err)))
      .finally(() => setLoading(false));
  }, [session.id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="py-8 text-center text-sm text-destructive">{error}</div>
    );
  }

  return (
    <div className="flex flex-col gap-3 max-h-[600px] overflow-y-auto pr-2">
      {messages.length === 0 ? (
        <div className="py-8 text-center text-sm text-muted-foreground">No messages in this session</div>
      ) : (
        messages.map((msg, i) => (
          <MessageBubble key={i} msg={msg} />
        ))
      )}
    </div>
  );
}

export default function ChatPage() {
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [activeSession, setActiveSession] = useState<SessionInfo | null>(null);
  const [search, setSearch] = useState("");

  const loadSessions = () => {
    api
      .getSessions(50, 0)
      .then((resp) => {
        setSessions(resp.sessions);
        // Auto-select most recent active session if none selected
        if (!activeSession) {
          const mostRecent = resp.sessions.find((s) => s.is_active) ?? resp.sessions[0];
          if (mostRecent) setActiveSession(mostRecent);
        }
      })
      .catch(() => {})
  };

  useEffect(() => {
    loadSessions();
    const interval = setInterval(loadSessions, 10000);
    return () => clearInterval(interval);
  }, []);

  // Update active session if it disappears (e.g. ended)
  useEffect(() => {
    if (activeSession && !sessions.find((s) => s.id === activeSession.id)) {
      const mostRecent = sessions[0];
      setActiveSession(mostRecent ?? null);
    }
  }, [sessions, activeSession]);

  const filteredSessions = search.trim()
    ? sessions.filter(
        (s) =>
          (s.title ?? "").toLowerCase().includes(search.toLowerCase()) ||
          (s.preview ?? "").toLowerCase().includes(search.toLowerCase()) ||
          (s.model ?? "").toLowerCase().includes(search.toLowerCase())
      )
    : sessions;

  const activeAgents = sessions.filter((s) => s.is_active);

  return (
    <div className="flex flex-col gap-4 h-[calc(100vh-8rem)]">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-muted-foreground" />
          <h1 className="text-base font-semibold">Chat</h1>
          {activeAgents.length > 0 && (
            <Badge variant="success" className="text-[10px]">
              <span className="mr-1 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
              {activeAgents.length} active
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs gap-1.5"
            onClick={loadSessions}
          >
            <RefreshCw className="h-3 w-3" />
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs gap-1.5"
            onClick={() => {
              // In a full implementation, this would open a new chat session
              // For now, this is a placeholder for the "new chat" action
            }}
          >
            <Plus className="h-3 w-3" />
            New Chat
          </Button>
        </div>
      </div>

      {/* Two-column layout: session list + chat view */}
      <div className="flex flex-col lg:flex-row gap-4 flex-1 min-h-0">
        {/* Session list */}
        <div className="lg:w-72 shrink-0 flex flex-col gap-2">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search sessions..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 pr-7 h-8 text-xs"
            />
            {search && (
              <button
                type="button"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                onClick={() => setSearch("")}
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Active sessions section */}
          {activeAgents.length > 0 && (
            <div>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1 px-1">Active</p>
              <div className="flex flex-col gap-1">
                {activeAgents.map((s) => (
                  <SessionListItem
                    key={s.id}
                    session={s}
                    isActive={activeSession?.id === s.id}
                    onClick={() => setActiveSession(s)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* All sessions */}
          <div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1 px-1">
              {search ? "Search Results" : "Recent"}
            </p>
            <div className="flex flex-col gap-1 max-h-[400px] overflow-y-auto">
              {filteredSessions
                .filter((s) => !s.is_active || !search)
                .slice(0, search ? 50 : 20)
                .map((s) => (
                  <SessionListItem
                    key={s.id}
                    session={s}
                    isActive={activeSession?.id === s.id}
                    onClick={() => setActiveSession(s)}
                  />
                ))}
            </div>
          </div>
        </div>

        {/* Chat view */}
        <div className="flex-1 min-h-0 flex flex-col">
          {activeSession ? (
            <Card className="flex-1 flex flex-col min-h-0">
              {/* Chat header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  {activeSession.is_active ? (
                    <span className="inline-block h-2 w-2 rounded-full bg-success animate-pulse shrink-0" />
                  ) : (
                    <Bot className="h-4 w-4 text-muted-foreground shrink-0" />
                  )}
                  <span className="text-sm font-medium truncate">
                    {activeSession.title ?? activeSession.preview?.slice(0, 50) ?? "Chat"}
                  </span>
                  <Badge variant="outline" className="text-[10px] shrink-0">
                    {activeSession.source ?? "local"}
                  </Badge>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground shrink-0">
                  <span className="font-mono-ui">{(activeSession.model ?? "?").split("/").pop()}</span>
                  <span>·</span>
                  <span>{activeSession.message_count} msgs</span>
                  <span>·</span>
                  <span>{timeAgo(activeSession.last_active)}</span>
                </div>
              </div>

              {/* Messages */}
              <CardContent className="flex-1 min-h-0 overflow-hidden">
                <SessionChatView session={activeSession} />
              </CardContent>
            </Card>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center border border-border">
              <MessageSquare className="h-10 w-10 text-muted-foreground mb-3 opacity-30" />
              <p className="text-sm text-muted-foreground">Select a session to view</p>
              <p className="text-xs text-muted-foreground/60 mt-1">Or start a new conversation</p>
              <Button
                variant="outline"
                className="mt-4 gap-2 h-8 text-xs"
                onClick={() => {}}
              >
                <Terminal className="h-3 w-3" />
                Open in terminal
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SessionListItem({
  session,
  isActive,
  onClick,
}: {
  session: SessionInfo;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left p-2 border transition-colors ${
        isActive
          ? "border-primary/30 bg-primary/5"
          : "border-border hover:bg-secondary/30"
      }`}
    >
      <div className="flex items-center gap-2 mb-0.5">
        {session.is_active ? (
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-success animate-pulse shrink-0" />
        ) : (
          <Bot className="h-3 w-3 text-muted-foreground shrink-0" />
        )}
        <span className={`text-xs truncate ${session.title ? "font-medium" : "text-muted-foreground italic"}`}>
          {session.title ?? session.preview?.slice(0, 40) ?? "Untitled"}
        </span>
      </div>
      <div className="flex items-center gap-1 text-[10px] text-muted-foreground pl-3.5">
        <span className="truncate font-mono-ui">{(session.model ?? "?").split("/").pop()}</span>
        <span>·</span>
        <span>{session.message_count} msgs</span>
        <span>·</span>
        <span>{timeAgo(session.last_active)}</span>
      </div>
    </button>
  );
}
