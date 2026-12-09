"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  useGetTrafficAcquisitionQuery,
  useGetTrafficGeographyCitiesQuery,
  useGetTrafficGeographyCountriesQuery,
  useGetTrafficOverviewQuery,
} from "../../../../redux/features/traffic/trafficApi";

type GeoPeriod = "today" | "yesterday" | "7d" | "30d" | "90d" | "custom";
type GeoTab = "geography" | "acquisition";

const DAY_MS = 24 * 60 * 60 * 1000;
const periodDays: Record<Exclude<GeoPeriod, "custom">, number> = {
  today: 1,
  yesterday: 1,
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

const kathmanduDate = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kathmandu",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

const kathmanduStart = (day: string) => new Date(`${day}T00:00:00+05:45`);

const localDateTime = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kathmandu",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}T${value.hour}:${value.minute}`;
};

const COLORS = [
  "#1597d4",
  "#0f766e",
  "#7c3aed",
  "#db2777",
  "#ea580c",
  "#2563eb",
  "#65a30d",
  "#0891b2",
  "#9333ea",
  "#ca8a04",
];

const panel =
  "rounded-2xl border border-surface-200 bg-white p-5 shadow-sm dark:border-surface-700 dark:bg-surface-900";
const muted = "text-sm text-surface-500 dark:text-surface-400";
const cell =
  "border-b border-surface-100 px-3 py-3 text-left align-top text-sm dark:border-surface-800";
const field =
  "mt-1 w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-surface-700 dark:bg-surface-900";
const label = "text-sm font-medium text-surface-700 dark:text-surface-200";

const numberFormat = new Intl.NumberFormat("en-US");
const percentFormat = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
});

const formatNumber = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value)
    ? numberFormat.format(value)
    : "0";

const formatPercent = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value)
    ? `${percentFormat.format(value)}%`
    : "0%";

const formatChange = (value: unknown) => {
  if (typeof value !== "number" || !Number.isFinite(value)) return "New";
  const sign = value > 0 ? "+" : "";
  return `${sign}${percentFormat.format(value)}%`;
};

const displayDate = (value?: string) =>
  value
    ? new Date(value).toLocaleString("en-NP", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Kathmandu",
      })
    : "—";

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

