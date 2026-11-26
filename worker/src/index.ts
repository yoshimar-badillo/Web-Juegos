export { RoomDurableObject } from './roomDurableObject.ts';

interface Env {
  ROOM_DO: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(req: Request): Promise<Response> };
  };
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        },
      });
    }

    if (url.pathname === '/api/health') {
      return Response.json(
        { ok: true, worker: 'bashbox-rooms' },
        { headers: { 'Access-Control-Allow-Origin': '*' } }
      );
    }

    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
      return Response.json(
        { code },
        { headers: { 'Access-Control-Allow-Origin': '*' } }
      );
    }

    const wsMatch = url.pathname.match(/^\/ws\/room\/([A-Za-z0-9]{3,6})$/);
    if (wsMatch) {
      const roomCode = wsMatch[1].toUpperCase();
      const id = env.ROOM_DO.idFromName(roomCode);
      const stub = env.ROOM_DO.get(id);
      return stub.fetch(request);
    }

    return new Response('BashBox Realtime Worker OK', { status: 200 });
  },
};
