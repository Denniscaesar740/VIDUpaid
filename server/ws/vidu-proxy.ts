import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { env, isViduConfigured, logger } from '../config/env.ts';
import {
  deductUserCredits,
  logUsageSummaryTransaction,
  resolveApiKeyForVidu,
} from '../services/auth.service.ts';

export function attachViduWebSocketProxy(server: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws/vidu' });

  wss.on('connection', async (clientWs, req) => {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    const liveId = reqUrl.searchParams.get('live_id')?.trim();
    const mode = reqUrl.searchParams.get('mode')?.trim() || 'avatar';
    const clientSecret = reqUrl.searchParams.get('client_secret')?.trim();
    const apiKeyOverride = reqUrl.searchParams.get('api_key')?.trim();
    const sessionToken = reqUrl.searchParams.get('auth_token')?.trim();

    if (!liveId) {
      clientWs.close(1008, 'Missing live_id query parameter');
      return;
    }

    const resolved = await resolveApiKeyForVidu(apiKeyOverride, sessionToken);
    if (!resolved.ok) {
      clientWs.close(1008, resolved.error.slice(0, 120));
      return;
    }

    const effectiveApiKey = resolved.effectiveApiKey || (isViduConfigured() ? env.VIDU_API_KEY.trim() : '');
    if (!effectiveApiKey) {
      clientWs.close(1011, 'VIDU_API_KEY is not configured on the server');
      return;
    }

    const baseWsOrigin = new URL(env.VIDU_WS_URL).origin;
    const secretQuery = clientSecret ? `client_secret=${encodeURIComponent(clientSecret)}` : '';
    const upstreamUrl =
      mode === 'editing'
        ? `${baseWsOrigin}/live/s_editing/realtime/${encodeURIComponent(liveId)}/stream${secretQuery ? `?${secretQuery}` : ''}`
        : `${env.VIDU_WS_URL}?live_id=${encodeURIComponent(liveId)}${secretQuery ? `&${secretQuery}` : ''}`;
    logger.info('ws.proxy', 'Opening upstream Vidu WebSocket', { liveId, mode, upstreamUrl });

    const upstreamWs = new WebSocket(upstreamUrl, {
      headers: {
        Authorization: `Token ${effectiveApiKey}`,
      },
    });

    const pendingMessages: string[] = [];
    const billedUserId = resolved.user?.id || null;
    let billingTimer: ReturnType<typeof setInterval> | null = null;
    let billedSeconds = 0;
    let totalDeducted = 0;
    let billingClosed = false;

    const stopBillingTimer = () => {
      if (billingTimer) {
        clearInterval(billingTimer);
        billingTimer = null;
      }
      if (!billingClosed && billedUserId && totalDeducted > 0) {
        billingClosed = true;
        void logUsageSummaryTransaction(billedUserId, totalDeducted, billedSeconds, mode);
      }
    };

    const startBillingTimer = () => {
      if (!billedUserId || billingTimer) return;
      billingTimer = setInterval(async () => {
        try {
          const updated = await deductUserCredits(
            billedUserId,
            2,
            `Live Vidu S3 stream (1s, ${mode})`,
            false
          );
          if (!updated) {
            logger.warn('ws.proxy', 'Closing stream: user out of credits', {
              liveId,
              userId: billedUserId,
            });
            stopBillingTimer();
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.close(1008, 'Insufficient credits');
            }
            if (upstreamWs.readyState === WebSocket.OPEN) {
              upstreamWs.close(1000, 'Insufficient credits');
            }
            return;
          }
          billedSeconds += 1;
          totalDeducted += 2;
        } catch (err) {
          logger.error('ws.proxy', 'Per-second credit deduction failed', {
            liveId,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }, 1000);
    };

    upstreamWs.on('open', () => {
      logger.info('ws.proxy', 'Upstream Vidu WebSocket connected', { liveId });
      while (pendingMessages.length > 0 && upstreamWs.readyState === WebSocket.OPEN) {
        const next = pendingMessages.shift();
        if (next) upstreamWs.send(next);
      }
    });

    upstreamWs.on('message', (data, isBinary) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(data, { binary: isBinary });
      }
    });

    upstreamWs.on('close', (code, reason) => {
      stopBillingTimer();
      logger.info('ws.proxy', 'Upstream Vidu WebSocket closed', {
        liveId,
        code,
        reason: reason.toString(),
      });
      if (clientWs.readyState === WebSocket.OPEN) {
        const safeCode = code === 1000 || (code >= 3000 && code <= 4999) ? code : 1000;
        clientWs.close(safeCode, reason.toString().slice(0, 120));
      }
    });

    upstreamWs.on('unexpected-response', (_req, res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk.toString();
      });
      res.on('end', () => {
        logger.error('ws.proxy', 'Upstream Vidu WebSocket unexpected HTTP response', {
          liveId,
          mode,
          statusCode: res.statusCode,
          body: body.slice(0, 500),
        });
        if (clientWs.readyState === WebSocket.OPEN) {
          const reason = `Vidu WS ${res.statusCode}: ${body.slice(0, 80)}`.slice(0, 120);
          clientWs.close(1011, reason);
        }
      });
    });

    upstreamWs.on('error', (err) => {
      logger.error('ws.proxy', 'Upstream Vidu WebSocket error', {
        liveId,
        error: err.message,
      });
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.close(1011, err.message.slice(0, 120) || 'Upstream Vidu WebSocket error');
      }
    });

    clientWs.on('message', (data) => {
      const text = data.toString();
      if (text === '{"type":"billing_start"}') {
        startBillingTimer();
        return;
      }
      if (upstreamWs.readyState === WebSocket.OPEN) {
        upstreamWs.send(text);
      } else if (upstreamWs.readyState === WebSocket.CONNECTING) {
        pendingMessages.push(text);
      }
    });

    clientWs.on('close', () => {
      stopBillingTimer();
      if (
        upstreamWs.readyState === WebSocket.OPEN ||
        upstreamWs.readyState === WebSocket.CONNECTING
      ) {
        upstreamWs.close(1000, 'Client disconnected');
      }
    });
  });

  return wss;
}
