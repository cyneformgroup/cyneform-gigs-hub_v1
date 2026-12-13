import { describe, expect, test } from "bun:test";
import { getPath, mapApiItem } from "./api";
import { parseAlertEmail } from "./email";
import { parseFeedXml } from "./feed";

describe("structured connectors", () => {
  test("parses RSS, Atom, and RDF records", () => {
    const rss = `<rss version="2.0"><channel><item><title>Design contract</title><link>https://example.org/job/1</link><guid>job-1</guid><pubDate>Sat, 12 Dec 2026 10:00:00 GMT</pubDate><description>Brand work</description></item></channel></rss>`;
    const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>job-2</id><title>Video editor</title><link href="https://example.org/job/2"/><updated>2026-12-12T10:00:00Z</updated><summary>Video work</summary></entry></feed>`;
    const rdf = `<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><item><title>Web developer</title><link>https://example.org/job/3</link><description>Software work</description></item></rdf:RDF>`;
    expect(parseFeedXml(rss)[0]?.sourceItemId).toBe("job-1");
    expect(parseFeedXml(atom)[0]?.url).toBe("https://example.org/job/2");
    expect(parseFeedXml(rdf)[0]?.title).toBe("Web developer");
  });

  test("maps dot paths, constants and joined fields and returns a mapping error", () => {
    const config = {
      request: { url: "https://example.org/api", method: "GET" as const, query: {}, headers: {} },
      response: {
        itemsPath: "jobs",
        map: {
          title: "title",
          url: "url",
          organization: "company.name",
          location: "join:city,country",
          kind: "const:tender",
        },
        nextCursorPath: "next",
      },
      paging: { type: "none" as const, param: "page", start: 1, size: 100, maxPages: 1 },
      defaults: {},
    };
    const mapped = mapApiItem(
      {
        title: "Creative RFQ",
        url: "/one",
        company: { name: "Buyer" },
        city: "Nairobi",
        country: "Kenya",
      },
      config,
      0,
    );
    expect(mapped.item?.organization).toBe("Buyer");
    expect(mapped.item?.location).toBe("Nairobi Kenya");
    expect(mapped.item?.kind).toBe("tender");
    expect(getPath({ a: [{ b: "x" }] }, "a.0.b")).toBe("x");
    expect(mapApiItem({ title: "Missing URL" }, config, 1).error).toContain("mapping_error");
  });

  test("parses the synthetic email fixture without following its links", async () => {
    const html = await Bun.file(
      new URL("../../test/fixtures/email/upwork-alert.synthetic.html", import.meta.url),
    ).text();
    const items = parseAlertEmail({
      html,
      parser: "upwork",
      receivedAt: new Date("2026-12-12T00:00:00Z"),
    });
    expect(items).toHaveLength(1);
    expect(items[0]?.kind).toBe("freelance");
    expect(items[0]?.url).toBe("https://www.upwork.com/jobs/~synthetic-001");
    expect(items[0]?.description).toContain("SYNTHETIC TEST MESSAGE ONLY");
  });
});
