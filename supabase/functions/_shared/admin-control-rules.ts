export type SiteMode = "public" | "private" | "maintenance";
export type VideoStatus = "draft" | "published" | "scheduled" | "suspended";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function requireUuid(value: unknown, field: string): string {
  const id = String(value ?? "");
  if (!UUID_PATTERN.test(id)) throw new Error(`${field} debe ser un UUID válido.`);
  return id;
}

export function normalizeSiteMode(value: unknown): SiteMode {
  const mode = String(value ?? "public").trim().toLowerCase();
  if (mode === "" || mode === "public") return "public";
  if (mode === "private" || mode === "maintenance") return mode;
  throw new Error("El modo del sitio debe ser public, private o maintenance.");
}

export function siteModeSetting(value: unknown): string {
  const mode = normalizeSiteMode(value);
  return mode === "public" ? "" : mode;
}

export function normalizeChannelName(value: unknown): string {
  const name = String(value ?? "")
    .trim()
    .replace(/^#+/, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase();
  if (!name || name.length > 40 || !/^[\p{L}\p{N}_-]+$/u.test(name)) {
    throw new Error("El canal debe tener 1-40 caracteres: letras, números, guiones o guion bajo.");
  }
  return name;
}

export function buildVideoStatusPatch(args: {
  status?: unknown;
  schedule_at?: unknown;
  is_premiere?: unknown;
}): Record<string, string | boolean | null> {
  const status = String(args.status ?? "") as VideoStatus;
  if (!["draft", "published", "scheduled", "suspended"].includes(status)) {
    throw new Error("Estado de video no válido.");
  }
  if (status === "published") {
    return { status, scheduled_at: null, premiere_at: null, is_premiere: false };
  }
  if (status !== "scheduled") return { status };

  const rawDate = String(args.schedule_at ?? "");
  const timestamp = Date.parse(rawDate);
  if (!rawDate || !Number.isFinite(timestamp)) {
    throw new Error("Un video programado necesita una fecha ISO válida.");
  }
  if (timestamp <= Date.now()) throw new Error("La fecha de publicación debe estar en el futuro.");
  const premiere = args.is_premiere === true;
  return {
    status,
    scheduled_at: premiere ? null : new Date(timestamp).toISOString(),
    premiere_at: premiere ? new Date(timestamp).toISOString() : null,
    is_premiere: premiere,
  };
}

export function buildVideoDetailsPatch(args: {
  title?: unknown;
  description?: unknown;
  kind?: unknown;
}): Record<string, string> {
  const patch: Record<string, string> = {};
  if (args.title !== undefined) {
    const title = String(args.title).trim();
    if (!title || title.length > 140) throw new Error("El título debe tener entre 1 y 140 caracteres.");
    patch.title = title;
  }
  if (args.description !== undefined) {
    const description = String(args.description).trim();
    if (description.length > 5000) throw new Error("La descripción no puede superar 5000 caracteres.");
    patch.description = description;
  }
  if (args.kind !== undefined) {
    const kind = String(args.kind);
    if (kind !== "video" && kind !== "short") throw new Error("El tipo debe ser video o short.");
    patch.kind = kind;
  }
  if (!Object.keys(patch).length) throw new Error("No hay cambios para el video.");
  return patch;
}


export function hasExplicitAdminConfirmation(text: string): boolean {
  return /\b(confirmo|confirmar|confirmed|i confirm)\b/i.test(text) || /^\s*(sí|si|yes)[,.!\s]+(vac[ií]a|elimina|finaliza|end|clear)\b/i.test(text);
}
