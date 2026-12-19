export function RouteNote({ estimated, recordedAt }: { estimated: boolean; recordedAt?: string }) {
  if (!estimated && !recordedAt) return null;
  return <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
    {estimated && "Estimated route · Straight lines between stops"}
    {estimated && recordedAt && " · "}
    {recordedAt && <>Last position <time dateTime={recordedAt}>
      {new Date(recordedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} IST
    </time></>}
  </p>;
}
