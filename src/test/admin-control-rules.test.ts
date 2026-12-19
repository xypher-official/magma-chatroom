import { describe, expect, it } from "vitest";
import {
  buildVideoStatusPatch,
  buildVideoDetailsPatch,
  hasExplicitAdminConfirmation,
  normalizeChannelName,
  normalizeSiteMode,
  requireUuid,
  siteModeSetting,
} from "../../supabase/functions/_shared/admin-control-rules";

describe("admin control rules", () => {
  it("maps public mode to the existing empty setting and preserves restricted modes", () => {
    expect(siteModeSetting("public")).toBe("");
    expect(siteModeSetting("PRIVATE")).toBe("private");
    expect(siteModeSetting("maintenance")).toBe("maintenance");
    expect(() => normalizeSiteMode("open-to-everyone")).toThrow();
  });

  it("creates Discord-style channel names without unsafe characters", () => {
    expect(normalizeChannelName("# Anuncios Generales ")).toBe("anuncios-generales");
    expect(normalizeChannelName("Soporte_24")).toBe("soporte_24");
    expect(() => normalizeChannelName("###")).toThrow();
    expect(() => normalizeChannelName("canal <script>")).toThrow();
  });

  it("publishing clears old schedule fields", () => {
    expect(buildVideoStatusPatch({ status: "published" })).toEqual({
      status: "published",
      scheduled_at: null,
      premiere_at: null,
      is_premiere: false,
    });
  });

  it("requires a future date for scheduled videos and premieres", () => {
    const future = new Date(Date.now() + 60_000).toISOString();
    expect(buildVideoStatusPatch({ status: "scheduled", schedule_at: future, is_premiere: true })).toEqual({
      status: "scheduled",
      scheduled_at: null,
      premiere_at: future,
      is_premiere: true,
    });
    expect(() => buildVideoStatusPatch({ status: "scheduled", schedule_at: "2020-01-01T00:00:00.000Z" })).toThrow();
  });

  it("rejects malformed resource ids", () => {
    expect(requireUuid("123e4567-e89b-42d3-a456-426614174000", "video_id")).toBe("123e4567-e89b-42d3-a456-426614174000");
    expect(() => requireUuid("1; drop table videos", "video_id")).toThrow();
  });
});


describe("additional admin safeguards", () => {
  it("requires the administrator's own confirmation for destructive new tools", () => {
    expect(hasExplicitAdminConfirmation("Lista los grupos")).toBe(false);
    expect(hasExplicitAdminConfirmation("Vacía este chat")).toBe(false);
    expect(hasExplicitAdminConfirmation("Confirmo, vacía el chat seleccionado")).toBe(true);
  });
  it("validates editable video fields without allowing arbitrary columns", () => {
    expect(buildVideoDetailsPatch({ title: "  Estreno  ", kind: "short" })).toEqual({ title: "Estreno", kind: "short" });
    expect(() => buildVideoDetailsPatch({ title: "" })).toThrow();
    expect(() => buildVideoDetailsPatch({ kind: "live" })).toThrow();
    expect(() => buildVideoDetailsPatch({})).toThrow();
  });
});
