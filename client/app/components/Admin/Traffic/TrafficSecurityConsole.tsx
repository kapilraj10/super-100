"use client";

import { FormEvent, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  useCreateIpBlockMutation,
  useGetIpBlocksQuery,
  useGetSecurityAuditQuery,
  useGetSecurityEventsQuery,
  useGetTrafficIpDetailsQuery,
  useGetTrafficIpsQuery,
  useGetTrafficOverviewQuery,
  useRemoveIpBlockMutation,
} from "../../../../redux/features/traffic/trafficApi";

type ViewTab = "ips" | "events" | "blocks" | "audit";

const displayDate = (value?: string) =>
  value ? new Date(value).toLocaleString("en-NP") : "—";

const errorMessage = (error: unknown) => {
  if (
    error &&
    typeof error === "object" &&
    "data" in error &&
    error.data &&
    typeof error.data === "object" &&
    "message" in error.data &&
    typeof error.data.message === "string"
  ) {
    return error.data.message;
  }
  return "Request failed. Please try again.";
};

const panel =
  "rounded-2xl border border-surface-200 bg-white p-5 shadow-sm dark:border-surface-700 dark:bg-surface-900";
const muted = "text-sm text-surface-500 dark:text-surface-400";
const cell =
  "border-b border-surface-100 px-3 py-3 text-left align-top text-sm dark:border-surface-800";

