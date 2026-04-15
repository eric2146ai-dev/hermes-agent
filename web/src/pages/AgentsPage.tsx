import { useEffect, useState, useRef, useCallback } from "react";
import {
  Activity,
  Bot,
  Cpu,
  Hash,
  MessageSquare,
  Radio,
  RefreshCw,
  Shield,
  Zap,
} from "lucide-react";
import { api } from "@/lib/api";
import type { SessionInfo } from "@/lib/api";
import { timeAgo } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface AgentStats {
  session: SessionInfo;
  tools: Set<string>;
}

function LiveDot() {
  return (
    <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-success" />
  );
}

function AgentCard({ agent }: { agent: AgentStats }) {
  const { session, tools } = agent;
  const toolList = Array.from(tools);

  return (
    <Card className={session.is_active ? "border-success/30" : "opacity-75"}>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div className="flex items-center gap-2">
          <Bot className={`h-4 w-4 ${session.is_active ? "text-success" : "text-muted-foreground"}`} />
          <CardTitle className="text-sm font-medium truncate max-w-[200px]">
            {session.title ?? session.preview?.slice(0, 40) ?? "Untitled"}
          </CardTitle>
          {session.is_active && (
            <Badge variant="success" className="text-[10px] shrink-0 gap-1">
              <LiveDot />
              live
            </Badge>
          )}
        </div>
        <Badge variant="outline" className="text-[10px] shrink-0">
          {session.source ?? "local"}
        </Badge>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center gap-2 text-xs">
          <Cpu className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          <span className="text-muted-foreground font-mono-ui truncate">
            {(session.model ?? "unknown").split("/").pop()}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <StatPill icon={MessageSquare} label="Msgs" value={session.message_count} />
          <StatPill icon={Zap} label="Tools" value={session.tool_call_count} />
          <StatPill icon={Hash} label="In" value={session.input_tokens} />
          <StatPill icon={Activity} label="Out" value={session.output_tokens} />
        </div>

        {toolList.length > 0 && (
          <div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1.5">Tools used</p>
            <div className="flex flex-wrap gap-1">
              {toolList.slice(0, 6).map((tool) => (
                <span
                  key={tool}
                  className="inline-block border border-border px-1.5 py-0.5 text-[10px] font-mono-ui text-muted-foreground"
                >
                  {tool}
                </span>
              ))}
              {toolList.length > 6 && (
                <span className="inline-block text-[10px] text-muted-foreground">
                  +{toolList.length - 6} more
                </span>
              )}
            </div>
          </div>
        )}

        <div className="text-[10px] text-muted-foreground">
          {session.is_active ? (
            <span className="text-success">Active now</span>
          ) : (
            <span>Last active: {timeAgo(session.last_active)}</span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function StatPill({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value: number;
}) {
  return (
    <div className="flex items-center gap-1.5 border border-border px-2 py-1">
      <Icon className="h-3 w-3 text-muted-foreground shrink-0" />
      <span className="text-[10px] text-muted-foreground">{label}</span>
      <span className="text-[10px] font-semibold ml-auto font-mono-ui">{value.toLocaleString()}</span>
    </div>
  );
}

export default function AgentsPage() {
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [toolMap, setToolMap] = useState<Record<string, Set<string>>>({});
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<"live" | "stale" | "error">("live");
  const [refreshing, setRefreshing] = useState(false);
  const [flashCard, setFlashCard] = useState(false);
  const prevActiveCount = useRef(0);
  const loadKey = useRef(0);

  const load = useCallback(async () => {
    try {
      const sessionsResp = await api.getSessions(50, 0);
      const newSessions = sessionsResp.sessions;

      const newActiveCount = newSessions.filter((s) => s.is_active).length;
      if (newActiveCount !== prevActiveCount.current) {
        prevActiveCount.current = newActiveCount;
        setFlashCard(true);
        setTimeout(() => setFlashCard(false), 600);
      }

      setSessions(newSessions);
      setLastUpdated(Date.now());
      setConnectionStatus("live");
      setLoading(false);
      setRefreshing(false);

      const active = newSessions.filter((s) => s.is_active);
      const toolResults: Record<string, Set<string>> = {};
      await Promise.all(
        active.map(async (s) => {
          try {
            const resp = await api.getSessionMessages(s.id);
            const toolNames = new Set<string>();
            for (const msg of resp.messages) {
              if (msg.tool_calls) {
                for (const tc of msg.tool_calls) {
                  toolNames.add(tc.function.name);
                }
              }
              if (msg.tool_name) toolNames.add(msg.tool_name);
            }
            toolResults[s.id] = toolNames;
          } catch {
            toolResults[s.id] = new Set();
          }
        })
      );
      setToolMap((prev) => ({ ...prev, ...toolResults }));
    } catch {
      setConnectionStatus("error");
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    const interval = setInterval(load, 5000);
    return () => clearInterval(interval);
  }, [load]);

  const handleRefresh = () => {
    setRefreshing(true);
    setConnectionStatus("stale");
    loadKey.current += 1;
    load();
  };

  if (loading && !sessions.length) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3">
        <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Connecting to agent gateway...</p>
      </div>
    );
  }

  const activeAgents = sessions
    .filter((s) => s.is_active)
    .map((s) => ({ session: s, tools: toolMap[s.id] ?? new Set() }));

  const totalInputTokens = sessions.reduce((sum, s) => sum + s.input_tokens, 0);
  const totalOutputTokens = sessions.reduce((sum, s) => sum + s.output_tokens, 0);
  const totalToolCalls = sessions.reduce((sum, s) => sum + s.tool_call_count, 0);

  return (
    <div className="flex flex-col gap-5">
      {/* Header row with live status + refresh */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Radio
            className={`h-4 w-4 ${
              connectionStatus === "live" ? "text-success" : connectionStatus === "stale" ? "text-warning" : "text-destructive"
            }`}
          />
          <span className="text-xs text-muted-foreground">
            {connectionStatus === "live" && lastUpdated ? `Updated ${timeAgo(lastUpdated)}` : ""}
            {connectionStatus === "stale" && "Refreshing..."}
            {connectionStatus === "error" && "Connection lost — retrying automatically"}
          </span>
        </div>
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Summary stats */}
      <div className={`grid gap-4 sm:grid-cols-4 transition-all duration-300 ${flashCard ? "opacity-80" : "opacity-100"}`}>
        <Card className={`${flashCard ? "ring-1 ring-success/60" : ""}`}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Bot className="h-4 w-4 text-success" />
              Active Agents
            </CardTitle>
            {activeAgents.length > 0 && <LiveDot />}
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{activeAgents.length}</div>
            <p className="text-[10px] text-muted-foreground mt-0.5">right now</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Sessions</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{sessions.length}</div>
            <p className="text-[10px] text-muted-foreground mt-0.5">total</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Tool Calls</CardTitle>
            <Zap className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{totalToolCalls.toLocaleString()}</div>
            <p className="text-[10px] text-muted-foreground mt-0.5">all time</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Tokens</CardTitle>
            <Shield className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">
              {(totalInputTokens + totalOutputTokens).toLocaleString()}
            </div>
            <p className="text-[10px] text-muted-foreground mt-0.5">in + out</p>
          </CardContent>
        </Card>
      </div>

      {/* Active agents */}
      {activeAgents.length > 0 ? (
        <>
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-success" />
            <h2 className="text-sm font-semibold">Active Agents</h2>
            <Badge variant="success" className="text-[10px]">{activeAgents.length}</Badge>
            <span className="text-[10px] text-muted-foreground ml-1">updating every 5s</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {activeAgents.map((agent) => (
              <AgentCard key={agent.session.id} agent={agent} />
            ))}
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center justify-center py-16 border border-border">
          <Bot className="h-8 w-8 text-muted-foreground mb-3 opacity-40" />
          <p className="text-sm text-muted-foreground">No active agents right now</p>
          <p className="text-xs text-muted-foreground/60 mt-1">Waiting for a session to start...</p>
        </div>
      )}

      {/* Recent sessions */}
      {sessions.filter((s) => !s.is_active).length > 0 && (
        <>
          <div className="flex items-center gap-2 mt-2">
            <Activity className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">Recent Sessions</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sessions
              .filter((s) => !s.is_active)
              .slice(0, 9)
              .map((s) => (
                <AgentCard key={s.id} agent={{ session: s, tools: toolMap[s.id] ?? new Set() }} />
              ))}
          </div>
        </>
      )}
    </div>
  );
}
