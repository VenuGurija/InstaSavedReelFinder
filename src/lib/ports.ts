import { connect, createServer } from "node:net";

function answers(port: number, host: string): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ port, host, timeout: 500 });
    const finish = (result: boolean) => {
      socket.destroy();
      resolve(result);
    };
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
  });
}

function canListen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.listen({ port, host: "127.0.0.1" }, () => server.close(() => resolve(true)));
  });
}

/** First free port at or after `start`. Windows can let two programs share a port, so it also checks for an answer. */
export async function freePort(start: number, tries = 50): Promise<number> {
  for (let port = start; port < start + tries; port++) {
    const busy = (await Promise.all([answers(port, "127.0.0.1"), answers(port, "::1")])).includes(true);
    if (!busy && (await canListen(port))) return port;
  }
  throw new Error(`No free port between ${start} and ${start + tries - 1}`);
}