export default function TrafficSecurityConsole() {
  const [days, setDays] = useState(7);
  const [activeTab, setActiveTab] = useState<ViewTab>("ips");
  const [page, setPage] = useState(1);
  const [ipSearch, setIpSearch] = useState("");
  const [selectedIp, setSelectedIp] = useState("");
  const [cidr, setCidr] = useState("");
  const [reason, setReason] = useState("");
  const [expiresInHours, setExpiresInHours] = useState("");
  const [actionError, setActionError] = useState("");

  const range = useMemo(() => {
    const to = new Date();
    const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
    return { from: from.toISOString(), to: to.toISOString() };
  }, [days]);

  const overviewQuery = useGetTrafficOverviewQuery(range);
  const ipsQuery = useGetTrafficIpsQuery({
    ...range,
    page,
    limit: 25,
    ip: ipSearch || undefined,
  });
  const eventsQuery = useGetSecurityEventsQuery({
    ...range,
    page,
    limit: 25,
  });
  const blocksQuery = useGetIpBlocksQuery({ page, limit: 25, active: true });
  const auditQuery = useGetSecurityAuditQuery({ page, limit: 25 });
  const detailsQuery = useGetTrafficIpDetailsQuery(
    { ip: selectedIp, ...range },
    { skip: !selectedIp }
  );
  const [createBlock, createState] = useCreateIpBlockMutation();
  const [removeBlock, removeState] = useRemoveIpBlockMutation();
  const totals = overviewQuery.data?.totals ?? {};

  const submitBlock = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setActionError("");
    try {
      await createBlock({
        cidr,
        reason,
        expiresInHours: expiresInHours ? Number(expiresInHours) : undefined,
      }).unwrap();
      setCidr("");
      setReason("");
      setExpiresInHours("");
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };

  const unblock = async (id: string) => {
    if (!window.confirm("Remove this IP block?")) return;
    setActionError("");
    try {
      await removeBlock(id).unwrap();
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };

  const selectTab = (tab: ViewTab) => {
    setActiveTab(tab);
    setPage(1);
  };

  const tabs: { id: ViewTab; label: string }[] = [
    { id: "ips", label: "IP activity" },
    { id: "events", label: "Security events" },
    { id: "blocks", label: "IP blocks" },
    { id: "audit", label: "Admin audit" },
  ];

  const pageInfo =
    activeTab === "ips"
      ? ipsQuery.data?.pagination
      : activeTab === "events"
        ? eventsQuery.data?.pagination
        : activeTab === "blocks"
          ? blocksQuery.data?.pagination
          : auditQuery.data?.pagination;

  return (
    <main className="min-w-0 space-y-6 p-4 pb-12 md:p-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy dark:text-white">
            Traffic &amp; Security
          </h1>
          <p className={muted}>
            Privacy-conscious API activity and security controls. Times use
            Nepal local date grouping.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          Period
          <select
            className="rounded-lg border border-surface-300 bg-white px-3 py-2 dark:border-surface-700 dark:bg-surface-900"
            value={days}
            onChange={(event) => {
              setDays(Number(event.target.value));
              setPage(1);
            }}
          >
            <option value={7}>7 days</option>
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
          </select>
        </label>
      </header>

      {overviewQuery.isError && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
          {errorMessage(overviewQuery.error)}
        </p>
      )}
      {actionError && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
          {actionError}
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ["Requests", totals.requests ?? 0],
          ["Unique IPs", totals.uniqueIps ?? 0],
          ["Failed requests", totals.failedRequests ?? 0],
          ["Blocked requests", totals.blockedRequests ?? 0],
          ["Average response", `${totals.averageDurationMs ?? 0} ms`],
        ].map(([label, value]) => (
          <article className={panel} key={label}>
            <p className={muted}>{label}</p>
            <p className="mt-2 text-2xl font-semibold text-navy dark:text-white">
              {overviewQuery.isLoading ? "…" : value}
            </p>
          </article>
        ))}
      </section>

      <section className={`${panel} h-[330px]`}>
        <h2 className="mb-4 font-semibold text-navy dark:text-white">
          API requests by day
        </h2>
        {overviewQuery.data?.timeline?.length ? (
          <ResponsiveContainer width="100%" height="90%">
            <AreaChart data={overviewQuery.data.timeline}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Area
                type="monotone"
                dataKey="requests"
                stroke="#1597d4"
                fill="#1597d4"
                fillOpacity={0.18}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <p className={`${muted} pt-20 text-center`}>
            {overviewQuery.isLoading ? "Loading traffic…" : "No traffic recorded for this period."}
          </p>
        )}
      </section>

      <section className={panel}>
        <div className="mb-5 flex flex-wrap gap-2 border-b border-surface-200 pb-4 dark:border-surface-700">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => selectTab(tab.id)}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${
                activeTab === tab.id
                  ? "bg-brand-600 text-white"
                  : "bg-surface-100 text-surface-700 dark:bg-surface-800 dark:text-surface-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "ips" && (
          <div className="space-y-4">
            <label className="block max-w-sm text-sm">
              Search exact IP
              <input
                value={ipSearch}
                onChange={(event) => {
                  setIpSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="IPv4 or IPv6"
                className="mt-1 w-full rounded-lg border border-surface-300 bg-transparent px-3 py-2 dark:border-surface-700"
              />
            </label>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px]">
                <thead>
                  <tr className="text-xs uppercase text-surface-500">
                    <th className={cell}>IP address</th>
                    <th className={cell}>Requests</th>
                    <th className={cell}>Failures</th>
                    <th className={cell}>Risk</th>
                    <th className={cell}>Last seen</th>
                  </tr>
                </thead>
                <tbody>
                  {(ipsQuery.data?.ips ?? []).map((item: any) => (
                    <tr key={item.ip}>
                      <td className={cell}>
                        <button
                          type="button"
                          className="font-mono text-brand-700 underline dark:text-brand-300"
                          onClick={() => setSelectedIp(item.ip)}
                        >
                          {item.ip}
                        </button>
                      </td>
                      <td className={cell}>{item.requests}</td>
                      <td className={cell}>{item.failedRequests}</td>
                      <td className={cell}>
                        {item.reputation
                          ? `${item.reputation.riskLevel} (${item.reputation.riskScore})`
                          : "LOW"}
                      </td>
                      <td className={cell}>{displayDate(item.lastSeen)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {ipsQuery.isLoading && <p className={muted}>Loading IP activity…</p>}
              {!ipsQuery.isLoading && !ipsQuery.data?.ips?.length && (
                <p className={`${muted} py-5`}>No matching IP activity.</p>
              )}
            </div>
            {selectedIp && (
              <div className="rounded-xl bg-surface-50 p-4 dark:bg-surface-800">
                <div className="flex justify-between gap-4">
                  <h3 className="font-semibold">{selectedIp} details</h3>
                  <button
                    type="button"
                    onClick={() => setSelectedIp("")}
                    className="text-sm text-brand-700 underline dark:text-brand-300"
                  >
                    Close
                  </button>
                </div>
                {detailsQuery.isLoading ? (
                  <p className={`${muted} mt-3`}>Loading request history…</p>
                ) : detailsQuery.data ? (
                  <div className="mt-3 space-y-2">
                    <p className={muted}>
                      Risk: {detailsQuery.data.reputation?.riskLevel ?? "LOW"}{" "}
                      ({detailsQuery.data.reputation?.riskScore ?? 0})
                    </p>
                    <p className={muted}>
                      Active block: {detailsQuery.data.activeBlock?.cidr ?? "None"}
                    </p>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[600px]">
                        <tbody>
                          {(detailsQuery.data.recentRequests ?? [])
                            .slice(0, 10)
                            .map((request: any, index: number) => (
                              <tr key={`${request.createdAt}-${index}`}>
                                <td className={cell}>{displayDate(request.createdAt)}</td>
                                <td className={cell}>{request.method}</td>
                                <td className={cell}>{request.endpoint}</td>
                                <td className={cell}>{request.statusCode}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <p className={`${muted} mt-3`}>No details available.</p>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === "events" && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px]">
              <thead>
                <tr className="text-xs uppercase text-surface-500">
                  <th className={cell}>Time</th>
                  <th className={cell}>Severity</th>
                  <th className={cell}>Event</th>
                  <th className={cell}>IP</th>
                  <th className={cell}>Description</th>
                </tr>
              </thead>
              <tbody>
                {(eventsQuery.data?.events ?? []).map((event: any) => (
                  <tr key={event._id}>
                    <td className={cell}>{displayDate(event.createdAt)}</td>
                    <td className={cell}>{event.severity}</td>
                    <td className={cell}>{event.eventType}</td>
                    <td className={`${cell} font-mono`}>{event.ip}</td>
                    <td className={cell}>{event.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!eventsQuery.isLoading && !eventsQuery.data?.events?.length && (
              <p className={`${muted} py-5`}>No security events for this period.</p>
            )}
          </div>
        )}

        {activeTab === "blocks" && (
          <div className="space-y-6">
            <form
              onSubmit={submitBlock}
              className="grid gap-3 rounded-xl bg-surface-50 p-4 dark:bg-surface-800 md:grid-cols-2"
            >
              <label className="text-sm">
                Public IP or CIDR
                <input
                  required
                  value={cidr}
                  onChange={(event) => setCidr(event.target.value)}
                  placeholder="198.51.100.10/32"
                  className="mt-1 w-full rounded-lg border border-surface-300 bg-white px-3 py-2 dark:border-surface-700 dark:bg-surface-900"
                />
              </label>
              <label className="text-sm">
                Reason
                <input
                  required
                  maxLength={240}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-surface-300 bg-white px-3 py-2 dark:border-surface-700 dark:bg-surface-900"
                />
              </label>
              <label className="text-sm">
                Expires in hours (optional)
                <input
                  type="number"
                  min={1}
                  max={8760}
                  value={expiresInHours}
                  onChange={(event) => setExpiresInHours(event.target.value)}
                  placeholder="Leave blank for no expiry"
                  className="mt-1 w-full rounded-lg border border-surface-300 bg-white px-3 py-2 dark:border-surface-700 dark:bg-surface-900"
                />
              </label>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={createState.isLoading}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {createState.isLoading ? "Applying…" : "Block range"}
                </button>
              </div>
            </form>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px]">
                <thead>
                  <tr className="text-xs uppercase text-surface-500">
                    <th className={cell}>Range</th>
                    <th className={cell}>Reason</th>
                    <th className={cell}>Created</th>
                    <th className={cell}>Expires</th>
                    <th className={cell}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(blocksQuery.data?.blocks ?? []).map((block: any) => (
                    <tr key={block._id}>
                      <td className={`${cell} font-mono`}>{block.cidr}</td>
                      <td className={cell}>{block.reason}</td>
                      <td className={cell}>{displayDate(block.createdAt)}</td>
                      <td className={cell}>{displayDate(block.expiresAt)}</td>
                      <td className={cell}>
                        <button
                          type="button"
                          disabled={removeState.isLoading}
                          onClick={() => void unblock(block._id)}
                          className="text-red-600 underline disabled:opacity-50"
                        >
                          Unblock
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!blocksQuery.isLoading && !blocksQuery.data?.blocks?.length && (
                <p className={`${muted} py-5`}>No active IP blocks.</p>
              )}
            </div>
          </div>
        )}

        {activeTab === "audit" && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead>
                <tr className="text-xs uppercase text-surface-500">
                  <th className={cell}>Time</th>
                  <th className={cell}>Action</th>
                  <th className={cell}>Admin</th>
                  <th className={cell}>Client IP</th>
                  <th className={cell}>CIDR</th>
                  <th className={cell}>Reason</th>
                </tr>
              </thead>
              <tbody>
                {(auditQuery.data?.entries ?? []).map((entry: any) => (
                  <tr key={entry._id}>
                    <td className={cell}>{displayDate(entry.createdAt)}</td>
                    <td className={cell}>{entry.action}</td>
                    <td className={cell}>{entry.adminId}</td>
                    <td className={`${cell} font-mono`}>{entry.clientIp}</td>
                    <td className={`${cell} font-mono`}>{entry.cidr}</td>
                    <td className={cell}>{entry.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!auditQuery.isLoading && !auditQuery.data?.entries?.length && (
              <p className={`${muted} py-5`}>No administrative actions recorded.</p>
            )}
          </div>
        )}

        {pageInfo && pageInfo.pages > 1 && (
          <div className="mt-5 flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((value) => value - 1)}
              className="rounded-lg border border-surface-300 px-3 py-2 text-sm disabled:opacity-40 dark:border-surface-700"
            >
              Previous
            </button>
            <span className={muted}>
              Page {pageInfo.page} of {pageInfo.pages}
            </span>
            <button
              type="button"
              disabled={page >= pageInfo.pages}
              onClick={() => setPage((value) => value + 1)}
              className="rounded-lg border border-surface-300 px-3 py-2 text-sm disabled:opacity-40 dark:border-surface-700"
            >
              Next
            </button>
          </div>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className={panel}>
          <h2 className="mb-3 font-semibold">Requests by country</h2>
          <div className="space-y-2">
            {(overviewQuery.data?.countries ?? []).slice(0, 8).map((item: any) => (
              <div key={item.country} className="flex justify-between text-sm">
                <span>{item.country}</span>
                <span className={muted}>{item.requests}</span>
              </div>
            ))}
            {!overviewQuery.data?.countries?.length && (
              <p className={muted}>Country is Unknown unless verified Cloudflare metadata is present.</p>
            )}
          </div>
        </article>
        <article className={panel}>
          <h2 className="mb-3 font-semibold">Most requested API paths</h2>
          <div className="space-y-2">
            {(overviewQuery.data?.topEndpoints ?? []).slice(0, 8).map((item: any) => (
              <div key={item.endpoint} className="flex justify-between gap-4 text-sm">
                <code className="truncate">{item.endpoint}</code>
                <span className={muted}>{item.requests}</span>
              </div>
            ))}
          </div>
        </article>
      </section>
    </main>
  );
}
