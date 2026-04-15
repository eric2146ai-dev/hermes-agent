import { useEffect, useState } from "react";
import {
  Activity,
  Bot,
  Cpu,
  Hash,
  MessageSquare,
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

function AgentCard({ agent }: { agent: AgentStats }) {
  const { session, tools } = agent;
  const toolList = Array.from(tools);

  return (
    <Card className={session.is_active ? "border-success/30" : ""}>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div className="flex items-center gap-2">
          <Bot className={`h-4 w-4 ${session.is_active ? "text-success" : "text-muted-foreground"}`} />
          <CardTitle className="text-sm font-medium truncate max-w-[200px]">
            {session.title ?? session.preview?.slice(0, 40) ?? "Untitled"}
          </CardTitle>
          {session.is_active && (
            <Badge variant="success" className="text-[10px] shrink-0">
              <span className="mr-1 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
              live
            </Badge>
          )}
        </div>
        <Badge variant="outline" className="text-[10px] shrink-0">
          {session.source ?? "local"}
        </Badge>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {/* Model */}
        <div className="flex items-center gap-2 text-xs">
          <Cpu className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          <span className="text-muted-foreground font-mono-ui truncate">
            {(session.model ?? "unknown").split("/").pop()}
          </span>
        </div>

        {/* Stats grid */}
        <div className="grid grid-cols-2 gap-2">
          <StatPill icon={MessageSquare} label="Messages" value={session.message_count} />
          <StatPill icon={Zap} label="Tools" value={session.tool_call_count} />
          <StatPill icon={Hash} label="In Tokens" value={session.input_tokens} />
          <StatPill icon={Activity} label="Out Tokens" value={session.output_tokens} />
        </div>

        {/* Active tools */}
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

        {/* Last active */}
        <div className="text-[10px] text-muted-foreground">
          Last active: {timeAgo(session.last_active)}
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

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const sessionsResp = await api.getSessions(50, 0);
        setSessions(sessionsResp.sessions);

        // Fetch tool info for all sessions in parallel
        const active = sessionsResp.sessions.filter((s) => s.is_active);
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
        setToolMap(toolResults);
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    };
    load();
    const interval = setInterval(load, 8000);
    return () => clearInterval(interval);
  }, []);

  const activeAgents = sessions
    .filter((s) => s.is_active)
    .map((s) => ({ session: s, tools: toolMap[s.id] ?? new Set() }));

  const totalInputTokens = sessions.reduce((sum, s) => sum + s.input_tokens, 0);
  const totalOutputTokens = sessions.reduce((sum, s) => sum + s.output_tokens, 0);
  const totalToolCalls = sessions.reduce((sum, s) => sum + s.tool_call_count, 0);

  if (loading && !sessions.length) {
    return (
      <div className="flex items-center justify-center py-24">
        <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Summary stats */}
      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Agents</CardTitle>
            <Bot className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeAgents.length}</div>
            <p className="text-[10px] text-muted-foreground mt-0.5">active now</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Sessions</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{sessions.length}</div>
            <p className="text-[10px] text-muted-foreground mt-0.5">all time</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Tool Calls</CardTitle>
            <Zap className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalToolCalls.toLocaleString()}</div>
            <p className="text-[10px] text-muted-foreground mt-0.5">across all sessions</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Tokens</CardTitle>
            <Shield className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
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
          <p className="text-sm text-muted-foreground">No active agents</p>
          <p className="text-xs text-muted-foreground/60 mt-1">Start a conversation to see agents here</p>
        </div>
      )}

      {/* Recent sessions */}
      {sessions.filter((s) => !s.is_active).length > 0 && (
        <>
          <div className="flex items-center gap-2 mt-4">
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
