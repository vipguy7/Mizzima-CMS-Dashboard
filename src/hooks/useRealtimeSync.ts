import { useEffect, useRef, useState } from 'react';
import { auth } from '../firebase';
import { ActivePresenceUser, LivePushToast, MemberRole } from '../types/cms';

interface UseRealtimeSyncOptions {
  workspaceId: string | null;
  displayName: string;
  role: MemberRole;
  browserPushEnabled: boolean;
  onSchedulerTick?: () => void;
}

export function useRealtimeSync({
  workspaceId,
  displayName,
  role,
  browserPushEnabled,
  onSchedulerTick,
}: UseRealtimeSyncOptions) {
  const [wsConnected, setWsConnected] = useState(false);
  const [activeUsers, setActiveUsers] = useState<ActivePresenceUser[]>([]);
  const [toasts, setToasts] = useState<LivePushToast[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const tickCallbackRef = useRef(onSchedulerTick);
  tickCallbackRef.current = onSchedulerTick;

  const browserPushRef = useRef(browserPushEnabled);
  browserPushRef.current = browserPushEnabled;

  useEffect(() => {
    if (!workspaceId || !auth.currentUser) return;
    let isCancelled = false;
    let reconnectTimer: number | null = null;

    async function connect() {
      const user = auth.currentUser;
      if (!user || isCancelled || !workspaceId) return;
      try {
        const token = await user.getIdToken();
        if (isCancelled) return;
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const url = new URL(`${protocol}//${window.location.host}/ws`);
        url.searchParams.set('token', token);
        url.searchParams.set('workspaceId', workspaceId);
        url.searchParams.set('role', role);
        url.searchParams.set('displayName', displayName);

        const socket = new WebSocket(url.toString());
        wsRef.current = socket;

        socket.onopen = () => {
          if (!isCancelled) setWsConnected(true);
        };

        socket.onmessage = (event) => {
          try {
            const parsed = JSON.parse(String(event.data)) as {
              event: string;
              payload: Record<string, unknown>;
              timestamp: string;
            };

            if (parsed.event === 'presence:update') {
              const users = (parsed.payload.activeUsers as ActivePresenceUser[]) || [];
              setActiveUsers(users);
            } else if (parsed.event === 'notification:push') {
              const message = String(parsed.payload.message || '');
              const eventType = String(parsed.payload.eventType || 'sync_alert');
              const actorName = String(parsed.payload.actorName || 'Team Update');
              const toastId = String(parsed.payload.id || Date.now());

              const toast: LivePushToast = {
                id: toastId,
                title: `${actorName} · Cross-Platform Sync`,
                message,
                type: eventType,
                timestamp: parsed.timestamp,
              };

              setToasts((prev) => [toast, ...prev].slice(0, 4));
              window.setTimeout(() => {
                setToasts((prev) => prev.filter((t) => t.id !== toastId));
              }, 5500);

              if (
                browserPushRef.current &&
                typeof Notification !== 'undefined' &&
                Notification.permission === 'granted'
              ) {
                new Notification('Cadence Studio Team Alert', { body: message });
              }
            } else if (parsed.event === 'scheduler:tick') {
              tickCallbackRef.current?.();
            }
          } catch {
            // Ignore unparseable frames
          }
        };

        socket.onclose = () => {
          if (!isCancelled) {
            setWsConnected(false);
            reconnectTimer = window.setTimeout(connect, 4000);
          }
        };

        socket.onerror = () => {
          socket.close();
        };
      } catch {
        if (!isCancelled) {
          reconnectTimer = window.setTimeout(connect, 5000);
        }
      }
    }

    void connect();

    return () => {
      isCancelled = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [workspaceId, displayName]);

  useEffect(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'role:ping', role }));
    }
  }, [role]);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return { wsConnected, activeUsers, toasts, dismissToast };
}