export default function TrafficGeoAnalytics() {
  const [period, setPeriod] = useState<GeoPeriod>("7d");
  const [rangeAnchor, setRangeAnchor] = useState(() => new Date());
  const [customFrom, setCustomFrom] = useState(() =>
    localDateTime(new Date(Date.now() - 7 * DAY_MS))
  );
  const [customTo, setCustomTo] = useState(() => localDateTime(new Date()));
  const [tab, setTab] = useState<GeoTab>("geography");
  const [countryFilter, setCountryFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [campaignFilter, setCampaignFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [deviceFilter, setDeviceFilter] = useState("");
  const [search, setSearch] = useState("");
  const [countryPage, setCountryPage] = useState(1);
  const [cityPage, setCityPage] = useState(1);

  const range = useMemo(() => {
    if (period === "custom") {
      const customToDate = new Date(customTo);
      const customFromDate = new Date(customFrom);
      if (
        !Number.isNaN(customFromDate.getTime()) &&
        !Number.isNaN(customToDate.getTime()) &&
        customFromDate <= customToDate
      ) {
        // datetime-local inputs are interpreted as Kathmandu wall time.
        return { from: new Date(`${customFrom}:00+05:45`).toISOString(), to: new Date(`${customTo}:00+05:45`).toISOString() };
      }
    }
    const today = kathmanduDate(rangeAnchor);
    const day = new Date(`${today}T00:00:00+05:45`);
    if (period === "today") return { from: day.toISOString(), to: rangeAnchor.toISOString() };
    if (period === "yesterday") {
      const yesterday = new Date(day.getTime() - DAY_MS);
      return { from: yesterday.toISOString(), to: new Date(day.getTime() - 1).toISOString() };
    }
    const to = rangeAnchor;
    const from = new Date(to.getTime() - periodDays[period === "custom" ? "7d" : period] * DAY_MS);
    return { from: from.toISOString(), to: to.toISOString() };
  }, [period, rangeAnchor, customFrom, customTo]);

  const filters = {
    country: countryFilter || undefined,
    city: cityFilter || undefined,
    campaign: campaignFilter || undefined,
    source: sourceFilter || undefined,
    category: categoryFilter || undefined,
    deviceType: deviceFilter || undefined,
    search: search || undefined,
  };

  const overviewQuery = useGetTrafficOverviewQuery({ ...range, ...filters });
  const countriesQuery = useGetTrafficGeographyCountriesQuery({
    ...range,
    ...filters,
    page: countryPage,
    limit: 10,
  });
  const citiesQuery = useGetTrafficGeographyCitiesQuery({
    ...range,
    ...filters,
    page: cityPage,
    limit: 20,
  });
  const acquisitionQuery = useGetTrafficAcquisitionQuery({
    ...range,
    ...filters,
  });

  const totals = countriesQuery.data?.totals ?? {};
  const acquisitionTotals = acquisitionQuery.data?.totals ?? {};
  const countryRows = countriesQuery.data?.rows ?? [];
  const cityRows = citiesQuery.data?.rows ?? [];
  const sources = acquisitionQuery.data?.sources ?? [];
  const channels = acquisitionQuery.data?.channels ?? [];
  const referrers = acquisitionQuery.data?.referrers ?? [];
  const landingPages = acquisitionQuery.data?.landingPages ?? [];
  const campaigns = acquisitionQuery.data?.campaigns ?? [];
  const activatedFilter = Boolean(
    countryFilter ||
    cityFilter ||
    campaignFilter ||
    sourceFilter ||
    categoryFilter ||
    deviceFilter ||
    search
  );
  const loading = countriesQuery.isLoading || citiesQuery.isLoading || acquisitionQuery.isLoading;

  const resetFilters = () => {
    setCountryFilter("");
    setCityFilter("");
    setCampaignFilter("");
    setSourceFilter("");
    setCategoryFilter("");
    setDeviceFilter("");
    setSearch("");
    setCountryPage(1);
    setCityPage(1);
  };

  const selectCountry = (code: string) => {
    setCountryFilter(code);
    setCityFilter("");
    setCityPage(1);
    setCountryPage(1);
  };

  const countryChart = countryRows.slice(0, 10).map((row: any) => ({
    name: row.countryCode === "UNKNOWN" ? "Unknown" : row.country || row.countryCode,
    visits: row.visits ?? 0,
  }));

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-navy dark:text-white">
            Audience &amp; Acquisition
          </h2>
          <p className={muted}>
            Privacy-conscious geography, traffic sources, UTM campaigns, and
            landing pages. Dates are grouped in Nepal time ({countriesQuery.data?.timezone ?? "Asia/Kathmandu"}).
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            Period
            <select
              className="ml-2 rounded-lg border border-surface-300 bg-white px-3 py-2 dark:border-surface-700 dark:bg-surface-900"
              value={period}
              onChange={(event) => {
                setPeriod(event.target.value as GeoPeriod);
                setRangeAnchor(new Date());
                setCountryPage(1);
                setCityPage(1);
              }}
            >
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="custom">Custom range</option>
            </select>
          </label>
          {period === "custom" && (
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-sm">
                From
                <input
                  type="datetime-local"
                  className="ml-2 rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-surface-700 dark:bg-surface-900"
                  value={customFrom}
                  onChange={(event) => setCustomFrom(event.target.value)}
                />
              </label>
              <label className="text-sm">
                To
                <input
                  type="datetime-local"
                  className="ml-2 rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm dark:border-surface-700 dark:bg-surface-900"
                  value={customTo}
                  onChange={(event) => setCustomTo(event.target.value)}
                />
              </label>
            </div>
          )}
          <button
            type="button"
            className="rounded-lg border border-surface-300 px-3 py-2 text-sm dark:border-surface-700"
            onClick={() => {
              setRangeAnchor(new Date());
              setCountryPage(1);
              setCityPage(1);
            }}
          >
            Refresh
          </button>
        </div>
      </header>

      <div className="flex flex-wrap gap-2 border-b border-surface-200 pb-4 dark:border-surface-700">
        {[
          { id: "geography" as const, label: "Geography" },
          { id: "acquisition" as const, label: "Acquisition" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              tab === item.id
                ? "bg-brand-600 text-white"
                : "bg-surface-100 text-surface-700 dark:bg-surface-800 dark:text-surface-200"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className={`${panel} grid gap-3 md:grid-cols-2 xl:grid-cols-6`}>
        <label className={label}>
          Country
          <select
            className={field}
            value={countryFilter}
            onChange={(event) => {
              setCountryFilter(event.target.value);
              setCountryPage(1);
              setCityPage(1);
            }}
          >
            <option value="">All countries</option>
            {countryRows.map((row: any) => (
              <option key={row.countryCode} value={row.countryCode}>
                {row.country}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          City
          <input
            className={field}
            value={cityFilter}
            onChange={(event) => {
              setCityFilter(event.target.value);
              setCityPage(1);
            }}
            placeholder="Exact city"
          />
        </label>
        <label className={label}>
          Campaign
          <input
            className={field}
            value={campaignFilter}
            onChange={(event) => {
              setCampaignFilter(event.target.value);
              setCountryPage(1);
              setCityPage(1);
            }}
            placeholder="utm_campaign"
          />
        </label>
        <label className={label}>
          Source
          <select
            className={field}
            value={sourceFilter}
            onChange={(event) => {
              setSourceFilter(event.target.value);
              setCountryPage(1);
              setCityPage(1);
            }}
          >
            <option value="">All sources</option>
            {[
              "direct",
              "internal",
              "google",
              "bing",
              "facebook",
              "instagram",
              "tiktok",
              "youtube",
              "linkedin",
              "twitter",
              "referral",
              "campaign",
              "email",
            ].map((source) => (
              <option key={source} value={source}>
                {source}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Channel
          <select
            className={field}
            value={categoryFilter}
            onChange={(event) => {
              setCategoryFilter(event.target.value);
              setCountryPage(1);
              setCityPage(1);
            }}
          >
            <option value="">All channels</option>
            {[
              "direct",
              "organic_search",
              "social",
              "email",
              "paid",
              "campaign",
              "referral",
              "internal",
              "unknown",
            ].map((category) => (
              <option key={category} value={category}>
                {category.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Device
          <select
            className={field}
            value={deviceFilter}
            onChange={(event) => {
              setDeviceFilter(event.target.value);
              setCountryPage(1);
              setCityPage(1);
            }}
          >
            <option value="">All devices</option>
            {["desktop", "mobile", "tablet", "bot", "unknown"].map((device) => (
              <option key={device} value={device}>
                {device}
              </option>
            ))}
          </select>
        </label>
        <label className={`${label} md:col-span-2 xl:col-span-4`}>
          Search city, region, or country
          <input
            className={field}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setCountryPage(1);
              setCityPage(1);
            }}
            placeholder="Pokhara, Gandaki, Nepal…"
          />
        </label>
        <div className="flex items-end">
          <button
            type="button"
            onClick={resetFilters}
            disabled={!activatedFilter}
            className="rounded-lg border border-surface-300 px-3 py-2 text-sm disabled:opacity-40 dark:border-surface-700"
          >
            Reset filters
          </button>
        </div>
      </div>

      {overviewQuery.isError && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
          {errorMessage(overviewQuery.error)}
        </p>
      )}
      {(countriesQuery.isError || citiesQuery.isError || acquisitionQuery.isError) && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
          {errorMessage(
            countriesQuery.error ?? citiesQuery.error ?? acquisitionQuery.error
          )}
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        {[
          ["Page views", overviewQuery.data?.totals?.pageViews ?? 0],
          ["Unique visitors", totals.uniqueVisitors ?? overviewQuery.data?.totals?.uniqueVisitors ?? 0],
          ["Countries", totals.countries ?? 0],
          ["Cities", citiesQuery.data?.totals?.cities ?? 0],
          ["Direct traffic", acquisitionTotals.directVisits ?? 0],
          ["Organic traffic", acquisitionTotals.organicVisits ?? 0],
        ].map(([cardLabel, value]) => (
          <article className={panel} key={String(cardLabel)}>
            <p className={muted}>{cardLabel}</p>
            <p className="mt-2 text-2xl font-semibold text-navy dark:text-white">
              {loading && !countriesQuery.data ? "…" : formatNumber(value)}
            </p>
          </article>
        ))}
      </section>

      {tab === "geography" ? (
        <>
          <section className="grid gap-4 lg:grid-cols-2">
            <article className={`${panel} h-[320px]`}>
              <h3 className="mb-4 font-semibold text-navy dark:text-white">Daily traffic trend</h3>
              {(overviewQuery.data?.timeline ?? []).length ? (
                <ResponsiveContainer width="100%" height="88%">
                  <LineChart data={overviewQuery.data.timeline}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="pageViews" name="Page views" stroke="#1597d4" />
                    <Line type="monotone" dataKey="uniqueVisitors" name="Unique visitors" stroke="#0f766e" />
                  </LineChart>
                </ResponsiveContainer>
              ) : <p className={`${muted} pt-20 text-center`}>No traffic trend data.</p>}
            </article>
            <article className={`${panel} h-[320px]`}>
              <h3 className="mb-4 font-semibold text-navy dark:text-white">Top cities by visits</h3>
              {cityRows.length ? (
                <ResponsiveContainer width="100%" height="88%">
                  <BarChart data={cityRows.slice(0, 10)} layout="vertical" margin={{ left: 12 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" allowDecimals={false} />
                    <YAxis type="category" dataKey="city" width={110} />
                    <Tooltip />
                    <Bar dataKey="visits" fill="#0f766e" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : <p className={`${muted} pt-20 text-center`}>No city traffic data.</p>}
            </article>
          </section>
          <section className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
            <article className={`${panel} h-[320px]`}>
              <h3 className="mb-4 font-semibold text-navy dark:text-white">
                Top countries by visits
              </h3>
              {countryChart.length ? (
                <ResponsiveContainer width="100%" height="88%">
                  <BarChart data={countryChart} layout="vertical" margin={{ left: 12, right: 12 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" allowDecimals={false} />
                    <YAxis type="category" dataKey="name" width={110} />
                    <Tooltip />
                    <Bar dataKey="visits" fill="#1597d4" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p className={`${muted} pt-20 text-center`}>
                  {countriesQuery.isLoading ? "Loading geography…" : "No geography data for this period."}
                </p>
              )}
            </article>
            <article className={panel}>
              <h3 className="mb-3 font-semibold text-navy dark:text-white">
                Source distribution
              </h3>
              {sources.length ? (
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie
                      data={sources.slice(0, 7)}
                      dataKey="visits"
                      nameKey="source"
                      innerRadius={48}
                      outerRadius={82}
                      paddingAngle={2}
                    >
                      {sources.slice(0, 7).map((item: any, index: number) => (
                        <Cell key={item.source} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <p className={`${muted} pt-16 text-center`}>
                  No source data recorded yet. Page-view tracking starts collecting after deployment.
                </p>
              )}
            </article>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <article className={panel}>
              <h3 className="mb-3 font-semibold text-navy dark:text-white">Device distribution</h3>
              {(overviewQuery.data?.devices ?? []).length ? (
                <div className="grid items-center gap-3 md:grid-cols-2">
                  <div className="h-[230px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={overviewQuery.data.devices} dataKey="visits" nameKey="deviceType" outerRadius={82}>
                          {overviewQuery.data.devices.map((item: any, index: number) => <Cell key={item.deviceType} fill={COLORS[index % COLORS.length]} />)}
                        </Pie>
                        <Tooltip />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-2 text-sm">
                    {overviewQuery.data.devices.map((item: any) => (
                      <div key={item.deviceType} className="flex justify-between gap-3">
                        <span>{item.deviceType}</span><span className={muted}>{formatNumber(item.visits)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : <p className={muted}>No device data recorded.</p>}
            </article>
            <article className={panel}>
              <h3 className="mb-3 font-semibold text-navy dark:text-white">Traffic overview</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span>All recorded visits</span><span>{formatNumber(totals.visits)}</span></div>
                <div className="flex justify-between"><span>Organic search</span><span>{formatNumber(acquisitionTotals.organicVisits)}</span></div>
                <div className="flex justify-between"><span>Direct</span><span>{formatNumber(acquisitionTotals.directVisits)}</span></div>
                <div className="flex justify-between"><span>Referral domains</span><span>{formatNumber(referrers.length)}</span></div>
              </div>
            </article>
          </section>

          <section className={panel}>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="font-semibold text-navy dark:text-white">Countries</h3>
                <p className={muted}>
                  Select a country to drill down into its cities. Change is compared with the previous equal-length period.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px]">
                <thead>
                  <tr className="text-xs uppercase text-surface-500">
                    <th className={cell}>Country</th>
                    <th className={cell}>Visits</th>
                    <th className={cell}>Page views</th>
                    <th className={cell}>Unique visitors</th>
                    <th className={cell}>Share</th>
                    <th className={cell}>Change</th>
                    <th className={cell}>Top cities</th>
                    <th className={cell}>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {countryRows.map((row: any) => (
                    <tr key={row.countryCode}>
                      <td className={cell}>{row.country}</td>
                      <td className={cell}>{formatNumber(row.visits)}</td>
                      <td className={cell}>{formatNumber(row.pageViews)}</td>
                      <td className={cell}>{formatNumber(row.uniqueVisitors)}</td>
                      <td className={cell}>{formatPercent(row.percentage)}</td>
                      <td
                        className={`${cell} ${
                          typeof row.changePercent === "number" && row.changePercent < 0
                            ? "text-red-600"
                            : "text-emerald-600"
                        }`}
                      >
                        {formatChange(row.changePercent)}
                      </td>
                      <td className={cell}>
                        {(row.topCities ?? []).map((city: any) => city.city).join(", ") || "—"}
                      </td>
                      <td className={cell}>
                        <button
                          type="button"
                          className="text-brand-700 underline dark:text-brand-300"
                          onClick={() => selectCountry(row.countryCode)}
                        >
                          View cities
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!countriesQuery.isLoading && !countryRows.length && (
                <p className={`${muted} py-5`}>
                  No country data recorded for this period. Configure a GeoIP database or trusted Cloudflare metadata.
                </p>
              )}
            </div>
            {countriesQuery.data?.pagination?.pages > 1 && (
              <div className="mt-4 flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={countryPage <= 1}
                  onClick={() => setCountryPage((value) => value - 1)}
                  className="rounded-lg border border-surface-300 px-3 py-2 text-sm disabled:opacity-40 dark:border-surface-700"
                >
                  Previous
                </button>
                <span className={muted}>
                  Page {countriesQuery.data.pagination.page} of {countriesQuery.data.pagination.pages}
                </span>
                <button
                  type="button"
                  disabled={countryPage >= countriesQuery.data.pagination.pages}
                  onClick={() => setCountryPage((value) => value + 1)}
                  className="rounded-lg border border-surface-300 px-3 py-2 text-sm disabled:opacity-40 dark:border-surface-700"
                >
                  Next
                </button>
              </div>
            )}
          </section>

          <section className={panel}>
            <h3 className="font-semibold text-navy dark:text-white">
              Cities {countryFilter ? `in ${countryRows[0]?.country ?? countryFilter}` : ""}
            </h3>
            <p className={muted}>City rows respect the country, source, channel, device, and search filters above.</p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[800px]">
                <thead>
                  <tr className="text-xs uppercase text-surface-500">
                    <th className={cell}>City</th>
                    <th className={cell}>Region</th>
                    <th className={cell}>Country</th>
                    <th className={cell}>Visits</th>
                    <th className={cell}>Page views</th>
                    <th className={cell}>Unique visitors</th>
                    <th className={cell}>Share</th>
                    <th className={cell}>Change</th>
                  </tr>
                </thead>
                <tbody>
                  {cityRows.map((row: any, index: number) => (
                    <tr key={`${row.countryCode}-${row.city}-${row.region}-${index}`}>
                      <td className={cell}>{row.city}</td>
                      <td className={cell}>{row.region}</td>
                      <td className={cell}>{row.country}</td>
                      <td className={cell}>{formatNumber(row.visits)}</td>
                      <td className={cell}>{formatNumber(row.pageViews)}</td>
                      <td className={cell}>{formatNumber(row.uniqueVisitors)}</td>
                      <td className={cell}>{formatPercent(row.percentage)}</td>
                      <td className={cell}>{formatChange(row.changePercent)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!citiesQuery.isLoading && !cityRows.length && (
                <p className={`${muted} py-5`}>No city data recorded for these filters.</p>
              )}
            </div>
            {citiesQuery.data?.pagination?.pages > 1 && (
              <div className="mt-4 flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={cityPage <= 1}
                  onClick={() => setCityPage((value) => value - 1)}
                  className="rounded-lg border border-surface-300 px-3 py-2 text-sm disabled:opacity-40 dark:border-surface-700"
                >
                  Previous
                </button>
                <span className={muted}>
                  Page {citiesQuery.data.pagination.page} of {citiesQuery.data.pagination.pages}
                </span>
                <button
                  type="button"
                  disabled={cityPage >= citiesQuery.data.pagination.pages}
                  onClick={() => setCityPage((value) => value + 1)}
                  className="rounded-lg border border-surface-300 px-3 py-2 text-sm disabled:opacity-40 dark:border-surface-700"
                >
                  Next
                </button>
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          <section className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
            <article className={`${panel} h-[320px]`}>
              <h3 className="mb-4 font-semibold text-navy dark:text-white">
                Traffic sources
              </h3>
              {sources.length ? (
                <ResponsiveContainer width="100%" height="88%">
                  <BarChart data={sources.slice(0, 10)}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="source" interval={0} angle={-20} textAnchor="end" height={60} />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="visits" fill="#0f766e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p className={`${muted} pt-20 text-center`}>No source data recorded yet.</p>
              )}
            </article>
            <article className={panel}>
              <h3 className="mb-3 font-semibold text-navy dark:text-white">Channels</h3>
              <div className="space-y-3">
                {channels.map((item: any) => (
                  <div key={item.channel}>
                    <div className="flex justify-between gap-3 text-sm">
                      <span>{item.channel.replace(/_/g, " ")}</span>
                      <span className={muted}>
                        {formatNumber(item.visits)} · {formatPercent(item.percentage)}
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-100 dark:bg-surface-800">
                      <div
                        className="h-full rounded-full bg-brand-500"
                        style={{ width: `${Math.min(100, Number(item.percentage) || 0)}%` }}
                      />
                    </div>
                  </div>
                ))}
                {!channels.length && <p className={muted}>No channel data recorded yet.</p>}
              </div>
            </article>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <article className={panel}>
              <h3 className="mb-3 font-semibold text-navy dark:text-white">Referrer domains</h3>
              <div className="space-y-2">
                {referrers.map((item: any) => (
                  <div key={item.value} className="flex justify-between gap-4 text-sm">
                    <span className="truncate">{item.value}</span>
                    <span className={muted}>{formatNumber(item.visits)}</span>
                  </div>
                ))}
                {!referrers.length && <p className={muted}>No external referrers recorded.</p>}
              </div>
            </article>
            <article className={panel}>
              <h3 className="mb-3 font-semibold text-navy dark:text-white">Landing pages</h3>
              <div className="space-y-2">
                {landingPages.map((item: any) => (
                  <div key={item.value} className="flex justify-between gap-4 text-sm">
                    <code className="truncate">{item.value}</code>
                    <span className={muted}>{formatNumber(item.visits)}</span>
                  </div>
                ))}
                {!landingPages.length && <p className={muted}>No landing pages recorded.</p>}
              </div>
            </article>
          </section>

          <section className={panel}>
            <h3 className="font-semibold text-navy dark:text-white">UTM campaigns</h3>
            <p className={muted}>Campaign parameters are sanitized and shown as plain text.</p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[950px]">
                <thead>
                  <tr className="text-xs uppercase text-surface-500">
                    <th className={cell}>Campaign</th>
                    <th className={cell}>Source</th>
                    <th className={cell}>Medium</th>
                    <th className={cell}>Content</th>
                    <th className={cell}>Term</th>
                    <th className={cell}>Visits</th>
                    <th className={cell}>Unique visitors</th>
                    <th className={cell}>Share</th>
                  </tr>
                </thead>
                <tbody>
                  {campaigns.map((row: any, index: number) => (
                    <tr key={`${row.campaign}-${row.source}-${row.medium}-${index}`}>
                      <td className={cell}>{row.campaign}</td>
                      <td className={cell}>{row.source}</td>
                      <td className={cell}>{row.medium}</td>
                      <td className={cell}>{row.content || "—"}</td>
                      <td className={cell}>{row.term || "—"}</td>
                      <td className={cell}>{formatNumber(row.visits)}</td>
                      <td className={cell}>{formatNumber(row.uniqueVisitors)}</td>
                      <td className={cell}>{formatPercent(row.percentage)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!campaigns.length && (
                <p className={`${muted} py-5`}>No UTM campaign traffic recorded for these filters.</p>
              )}
            </div>
          </section>

          <p className={muted}>
            Period: {displayDate(range.from)} — {displayDate(range.to)} · Timezone: {acquisitionQuery.data?.timezone ?? "Asia/Kathmandu"}
          </p>
        </>
      )}
    </section>
  );
}
