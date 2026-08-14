import { Controller, Get, Query, Inject, ForbiddenException, Res } from '@nestjs/common';
import { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.module';
import { readFileSync } from 'fs';
import type { FastifyReply } from 'fastify';

@Controller('dev')
export class DevController {
  constructor(@Inject(REDIS_CLIENT) private redis: Redis) {}

  private guard() {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('Dev endpoints disabled in production');
    }
  }

  /** GET /dev/otp?phone=08012345678  or  ?email=test@example.com */
  @Get('otp')
  async getOtp(
    @Query('phone') phone?: string,
    @Query('email') email?: string,
  ) {
    this.guard();
    const results: Record<string, string | null> = {};

    if (phone) {
      results.phone = await this.redis.get(`dev:otp:phone:${phone}`);
    }
    if (email) {
      results.email = await this.redis.get(`dev:otp:email:${email}`);
    }
    if (!phone && !email) {
      // Return all dev OTP keys
      const keys = await this.redis.keys('dev:otp:*');
      for (const key of keys) {
        results[key.replace('dev:otp:', '')] = await this.redis.get(key);
      }
    }
    return results;
  }

  /** GET /dev/logs?lines=50  — tail the API log file */
  @Get('logs')
  getLogs(@Query('lines') lines = '80') {
    this.guard();
    try {
      const raw = readFileSync('/tmp/zedi-api.log', 'utf8');
      const all = raw.split('\n');
      const n = Math.min(parseInt(lines, 10) || 80, 500);
      const tail = all.slice(-n).join('\n');
      // Strip ANSI colour codes
      return { lines: tail.replace(/\[[0-9;]*m/g, '') };
    } catch {
      return { lines: 'Log file not found at /tmp/zedi-api.log' };
    }
  }

  /** GET /dev  — simple HTML dashboard */
  @Get()
  dashboard(@Res() reply: FastifyReply) {
    this.guard();
    void reply.type('text/html').send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>ZeDI Dev Tools</title>
  <style>
    body { font-family: monospace; background: #0f0f0f; color: #e0e0e0; padding: 24px; }
    h1 { color: #6ee7b7; }
    h2 { color: #93c5fd; margin-top: 32px; }
    input { background: #1e1e1e; color: #fff; border: 1px solid #444; padding: 8px 12px; border-radius: 6px; width: 260px; }
    button { background: #6ee7b7; color: #000; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer; font-weight: bold; margin-left: 8px; }
    pre { background: #1e1e1e; padding: 16px; border-radius: 8px; overflow: auto; max-height: 420px; white-space: pre-wrap; font-size: 13px; }
    .otp { font-size: 36px; font-weight: bold; color: #6ee7b7; letter-spacing: 8px; margin: 12px 0; }
    .label { color: #9ca3af; font-size: 12px; }
  </style>
</head>
<body>
  <h1>⚡ ZeDI Dev Tools</h1>
  <p class="label">Only available in NODE_ENV=development</p>

  <h2>OTP Lookup</h2>
  <div>
    <input id="phone" placeholder="Phone e.g. 08012345678" />
    <button onclick="lookupOtp('phone')">Get Phone OTP</button>
  </div>
  <br>
  <div>
    <input id="email" placeholder="Email e.g. test@zedi.app" />
    <button onclick="lookupOtp('email')">Get Email OTP</button>
  </div>
  <div id="otp-result" class="otp" style="display:none"></div>
  <div id="otp-label" class="label"></div>

  <h2>All Active OTPs</h2>
  <button onclick="loadAll()">Refresh</button>
  <pre id="all-otps">—</pre>

  <h2>API Log Tail</h2>
  <button onclick="loadLogs()">Refresh Logs</button>
  <input id="lines" value="80" style="width:60px" /> lines
  <pre id="logs">—</pre>

  <script>
    async function lookupOtp(channel) {
      const val = document.getElementById(channel).value.trim();
      if (!val) return;
      const res = await fetch('/dev/otp?' + channel + '=' + encodeURIComponent(val));
      const data = await res.json();
      const code = data[channel] || data[channel + ':' + val] || null;
      const el = document.getElementById('otp-result');
      const lb = document.getElementById('otp-label');
      if (code) {
        el.textContent = code;
        el.style.display = 'block';
        lb.textContent = channel + ': ' + val + ' (expires in ~5 min)';
      } else {
        el.textContent = 'No active OTP';
        el.style.display = 'block';
        lb.textContent = 'Send an OTP first, then look it up here';
      }
    }

    async function loadAll() {
      const res = await fetch('/dev/otp');
      const data = await res.json();
      document.getElementById('all-otps').textContent =
        Object.keys(data).length ? JSON.stringify(data, null, 2) : 'No active OTPs';
    }

    async function loadLogs() {
      const lines = document.getElementById('lines').value || 80;
      const res = await fetch('/dev/logs?lines=' + lines);
      const data = await res.json();
      document.getElementById('logs').textContent = data.lines;
      document.getElementById('logs').scrollTop = 9999;
    }

    loadAll();
    loadLogs();
  </script>
</body>
</html>`);
  }
}
