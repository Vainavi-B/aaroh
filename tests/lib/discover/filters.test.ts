import { describe, expect, it } from "vitest";
import {
  cleanText,
  filterSummary,
  MAX_TERMS,
  PAGE_SIZE,
  parseDiscoverQuery,
  parseTerms,
  totalPages,
} from "../../../lib/discover/filters";

const parse = (query: string) => {
  const result = parseDiscoverQuery(new URLSearchParams(query));
  if (!result.ok) throw new Error(result.error);
  return result.filters;
};

describe("cleanText", () => {
  it("trims, collapses spaces and lower-cases", () => expect(cleanText("  Mylapore,   CHENNAI ", 80)).toBe("mylapore, chennai"));
  it("treats blank as not used", () => {
    expect(cleanText("   ", 80)).toBeNull();
    expect(cleanText(undefined, 80)).toBeNull();
    expect(cleanText(null, 80)).toBeNull();
  });
  it("shortens long text", () => expect(cleanText("a".repeat(200), 10)).toBe("a".repeat(10)));
});

describe("parseTerms", () => {
  it("splits on commas, cleans, and removes repeats", () =>
    expect(parseTerms("Veena, violin ,VEENA,, ")).toEqual(["veena", "violin"]));
  it("keeps at most five terms", () =>
    expect(parseTerms("a,b,c,d,e,f,g")).toHaveLength(MAX_TERMS));
  it("returns nothing for empty input", () => {
    expect(parseTerms("")).toEqual([]);
    expect(parseTerms(null)).toEqual([]);
  });
});

describe("parseDiscoverQuery", () => {
  it("uses sensible defaults when nothing is set", () => {
    expect(parse("")).toEqual({
      keyword: null,
      locality: null,
      instruments: [],
      genres: [],
      openToTeaching: false,
      minYears: null,
      sort: "experience",
      page: 1,
      pageSize: PAGE_SIZE,
      offset: 0,
    });
  });
  it("reads every filter", () => {
    const f = parse("q=Raga&locality=Chennai&instrument=Veena,Violin&genre=Carnatic&teaching=1&minYears=5&sort=name&page=3");
    expect(f).toMatchObject({
      keyword: "raga",
      locality: "chennai",
      instruments: ["veena", "violin"],
      genres: ["carnatic"],
      openToTeaching: true,
      minYears: 5,
      sort: "name",
      page: 3,
      offset: 2 * PAGE_SIZE,
    });
  });
  it("treats empty form boxes as not set (an empty minYears is not zero)", () => {
    const f = parse("q=&locality=&instrument=&genre=&minYears=&teaching=&page=");
    expect(f.minYears).toBeNull();
    expect(f.openToTeaching).toBe(false);
    expect(f.page).toBe(1);
  });
  it("accepts minYears of 0", () => expect(parse("minYears=0").minYears).toBe(0));
  it("understands true and false for teaching", () => {
    expect(parse("teaching=true").openToTeaching).toBe(true);
    expect(parse("teaching=false").openToTeaching).toBe(false);
    expect(parse("teaching=0").openToTeaching).toBe(false);
  });
  it.each([
    "minYears=-1",
    "minYears=81",
    "minYears=abc",
    "minYears=2.5",
    "page=0",
    "page=101",
    "page=x",
    "sort=random",
    "teaching=maybe",
  ])("rejects %s", (query) => expect(parseDiscoverQuery(new URLSearchParams(query)).ok).toBe(false));
  it("shortens very long text instead of failing", () =>
    expect(parse(`locality=${"x".repeat(500)}`).locality).toHaveLength(80));
  it("keeps odd characters as plain text (the database layer passes them as values, never as SQL)", () =>
    expect(parse("locality=%27%3B%20DROP%20TABLE%20users%3B--").locality).toBe("'; drop table users;--"));
});

describe("totalPages", () => {
  it("is at least one", () => expect(totalPages(0)).toBe(1));
  it("rounds up", () => {
    expect(totalPages(12)).toBe(1);
    expect(totalPages(13)).toBe(2);
    expect(totalPages(100, 10)).toBe(10);
  });
});

describe("filterSummary", () => {
  it("reports which filters are used without the words typed", () => {
    const summary = filterSummary(parse("q=secret&instrument=veena,violin&teaching=1"));
    expect(summary).toMatchObject({ keyword: true, locality: false, instruments: 2, openToTeaching: true });
    expect(JSON.stringify(summary)).not.toContain("secret");
  });
});
