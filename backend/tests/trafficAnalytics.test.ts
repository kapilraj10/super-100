import express from "express";
import request from "supertest";
import TrafficLog from "../models/trafficLog.model";
import {
  getTrafficAcquisition,
  getTrafficGeographyCities,
  getTrafficGeographyCountries,
} from "../controllers/trafficAnalytics.controller";
import {
  classifyTrafficSource,
  lookupGeo,
  resetGeoIpForTests,
} from "../utils/geoIp";
import { startDb, stopDb } from "./helpers";
import { resetAnalyticsCacheForTests } from "../utils/analyticsCache";

describe("traffic geography and acquisition analytics", () => {
  beforeAll(async () => {
    await startDb();
  });

  afterAll(async () => {
    await stopDb();
  });

  beforeEach(async () => {
    await TrafficLog.deleteMany({});
    resetGeoIpForTests();
    resetAnalyticsCacheForTests();
  });

  it("classifies direct, search, social, referral, and UTM traffic without trusting raw source labels", () => {
    const internalHosts = new Set(["super100.online", "www.super100.online"]);
    const direct = classifyTrafficSource({
      landingPage: "https://super100.online/courses",
      referrer: "https://super100.online/dashboard",
      internalHosts,
    });
    expect(direct.source).toBe("internal");
    expect(direct.sourceCategory).toBe("internal");

    const google = classifyTrafficSource({
      landingPage: "https://super100.online/courses",
      referrer: "https://www.google.com/search?q=super100",
      internalHosts,
    });
    expect(google.source).toBe("google");
    expect(google.sourceCategory).toBe("organic_search");

    const instagram = classifyTrafficSource({
      landingPage: "https://super100.online/",
      referrer: "https://l.instagram.com/?u=https%3A%2F%2Fsuper100.online",
      internalHosts,
    });
    expect(instagram.source).toBe("instagram");
    expect(instagram.sourceCategory).toBe("social");

    const campaign = classifyTrafficSource({
      landingPage:
        "https://super100.online/plans?utm_source=unknown-network&utm_medium=email&utm_campaign=launch&utm_content=%3Cscript%3E",
      referrer: "",
      internalHosts,
    });
    expect(campaign.source).toBe("campaign");
    expect(campaign.sourceCategory).toBe("email");
    expect(campaign.campaign).toBe("launch");
    expect(campaign.utmContent).toContain("<script>");
    expect(campaign.landingPage).toBe("/plans");
  });

  it("returns privacy-safe private/unknown GeoIP results without external lookups", async () => {
    await expect(lookupGeo("127.0.0.1")).resolves.toEqual(
      expect.objectContaining({
        countryCode: "UNKNOWN",
        geoLookupStatus: "private",
      })
    );
    await expect(lookupGeo("8.8.8.8")).resolves.toEqual(
      expect.objectContaining({
        countryCode: "UNKNOWN",
        geoProvider: "none",
        geoLookupStatus: "unavailable",
      })
    );
  });

  it("aggregates country and city rows, unique visitors, trends, and source attribution", async () => {
    const now = new Date();
    const from = new Date(now.getTime() - 60_000);
    const to = new Date(now.getTime() + 60_000);
    await TrafficLog.create([
      {
        ip: "8.8.8.8",
        ipVersion: "IPv4",
        country: "Nepal",
        countryCode: "NP",
        region: "Gandaki",
        city: "Pokhara",
        visitorId: "visitor-a",
        eventType: "pageview",
        deviceType: "mobile",
        source: "google",
        sourceCategory: "organic_search",
        referrerDomain: "google.com",
        landingPage: "/courses",
        endpoint: "/courses",
        method: "PAGE",
        statusCode: 204,
        durationMs: 0,
        createdAt: now,
      },
      {
        ip: "8.8.8.8",
        ipVersion: "IPv4",
        country: "Nepal",
        countryCode: "NP",
        region: "Bagmati",
        city: "Kathmandu",
        visitorId: "visitor-b",
        eventType: "pageview",
        deviceType: "desktop",
        source: "facebook",
        sourceCategory: "social",
        referrerDomain: "facebook.com",
        landingPage: "/",
        endpoint: "/",
        method: "PAGE",
        statusCode: 204,
        durationMs: 0,
        createdAt: now,
      },
      {
        ip: "1.1.1.1",
        ipVersion: "IPv4",
        country: "United States",
        countryCode: "US",
        region: "New York",
        city: "New York",
        visitorId: "visitor-c",
        eventType: "api",
        deviceType: "desktop",
        source: "direct",
        sourceCategory: "direct",
        referrerDomain: "",
        landingPage: "/",
        endpoint: "/api/v1/courses",
        method: "GET",
        statusCode: 200,
        durationMs: 20,
        createdAt: now,
      },
      {
        ip: "8.8.4.4",
        ipVersion: "IPv4",
        country: "Nepal",
        countryCode: "NP",
        region: "Bagmati",
        city: "Kathmandu",
        visitorId: "visitor-d",
        eventType: "pageview",
        deviceType: "mobile",
        source: "google",
        sourceCategory: "paid",
        referrerDomain: "google.com",
        landingPage: "/plans",
        utmSource: "google",
        utmMedium: "cpc",
        utmCampaign: "launch",
        endpoint: "/plans",
        method: "PAGE",
        statusCode: 204,
        durationMs: 0,
        createdAt: now,
      },
    ]);

    const app = express();
    app.get("/countries", getTrafficGeographyCountries);
    app.get("/cities", getTrafficGeographyCities);
    app.get("/acquisition", getTrafficAcquisition);

    const countries = await request(app)
      .get("/countries")
      .query({ from: from.toISOString(), to: to.toISOString() })
      .expect(200);
    expect(countries.body.totals.countries).toBe(2);
    expect(countries.body.totals.uniqueVisitors).toBe(4);
    expect(countries.body.rows[0]).toEqual(
      expect.objectContaining({
        countryCode: "NP",
        country: "Nepal",
        visits: 3,
        pageViews: 3,
        uniqueVisitors: 3,
        topCities: expect.arrayContaining([
          expect.objectContaining({ city: "Kathmandu", visits: 2 }),
          expect.objectContaining({ city: "Pokhara", visits: 1 }),
        ]),
      })
    );
    expect(JSON.stringify(countries.body)).not.toContain("8.8.8.8");

    const cities = await request(app)
      .get("/cities")
      .query({ from: from.toISOString(), to: to.toISOString(), country: "NP" })
      .expect(200);
    expect(cities.body.pagination.total).toBe(2);
    expect(cities.body.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ city: "Kathmandu", visits: 2 }),
        expect.objectContaining({ city: "Pokhara", visits: 1 }),
      ])
    );

    const acquisition = await request(app)
      .get("/acquisition")
      .query({ from: from.toISOString(), to: to.toISOString() })
      .expect(200);
    expect(acquisition.body.sources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ source: "google", visits: 2 }),
        expect.objectContaining({ source: "facebook", visits: 1 }),
        expect.objectContaining({ source: "direct", visits: 1 }),
      ])
    );
    expect(acquisition.body.channels).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ channel: "organic_search", visits: 1 }),
        expect.objectContaining({ channel: "social", visits: 1 }),
        expect.objectContaining({ channel: "direct", visits: 1 }),
        expect.objectContaining({ channel: "paid", visits: 1 }),
      ])
    );
    expect(acquisition.body.landingPages).toEqual(
      expect.arrayContaining([expect.objectContaining({ value: "/courses", visits: 1 })])
    );
    expect(acquisition.body.campaigns).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ campaign: "launch", source: "google", medium: "cpc" }),
      ])
    );
  });

  it("rejects invalid analytics filters and oversized date ranges", async () => {
    const app = express();
    app.get("/countries", getTrafficGeographyCountries);
    app.use((error: { statusCode?: number; message?: string }, _req: unknown, res: express.Response, _next: unknown) =>
      res.status(Number(error.statusCode ?? 500)).json({ message: error.message })
    );

    await request(app).get("/countries").query({ country: "Nepal" }).expect(400);
    await request(app).get("/countries").query({ deviceType: "toaster" }).expect(400);
    await request(app).get("/countries").query({ page: "0" }).expect(400);
    await request(app)
      .get("/countries")
      .query({
        from: new Date(Date.now() - 100 * 24 * 60 * 60 * 1000).toISOString(),
        to: new Date().toISOString(),
      })
      .expect(400);
  });

  it("serves repeated aggregation requests from the short-lived cache", async () => {
    const app = express();
    app.get("/countries", getTrafficGeographyCountries);
    const aggregate = jest.spyOn(TrafficLog, "aggregate");
    const params = {
      from: new Date(Date.now() - 60_000).toISOString(),
      to: new Date().toISOString(),
    };
    try {
      await request(app).get("/countries").query(params).expect(200);
      const firstCallCount = aggregate.mock.calls.length;
      await request(app).get("/countries").query(params).expect(200);
      expect(firstCallCount).toBeGreaterThan(0);
      expect(aggregate).toHaveBeenCalledTimes(firstCallCount);
    } finally {
      aggregate.mockRestore();
    }
  });
});
