import { randomInt } from "node:crypto";

/**
 * Client address for injected requests, one per test process. Better Auth limits the OAuth
 * endpoints per address in Redis, so suites that share an address use up each other's allowance.
 */
export const TEST_CLIENT_IP = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
