import ipaddr from "ipaddr.js";
import { Request, RequestHandler } from "express";

export const CLOUDFLARE_IPV4_CIDRS = [
  "173.245.48.0/20",
  "103.21.244.0/22",
  "103.22.200.0/22",
  "103.31.4.0/22",
  "141.101.64.0/18",
  "108.162.192.0/18",
  "190.93.240.0/20",
  "188.114.96.0/20",
  "197.234.240.0/22",
  "198.41.128.0/17",
  "162.158.0.0/15",
  "104.16.0.0/13",
  "104.24.0.0/14",
  "172.64.0.0/13",
  "131.0.72.0/22",
] as const;

export const CLOUDFLARE_IPV6_CIDRS = [
  "2400:cb00::/32",
  "2606:4700::/32",
  "2803:f800::/32",
  "2405:b500::/32",
  "2405:8100::/32",
  "2a06:98c0::/29",
  "2c0f:f248::/32",
] as const;

type Cidr = ReturnType<typeof ipaddr.parseCIDR>;

export const normalizeIp = (value: string | undefined): string | null => {
  if (!value || !ipaddr.isValid(value.trim())) return null;
  return ipaddr.process(value.trim()).toString();
};

const parseCidrs = (
  values: readonly string[],
  rejectBroadRanges = false
): Cidr[] =>
  values.map((value) => {
    const cidr = ipaddr.parseCIDR(value);
    const minimumPrefix = cidr[0].kind() === "ipv4" ? 16 : 32;
    if (rejectBroadRanges && cidr[1] < minimumPrefix) {
      throw new Error(
        `Trusted proxy CIDRs must be /${minimumPrefix} or narrower: ${value}`
      );
    }
    return cidr;
  });

const containsAddress = (
  value: string | undefined,
  ranges: readonly Cidr[]
): boolean => {
  const normalized = normalizeIp(value);
  if (!normalized) return false;
  const address = ipaddr.parse(normalized);
  return ranges.some(([network, prefix]) => {
    if (address instanceof ipaddr.IPv4 && network instanceof ipaddr.IPv4) {
      return address.match(network, prefix);
    }
    if (address instanceof ipaddr.IPv6 && network instanceof ipaddr.IPv6) {
      return address.match(network, prefix);
    }
    return false;
  });
};

const configuredProxyCidrs = (process.env.TRUSTED_PROXY_CIDRS || "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

export const createProxyPolicy = (
  trustedProxyCidrs: readonly string[] = configuredProxyCidrs
) => {
  const cloudflareCidrs = parseCidrs([
    ...CLOUDFLARE_IPV4_CIDRS,
    ...CLOUDFLARE_IPV6_CIDRS,
  ]);
  const trustedProxyRanges = parseCidrs(trustedProxyCidrs, true);
  const isCloudflareAddress = (address: string | undefined) =>
    containsAddress(address, cloudflareCidrs);
  const isTrustedProxy = (address: string | undefined) =>
    isCloudflareAddress(address) || containsAddress(address, trustedProxyRanges);

  const resolveClientIp = (
    remoteAddress: string | undefined,
    cfConnectingIp: string | undefined,
    forwardedFor: string | undefined
  ): string => {
    const peerIp = normalizeIp(remoteAddress);
    if (!peerIp) return "unknown";

    if (isCloudflareAddress(peerIp)) {
      return normalizeIp(cfConnectingIp) ?? peerIp;
    }

    if (!containsAddress(peerIp, trustedProxyRanges)) return peerIp;

    const forwarded = (forwardedFor || "")
      .split(",")
      .map((address) => address.trim())
      .filter(Boolean)
      .reverse();
    const chain = [peerIp, ...forwarded];
    let lastTrustedAddress = peerIp;

    for (let index = 0; index < chain.length; index += 1) {
      const currentAddress = normalizeIp(chain[index]);
      if (!currentAddress) return lastTrustedAddress;
      lastTrustedAddress = currentAddress;

      if (index === chain.length - 1 || !isTrustedProxy(currentAddress)) {
        return currentAddress;
      }
    }

    return lastTrustedAddress;
  };

  return {
    isCloudflareAddress,
    isTrustedProxy,
    resolveClientIp,
  };
};

const proxyPolicy = createProxyPolicy();

export const resolveVerifiedClientIp = (
  remoteAddress: string | undefined,
  cfConnectingIp: string | undefined,
  forwardedFor: string | undefined
): string =>
  proxyPolicy.resolveClientIp(remoteAddress, cfConnectingIp, forwardedFor);

export const isTrustedProxy = (address: string): boolean =>
  proxyPolicy.isTrustedProxy(address);

export const isCloudflareAddress = (address: string | undefined): boolean =>
  proxyPolicy.isCloudflareAddress(address);

export const verifiedClientIpMiddleware: RequestHandler = (
  req,
  _res,
  next
) => {
  req.verifiedClientIp = resolveVerifiedClientIp(
    req.socket.remoteAddress,
    req.get("cf-connecting-ip"),
    req.get("x-forwarded-for")
  );
  next();
};

export const getVerifiedClientIp = (req: Request): string =>
  req.verifiedClientIp ||
  normalizeIp(req.socket.remoteAddress) ||
  "unknown";
