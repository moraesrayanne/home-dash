import { BlockList, isIP } from 'node:net';

/** Checks an address against a list of CIDR ranges. Throws on a malformed range. */
export class NetworkMatcher {
  private readonly list = new BlockList();

  constructor(cidrs: readonly string[]) {
    for (const cidr of cidrs) {
      const [address, prefix, ...extra] = cidr.split('/');
      const family = address === undefined ? 0 : isIP(address);
      const bits = Number(prefix);
      const max = family === 4 ? 32 : 128;
      if (family === 0 || extra.length > 0 || !Number.isInteger(bits) || bits < 0 || bits > max) {
        throw new Error(`invalid network "${cidr}"`);
      }
      this.list.addSubnet(address!, bits, family === 4 ? 'ipv4' : 'ipv6');
    }
  }

  contains(ip: string): boolean {
    // `::ffff:100.64.0.1` is the IPv4 address as seen on a dual-stack socket.
    const plain = ip.replace(/^::ffff:/i, '');
    const family = isIP(plain);
    if (family === 0) return false;
    return this.list.check(plain, family === 4 ? 'ipv4' : 'ipv6');
  }
}
