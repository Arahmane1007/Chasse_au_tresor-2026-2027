export function appOrigin(headers: Pick<Headers, "get">) {
  const protocol = headers.get("x-forwarded-proto") === "https" ? "https" : "http";
  const origin = process.env.APP_ORIGIN || protocol + "://" + headers.get("host");
  return new URL(origin).origin;
}
