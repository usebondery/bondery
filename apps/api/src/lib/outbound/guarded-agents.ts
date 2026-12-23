/**
 * HTTP and HTTPS agents that refuse to connect to an address on a block list.
 *
 * The check runs on the address the socket connects to, after DNS. A check on the URL text or a
 * separate DNS lookup leaves a gap: the name can resolve to another address a moment later.
 */
import { Agent as HttpAgent } from "node:http";
import { Agent as HttpsAgent, type AgentOptions as HttpsAgentOptions } from "node:https";
import { type BlockList, connect, type LookupFunction } from "node:net";
import { type ConnectionOptions, connect as tlsConnect } from "node:tls";

type CreateConnectionOptions = Parameters<HttpsAgent["createConnection"]>[0];

/**
 * `https` ignores the `blockList` option without an error, because `tls.connect` does not pass it
 * to the socket. This agent opens the TCP socket itself, with the block list, and runs TLS on it.
 */
class GuardedHttpsAgent extends HttpsAgent {
  readonly #transport: GuardedTransport;

  constructor(transport: GuardedTransport, options?: HttpsAgentOptions) {
    super(options);
    this.#transport = transport;
  }

  override createConnection(options: CreateConnectionOptions) {
    const { blockList, ca, lookup } = this.#transport;
    const socket = connect({
      blockList,
      host: options.host ?? "",
      port: Number(options.port),
      ...(lookup ? { lookup } : {}),
    });
    const secureSocket = tlsConnect({
      ...(options as ConnectionOptions),
      ...(ca ? { ca } : {}),
      socket,
    });
    // An abort during the TCP connect destroys the TLS socket only.
    secureSocket.once("close", () => socket.destroy());
    return secureSocket;
  }
}

export interface GuardedTransport {
  blockList: BlockList;
  /** Extra certificate authority. Tests use it for a local HTTPS server. */
  ca?: string;
  /** DNS lookup. Tests use it to answer with a chosen address. */
  lookup?: LookupFunction;
}

export function createGuardedAgents(transport: GuardedTransport): {
  http: HttpAgent;
  https: HttpsAgent;
} {
  const { blockList, lookup } = transport;
  // `HttpAgent` hands its options to `net.connect`, which reads `blockList`.
  const httpOptions = { blockList, ...(lookup ? { lookup } : {}) };
  return { http: new HttpAgent(httpOptions), https: new GuardedHttpsAgent(transport) };
}
